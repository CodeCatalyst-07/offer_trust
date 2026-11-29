import { z } from 'zod';
import { flagSchema } from './flag.js';

/** How the user received the offer. Context for some rules and for the next action. */
export const RECEIVED_VIA = ['portal', 'email', 'chat_app', 'unknown'] as const;
export const receivedViaSchema = z.enum(RECEIVED_VIA);
export type ReceivedVia = z.infer<typeof receivedViaSchema>;

export const BANDS = ['low', 'medium', 'high', 'critical'] as const;
export const riskBandSchema = z.enum(BANDS);
export type RiskBand = z.infer<typeof riskBandSchema>;

export const VERIFICATION_STATUSES = ['verified', 'mismatch', 'unverified'] as const;
export const verificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

const comparable = z.union([z.string(), z.number()]).nullable();

/** One field whose presented value differs from the issuer's record. */
export const fieldDiffSchema = z.strictObject({
  field: z.string().min(1).max(64),
  presented: comparable,
  expected: comparable,
  /** The extractor was not sure of this field, so the user should confirm it first. */
  needsConfirmation: z.boolean().optional(),
});
export type FieldDiff = z.infer<typeof fieldDiffSchema>;

export const VERIFICATION_REASONS = [
  'matched',
  'code_absent',
  'code_malformed',
  'code_misread',
  'code_not_matching',
  'fields_differ',
  'impersonation',
  'template_known_domain',
  'no_record',
  'needs_confirmation',
  'too_short',
] as const;
export const verificationReasonSchema = z.enum(VERIFICATION_REASONS);
export type VerificationReason = z.infer<typeof verificationReasonSchema>;

export const verificationResultSchema = z.strictObject({
  status: verificationStatusSchema,
  reasons: z.array(verificationReasonSchema),
  diffs: z.array(fieldDiffSchema),
  /** The issuing organisation that the letter matched, when there is one. */
  matchedOrgKey: z.string().optional(),
});
export type VerificationResult = z.infer<typeof verificationResultSchema>;

export const DUPLICATE_KINDS = [
  'exact_file',
  'exact_text',
  'near_duplicate',
  'same_letter_different_candidate',
  'scam_kit',
  'reused_contact',
  'same_candidate_other_company',
] as const;
export const duplicateKindSchema = z.enum(DUPLICATE_KINDS);
export type DuplicateKind = z.infer<typeof duplicateKindSchema>;

export const duplicateFindingSchema = z.strictObject({
  kind: duplicateKindSchema,
  /** Ids of the known documents involved. */
  documentIds: z.array(z.string()).min(1),
  /** Estimated similarity from 0 to 1, for near duplicates. */
  similarity: z.number().min(0).max(1).optional(),
  /** True when the finding is shown for context only and never changes the score. */
  informational: z.boolean(),
});
export type DuplicateFinding = z.infer<typeof duplicateFindingSchema>;

export const secondaryActionSchema = z.strictObject({
  id: z.string().min(1),
  headline: z.string().min(1).max(300),
  steps: z.array(z.string().min(1).max(300)).min(1).max(6),
});
export type SecondaryAction = z.infer<typeof secondaryActionSchema>;

export const nextActionSchema = z.strictObject({
  id: z.string().min(1),
  headline: z.string().min(1).max(300),
  steps: z.array(z.string().min(1).max(300)).min(1).max(6),
  secondary: secondaryActionSchema.optional(),
});
export type NextAction = z.infer<typeof nextActionSchema>;

export const HARD_STOP_IDS = ['issuer_mismatch', 'blacklist_with_payment'] as const;
export const hardStopSchema = z.strictObject({
  id: z.enum(HARD_STOP_IDS),
  flagIds: z.array(z.string()).min(1),
});
export type HardStop = z.infer<typeof hardStopSchema>;

/**
 * The full result of checking one offer. The band always comes with the flags that produced it,
 * never as a bare number.
 */
export const analysisResultSchema = z.strictObject({
  flags: z.array(flagSchema),
  score: z.number().min(0).max(1),
  band: riskBandSchema,
  hardStops: z.array(hardStopSchema),
  verification: verificationResultSchema,
  duplicates: z.array(duplicateFindingSchema),
  action: nextActionSchema,
  rulesetVersion: z.string().min(1),
  /** True when the input was longer than the processing limit and was cut. */
  truncated: z.boolean(),
});
export type AnalysisResult = z.infer<typeof analysisResultSchema>;
