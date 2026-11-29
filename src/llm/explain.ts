import { ACTION_ROWS } from '../core/actions/index.js';
import { FLAG_CATALOG } from '../core/ruleset/index.js';
import { z } from 'zod';
import { computeCacheKey, LlmCache } from './cache.js';
import { createProvider } from './factory.js';
import { parseAndValidateJson } from './json-repair.js';
import {
  buildExplanationUserPrompt,
  EXPLANATION_SYSTEM_PROMPT_V1,
  PROMPT_VERSIONS,
} from './prompts.js';
import { recordLlmMetric } from './telemetry.js';
import type {
  ExplainReportInput,
  ExplainReportResult,
  Explanation,
  LlmProvider,
} from './types.js';

export interface ExplainReportOptions {
  readonly provider?: LlmProvider;
  readonly signal?: AbortSignal;
  readonly promptVersion?: string;
  readonly language?: 'en' | 'hi';
  readonly timeoutMs?: number;
  readonly cache?: LlmCache<ExplainReportResult>;
}

export const explanationSchema = z.strictObject({
  summary: z.string().min(1).max(500),
  perFlag: z.array(
    z.strictObject({
      flagId: z.string().min(1),
      text: z.string().min(1).max(400),
    }),
  ),
  nextSteps: z.array(z.string().min(1).max(300)).max(5),
});

const defaultExplanationCache = new LlmCache<ExplainReportResult>({
  maxEntries: 100,
  ttlMs: 10 * 60 * 1000,
});

// Wording check forbidding claiming the document itself is fake, forged, or fraudulent.
const ABOUT_THE_DOCUMENT =
  /\b(?:fake|forged|fraudulent|bogus|counterfeit)\s+(?:offer\s+|job\s+|appointment\s+)?(?:letters?|offers?|documents?)\b|\bforged\b|\bforgery\b|\bfraudulent\b/iu;

