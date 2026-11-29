import { normalizeText } from '../core/text/normalize.js';
import { redactSensitive } from '../core/redact.js';
import { err, ok, type Result } from '../shared/index.js';
import { offerFieldsSchema, type OfferFields } from '../shared/offer-fields.js';
import { computeCacheKey, LlmCache } from './cache.js';
import { createProvider } from './factory.js';
import { groundOfferFields, type GroundingIssue } from './grounding.js';
import { parseAndValidateJson } from './json-repair.js';
import {
  buildExtractionUserPrompt,
  EXTRACTION_REPAIR_PROMPT,
  EXTRACTION_SYSTEM_PROMPT_V1,
  PROMPT_VERSIONS,
} from './prompts.js';
import { recordLlmMetric } from './telemetry.js';
import {
  llmError,
  type LlmError,
  type LlmProvider,
} from './types.js';

export interface ExtractFieldsOptions {
  readonly provider?: LlmProvider;
  readonly signal?: AbortSignal;
  readonly promptVersion?: string;
  readonly timeoutMs?: number;
  readonly cache?: LlmCache<ExtractFieldsResult>;
}

export interface ExtractFieldsResult {
  readonly fields: OfferFields;
  readonly ungroundedFields: readonly GroundingIssue[];
  readonly rawJson?: string;
  readonly attempts: number;
  readonly fromCache?: boolean;
}

const defaultExtractionCache = new LlmCache<ExtractFieldsResult>({
  maxEntries: 100,
  ttlMs: 10 * 60 * 1000,
});

export async function extractFields(
  letterText: string,
  opts: ExtractFieldsOptions = {},
): Promise<Result<ExtractFieldsResult, LlmError>> {
  const provider = opts.provider ?? createProvider();
  const promptVersion = opts.promptVersion ?? PROMPT_VERSIONS.EXTRACTION_V1;
  const cache = opts.cache ?? defaultExtractionCache;

  // 1. Normalize and redact sensitive items (Aadhaar, PAN, card numbers, OTP, bank account)
  const normalized = normalizeText(letterText);
  const { text: redacted } = redactSensitive(normalized.text, {
    emails: false,
    phones: false,
  });

  // 2. Cache check
  const cacheKey = computeCacheKey('extract', redacted, promptVersion, provider.id);
  const cached = cache.get(cacheKey);
  if (cached) {
    recordLlmMetric({
      task: 'extract_fields',
      providerId: provider.id,
      promptVersion,
      durationMs: 0,
      status: 'cache_hit',
    });
    return ok({ ...cached, fromCache: true });
  }

  // 3. Setup timeout and signal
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

  const startTime = Date.now();
  let attempts = 0;

  try {
    // 4. Attempt 1: primary extraction
    attempts = 1;
    const userPrompt = buildExtractionUserPrompt(redacted);
    const firstRes = await provider.complete(
      {
        system: EXTRACTION_SYSTEM_PROMPT_V1,
        user: userPrompt,
        maxTokens: 2500,
        temperature: 0.0,
      },
      { signal: controller.signal },
    );

    if (!firstRes.ok) {
      recordLlmMetric({
        task: 'extract_fields',
        providerId: provider.id,
        promptVersion,
        durationMs: Date.now() - startTime,
        status: 'error',
        errorKind: firstRes.error.kind,
      });
      return firstRes;
    }

    let extractedFields: OfferFields;
    let rawJson: string;

    const firstParsed = parseAndValidateJson(firstRes.value.text, offerFieldsSchema);
    if (firstParsed.ok) {
      extractedFields = firstParsed.value;
      rawJson = firstParsed.rawJson;
    } else {
      // 5. Attempt 2 (repair retry) if needed
      attempts = 2;
      const repairUserPrompt = `${EXTRACTION_REPAIR_PROMPT}\n\nInvalid output received:\n${firstRes.value.text}`;
      const repairRes = await provider.complete(
        {
          system: EXTRACTION_SYSTEM_PROMPT_V1,
          user: repairUserPrompt,
          maxTokens: 2500,
          temperature: 0.0,
        },
        { signal: controller.signal },
      );

      if (!repairRes.ok) {
        recordLlmMetric({
          task: 'extract_fields',
          providerId: provider.id,
          promptVersion,
          durationMs: Date.now() - startTime,
          status: 'error',
          errorKind: repairRes.error.kind,
        });
        return repairRes;
      }

      const repairParsed = parseAndValidateJson(repairRes.value.text, offerFieldsSchema);
      if (!repairParsed.ok) {
        recordLlmMetric({
          task: 'extract_fields',
          providerId: provider.id,
          promptVersion,
          durationMs: Date.now() - startTime,
          status: 'error',
          errorKind: 'invalid_output',
        });
        return err(
          llmError(
            'invalid_output',
            `Failed to parse valid offer fields JSON after repair attempt: ${repairParsed.error}`,
          ),
        );
      }
      extractedFields = repairParsed.value;
      rawJson = repairParsed.rawJson;
    }

    // 6. Grounding check against original letter text
    const { grounded, ungrounded } = groundOfferFields(extractedFields, letterText);

    const result: ExtractFieldsResult = {
      fields: grounded,
      ungroundedFields: ungrounded,
      rawJson,
      attempts,
    };

    cache.set(cacheKey, result);

    recordLlmMetric({
      task: 'extract_fields',
      providerId: provider.id,
      promptVersion,
      durationMs: Date.now() - startTime,
      status: 'success',
      tokenUsage: firstRes.value.usage,
    });

    return ok(result);
  } finally {
    clearTimeout(timeoutId);
  }
}
