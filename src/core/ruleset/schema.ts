import { z } from 'zod';
import { err, ok, severitySchema, type Result } from '../../shared/index.js';
import { normalizeText } from '../text/normalize.js';
import { regexProblems } from './safe-regex.js';

/** Which rule a signal belongs to. `duplicates` covers the signals built from known documents. */
export const RULE_IDS = [
  'issuer_mismatch',
  'payment_demand',
  'fake_check',
  'sender_domain',
  'sensitive_data',
  'registry_hit',
  'inconsistency',
  'urgency',
  'suspicious_links',
  'ai_injection',
  'duplicates',
] as const;
export const ruleIdSchema = z.enum(RULE_IDS);
export type RuleId = z.infer<typeof ruleIdSchema>;

/** Keyword lists. Each is a per-language set of literal phrases and bounded patterns. */
export const LIST_NAMES = [
  'payment_request',
  'payment_benign',
  'payment_bond',
  'payment_upfront',
  'check_overpayment',
  'reshipping',
  'sensitive_request',
  'sensitive_benign',
  'credential_request',
  'credential_negation',
  'request_verb',
  'urgency_pressure',
  'injection',
] as const;
export const listNameSchema = z.enum(LIST_NAMES);
export type ListName = z.infer<typeof listNameSchema>;

export const LANGUAGES = ['en', 'hi'] as const;
export const languageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof languageSchema>;

const phrase = z
  .string()
  .min(3)
  .max(80)
  .refine(
    (p) => p === normalizeText(p).text,
    'phrases must be normalized (NFKC, lowercase, single spaces)',
  );

const pattern = z.string().superRefine((source, ctx) => {
  for (const problem of regexProblems(source)) ctx.addIssue({ code: 'custom', message: problem });
});

export const keywordListSchema = z.strictObject({
  phrases: z.array(phrase).max(200),
  patterns: z.array(pattern).max(40),
});
export type KeywordList = z.infer<typeof keywordListSchema>;

export const signalSchema = z.strictObject({
  /** The flag id. Snake case. */
  id: z.string().regex(/^[a-z][a-z0-9_]{2,47}$/u),
  ruleId: ruleIdSchema,
  /** One line for the rules document. */
  title: z.string().min(5).max(160),
  weight: z.number().min(0).max(1),
  severity: severitySchema,
  /** When this signal can fire on an honest letter. Shown in the rules document. */
  falsePositiveNote: z.string().min(10).max(300),
});
export type Signal = z.infer<typeof signalSchema>;

const domain = z.string().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+){1,3}$/u);

export const scoringSchema = z
  .strictObject({
    llmFlagCap: z.number().min(0).max(1),
    llmTotalCap: z.number().min(0).max(1),
    mediumFrom: z.number().min(0).max(1),
    highFrom: z.number().min(0).max(1),
    criticalFrom: z.number().min(0).max(1),
  })
  .refine((s) => s.llmFlagCap <= s.llmTotalCap, 'llmFlagCap must not exceed llmTotalCap')
  .refine(
    (s) => s.mediumFrom < s.highFrom && s.highFrom < s.criticalFrom,
    'band edges must increase',
  );

export const thresholdsSchema = z.strictObject({
  /** A deadline this close to `now` counts as pressure. */
  urgentHours: z.number().positive(),
  /** Pay components may differ from the stated total by this fraction before we mention it. */
  sumTolerance: z.number().min(0).max(1),
  /** Characters of context kept on each side of a matched phrase when quoting. */
  quoteContext: z.number().int().min(0).max(200),
  /** Most evidence quotes kept per flag. */
  maxEvidence: z.number().int().min(1).max(5),
  /** Benign cues within this many characters of a match cancel it. */
  benignWindow: z.number().int().min(0).max(500),
  /** Letters shorter than this (normalized) are never matched as templates or near copies. */
  minTemplateChars: z.number().int().min(0),
  /** Letters shorter than this (normalized) are Unverified (`too_short`) and never Mismatch. */
  minAnalyzableChars: z.number().int().min(1),
});

export const CONFIRM_LEVELS = ['low', 'unknown'] as const;

export const verificationPolicySchema = z.strictObject({
  /**
   * A field that differs from the issuer record and was extracted with one of these confidence
   * levels is reported as needing confirmation. It does not count as a mismatch until the user
   * confirms the value. A user-confirmed field counts as full confidence.
   */
  confirmBeforeMismatch: z
    .array(z.enum(CONFIRM_LEVELS))
    .max(CONFIRM_LEVELS.length)
    .refine((levels) => new Set(levels).size === levels.length, 'levels must be unique'),
});

const currencyCode = z.string().regex(/^[A-Z]{3}$/u);

export const countryCurrencySchema = z.strictObject({
  /** Names and codes a letter may use for the country, normalized (lowercase, single spaces). */
  names: z
    .array(
      z
        .string()
        .min(2)
        .max(40)
        .refine((n) => n === normalizeText(n).text, 'names must be normalized'),
    )
    .min(1),
  /** Currencies that are normal for the country. */
  currencies: z.array(currencyCode).min(1),
});
export type CountryCurrency = z.infer<typeof countryCurrencySchema>;

/** One character that imitates a basic Latin letter, mapped to that letter. */
export const homoglyphsSchema = z.record(
  z.string().refine((key) => Array.from(key).length === 1, 'a key must be one character'),
  z.string().regex(/^[a-z]$/u, 'a homoglyph must map to one lowercase Latin letter'),
);

export const rulesetSchema = z
  .strictObject({
    version: z.string().regex(/^\d{4}\.\d{1,2}\.\d{1,2}$/u),
    signals: z.array(signalSchema).min(1),
    lists: z.partialRecord(listNameSchema, z.partialRecord(languageSchema, keywordListSchema)),
    freeMailDomains: z.array(domain).min(1),
    shorteners: z.array(domain).min(1),
    scoring: scoringSchema,
    thresholds: thresholdsSchema,
    verification: verificationPolicySchema,
    countryCurrencies: z.array(countryCurrencySchema).min(1),
    homoglyphs: homoglyphsSchema,
  })
  .refine(
    (r) => new Set(r.signals.map((s) => s.id)).size === r.signals.length,
    'signal ids must be unique',
  )
  .refine(
    (r) => Object.entries(r.homoglyphs).every(([from, to]) => from !== to),
    'a homoglyph must not map a character to itself',
  )
  .refine((r) => {
    const names = r.countryCurrencies.flatMap((c) => c.names);
    return new Set(names).size === names.length;
  }, 'a country name may appear only once')
  .refine(
    (r) => LIST_NAMES.every((name) => (r.lists[name]?.en?.phrases.length ?? 0) > 0),
    'every list needs English phrases',
  );
export type Ruleset = z.infer<typeof rulesetSchema>;

/** Validates ruleset data. Errors are readable strings, one per problem. */
export function parseRuleset(source: unknown): Result<Ruleset, string[]> {
  const parsed = rulesetSchema.safeParse(source);
  if (parsed.success) return ok(parsed.data);
  return err(parsed.error.issues.map((i) => `${i.path.join('.') || 'ruleset'}: ${i.message}`));
}