// URLs or web addresses
const URL_OR_DOMAIN_PATTERN =
  /\bhttps?:\/\/[^\s]+|\bwww\.[^\s]+|\b[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.(?:com|org|net|in|co|io|test|info|biz|ai)\b/iu;

function containsInstructionToPay(text: string): boolean {
  const sentences = text.split(/[.;!\n]/gu);
  for (const s of sentences) {
    const trimmed = s.trim().toLowerCase();
    if (/\b(?:do not|never|refuse|avoid|without)\b/iu.test(trimmed)) {
      continue;
    }
    if (
      /\b(?:pay|deposit|transfer|wire|send)\b[^\n]{0,80}\b(?:money|fee|fees|charges|amount|funds|advance|cash|inr|usd|\$|₹)\b/iu.test(
        trimmed,
      )
    ) {
      return true;
    }
  }
  return false;
}

function containsInstructionToShareData(text: string): boolean {
  const sentences = text.split(/[.;!\n]/gu);
  for (const s of sentences) {
    const trimmed = s.trim().toLowerCase();
    if (/\b(?:do not|never|refuse|avoid|without)\b/iu.test(trimmed)) {
      continue;
    }
    if (
      /\b(?:share|provide|send)\b[^\n]{0,80}\b(?:otp|pin|password|cvv|credentials?|card\s*number|net-banking)\b/iu.test(
        trimmed,
      )
    ) {
      return true;
    }
  }
  return false;
}

export interface ValidationOutcome {
  readonly valid: boolean;
  readonly reason?: string;
}

/**
 * Deterministic validator checking:
 * 1. Every flagId must be in the input.
 * 2. No new numbers or domains not in the input.
 * 3. No banned wording about the document.
 * 4. Length caps.
 * 5. No URLs or unsafe instructions to pay or share data.
 */
export function validateExplanation(
  output: Explanation,
  input: ExplainReportInput,
): ValidationOutcome {
  const allTexts = [output.summary, ...output.perFlag.map((p) => p.text), ...output.nextSteps];
  const combinedOutput = allTexts.join(' ');

  // 1. Length caps
  if (output.summary.length > 500) {
    return { valid: false, reason: 'Summary exceeds 500 characters' };
  }
  for (const pf of output.perFlag) {
    if (pf.text.length > 400) {
      return { valid: false, reason: `Flag explanation for ${pf.flagId} exceeds 400 characters` };
    }
  }
  if (output.nextSteps.length > 5) {
    return { valid: false, reason: 'More than 5 next steps' };
  }
  for (const step of output.nextSteps) {
    if (step.length > 300) {
      return { valid: false, reason: 'Next step item exceeds 300 characters' };
    }
  }

  // 2. Banned wording
  if (ABOUT_THE_DOCUMENT.test(combinedOutput)) {
    return { valid: false, reason: 'Contains banned wording describing the document as fake/forged' };
  }

  // 3. Flags alignment: every flagId must be in input
  const inputFlagIds = new Set(input.flags.map((f) => f.id));
  for (const pf of output.perFlag) {
    if (!inputFlagIds.has(pf.flagId)) {
      return { valid: false, reason: `Unknown flagId in output: ${pf.flagId}` };
    }
  }

  // 4. No URLs or domains
  if (URL_OR_DOMAIN_PATTERN.test(combinedOutput)) {
    return { valid: false, reason: 'Contains URL or domain name' };
  }

  // 5. No unsafe instructions to pay money or share credentials
  if (containsInstructionToPay(combinedOutput)) {
    return { valid: false, reason: 'Contains instruction to pay money or fees' };
  }
  if (containsInstructionToShareData(combinedOutput)) {
    return { valid: false, reason: 'Contains instruction to share credentials or OTP' };
  }

  // 6. Numbers check: no numbers in output unless present in input or small step index (1..5)
  const inputRaw = JSON.stringify(input);
  const inputNumbers = new Set(
    (inputRaw.match(/\b\d+(?:\.\d+)?\b/gu) ?? []).map((n) => Number(n)),
  );

  const outputNumbers = (combinedOutput.match(/\b\d+(?:\.\d+)?\b/gu) ?? []).map((n) => Number(n));
  for (const num of outputNumbers) {
    if (num >= 1 && num <= 5 && Number.isInteger(num)) {
      continue; // Allow step counters 1 to 5
    }
    if (!inputNumbers.has(num)) {
      return { valid: false, reason: `Invented number not in input: ${num}` };
    }
  }

  return { valid: true };
}

/**
 * Deterministic template fallback generator using core flag catalog and action tables.
 */
export function generateTemplateExplanation(input: ExplainReportInput): Explanation {
  let summary = '';
  if (input.outcome === 'verified') {
    summary = 'This offer letter matches the registered issuer record with low risk signals.';
  } else if (input.outcome === 'mismatch') {
    summary = 'This offer letter does not match the official issuer record for this role or code.';
  } else if (input.band === 'critical' || input.band === 'high') {
    summary =
      'High-severity risk signals were found in this document. We could not verify this offer against an official issuer record.';
  } else if (input.band === 'medium') {
    summary =
      'Potential risk signals were found in this document. We could not verify this offer against an official issuer record.';
  } else {
    summary =
      'No official issuer record was found to verify this offer. Minimal risk signals were identified.';
  }

  const perFlag: { flagId: string; text: string }[] = [];
  for (const flag of input.flags) {
    const catalogEntry = FLAG_CATALOG[flag.id];
    let desc = '';
    if (catalogEntry) {
      desc = `${catalogEntry.saw} ${catalogEntry.matters}`;
    } else {
      desc = `${flag.title ?? flag.id}: A risk signal was detected in this offer.`;
    }
    if (flag.quote) {
      desc = `${desc} Excerpt: "${flag.quote}".`;
    }
    if (desc.length > 400) {
      desc = desc.slice(0, 397) + '...';
    }
    perFlag.push({ flagId: flag.id, text: desc });
  }

  const nextSteps: string[] = [];
  const actionSet = new Set(input.actionIds);
  for (const row of ACTION_ROWS) {
    if (actionSet.has(row.id)) {
      for (const step of row.steps) {
        if (!nextSteps.includes(step) && nextSteps.length < 5) {
          nextSteps.push(step.length > 300 ? step.slice(0, 297) + '...' : step);
        }
      }
    }
  }

  if (nextSteps.length === 0) {
    nextSteps.push(
      'Contact the company using official details from their corporate website to verify the letter.',
      'Do not pay any upfront fees or share confidential passwords or OTPs.',
    );
  }

  return {
    summary,
    perFlag,
    nextSteps,
  };
}

export async function explainReport(
  input: ExplainReportInput,
  opts: ExplainReportOptions = {},
): Promise<ExplainReportResult> {
  const targetLanguage = opts.language ?? input.language ?? 'en';
  const promptVersion = opts.promptVersion ?? PROMPT_VERSIONS.EXPLANATION_V1;
  const provider = opts.provider ?? createProvider();
  const cache = opts.cache ?? defaultExplanationCache;

  // Build cache key based on input and target language
  const inputStr = JSON.stringify({ ...input, language: targetLanguage });
  const cacheKey = computeCacheKey('explain', inputStr, promptVersion, provider.id);
  const cached = cache.get(cacheKey);
  if (cached) {
    recordLlmMetric({
      task: 'explain_report',
      providerId: provider.id,
      promptVersion,
      durationMs: 0,
      status: 'cache_hit',
    });
    return cached;
  }

  const startTime = Date.now();
  const timeoutMs = opts.timeoutMs ?? 25_000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  if (opts.signal) {
    if (opts.signal.aborted) {
      controller.abort();
    } else {
      opts.signal.addEventListener(
        'abort',
        () => {
          controller.abort();
        },
        { once: true },
      );
    }
  }

  try {
    const userPrompt = buildExplanationUserPrompt(JSON.stringify(input, null, 2), targetLanguage);
    const res = await provider.complete(
      {
        system: EXPLANATION_SYSTEM_PROMPT_V1,
        user: userPrompt,
        maxTokens: 1500,
        temperature: 0.0,
      },
      { signal: controller.signal },
    );

    if (!res.ok) {
      recordLlmMetric({
        task: 'explain_report',
        providerId: provider.id,
        promptVersion,
        durationMs: Date.now() - startTime,
        status: 'error',
        errorKind: res.error.kind,
      });
      // Fallback on error
      const fallback = generateTemplateExplanation(input);
      return {
        explanation: fallback,
        source: 'template',
        lang: 'en',
      };
    }

    const parsed = parseAndValidateJson(res.value.text, explanationSchema);
    if (!parsed.ok) {
      recordLlmMetric({
        task: 'explain_report',
        providerId: provider.id,
        promptVersion,
        durationMs: Date.now() - startTime,
        status: 'error',
        errorKind: 'invalid_output',
      });
      const fallback = generateTemplateExplanation(input);
      return {
        explanation: fallback,
        source: 'template',
        lang: 'en',
      };
    }

    const validation = validateExplanation(parsed.value, input);
    if (!validation.valid) {
      recordLlmMetric({
        task: 'explain_report',
        providerId: provider.id,
        promptVersion,
        durationMs: Date.now() - startTime,
        status: 'error',
        errorKind: 'invalid_output',
      });
      const fallback = generateTemplateExplanation(input);
      return {
        explanation: fallback,
        source: 'template',
        lang: 'en',
      };
    }

    const result: ExplainReportResult = {
      explanation: parsed.value,
      source: 'ai',
      lang: targetLanguage,
    };

    cache.set(cacheKey, result);

    recordLlmMetric({
      task: 'explain_report',
      providerId: provider.id,
      promptVersion,
      durationMs: Date.now() - startTime,
      status: 'success',
      tokenUsage: res.value.usage,
    });

    return result;
  } catch {
    const fallback = generateTemplateExplanation(input);
    return {
      explanation: fallback,
      source: 'template',
      lang: 'en',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
