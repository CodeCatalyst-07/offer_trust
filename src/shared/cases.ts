import { z } from 'zod';
import { keyedDigestSchema, reportIdentifierKindSchema } from './identifiers.js';

export const REPORT_CATEGORIES = [
  'advance_fee',
  'fake_offer',
  'impersonation',
  'data_harvesting',
  'fake_check',
  'other',
] as const;
export const reportCategorySchema = z.enum(REPORT_CATEGORIES);
export type ReportCategory = z.infer<typeof reportCategorySchema>;

export const EVIDENCE_ITEM_TYPES = [
  'redacted_text',
  'letter_excerpt_hash',
  'payment_receipt_hash',
  'chat_excerpt',
  'check_report_ref',
] as const;
export const evidenceItemTypeSchema = z.enum(EVIDENCE_ITEM_TYPES);
export type EvidenceItemType = z.infer<typeof evidenceItemTypeSchema>;

export const CASE_STATES = [
  'draft',
  'submitted',
  'triage',
  'needs_info',
  'under_review',
  'rejected',
  'upheld',
  'published',
  'appealed',
  'delisted',
  'withdrawn',
  'closed',
] as const;
export const caseStateSchema = z.enum(CASE_STATES);
export type CaseState = z.infer<typeof caseStateSchema>;

export const TERMINAL_CASE_STATES: readonly CaseState[] = [
  'rejected',
  'delisted',
  'withdrawn',
  'closed',
] as const;

export const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/u;

export const evidenceItemSchema = z.strictObject({
  type: evidenceItemTypeSchema,
  sha256: z.string().regex(SHA256_HEX_REGEX),
  redactedExcerpt: z.string().max(500),
  approxDate: z.string().regex(/^\d{4}-\d{2}(?:-\d{2})?$/u),
  quoteHash: z.string().regex(SHA256_HEX_REGEX).optional(),
  matchesScamKit: z.boolean().optional(),
});
export type EvidenceItem = z.infer<typeof evidenceItemSchema>;

export const caseIdentifierSchema = z.strictObject({
  kind: reportIdentifierKindSchema,
  digest: keyedDigestSchema,
  /** Safe display form: domain, company name, CIN, or masked email/phone. */
  display: z.string().min(1).max(200),
  /** Registrable domain (for `domain` or `email`) used to verify company appeal authority. */
  domainForAppeal: z.string().min(1).max(254).optional(),
});
export type CaseIdentifier = z.infer<typeof caseIdentifierSchema>;

export const caseRecordSchema = z.strictObject({
  id: z.string().min(1).max(128),
  version: z.number().int().min(1),
  status: caseStateSchema,
  category: reportCategorySchema,
  identifiers: z.array(caseIdentifierSchema).min(1).max(20),
  narrative: z.string().max(2000),
  evidence: z.array(evidenceItemSchema).max(20),
  reporterUidHash: z.string().regex(SHA256_HEX_REGEX),
  distinctReporterHashes: z.array(z.string().regex(SHA256_HEX_REGEX)).min(1),
  upheldBy: z.string().regex(SHA256_HEX_REGEX).optional(),
  publishedBy: z.string().regex(SHA256_HEX_REGEX).optional(),
  appealReviewedBy: z.string().regex(SHA256_HEX_REGEX).optional(),
  appealReviewed: z.boolean().optional(),
  rationaleCode: z.string().min(1).max(64).optional(),
  decisionReason: z.string().max(2000).optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  needsInfoAt: z.number().int().nonnegative().optional(),
  publishedAt: z.number().int().nonnegative().optional(),
  appealedAt: z.number().int().nonnegative().optional(),
  listedAt: z.number().int().nonnegative().optional(),
});
export type CaseRecord = z.infer<typeof caseRecordSchema>;

export const PUBLIC_REGISTRY_NOTICE = 'Listed after moderator review of submitted evidence.' as const;

export const publicRegistryEntrySchema = z.strictObject({
  id: z.string().min(1).max(128),
  identifierDisplay: z.string().min(1).max(200),
  identifierKind: reportIdentifierKindSchema,
  category: reportCategorySchema,
  listedAt: z.number().int().nonnegative(),
  status: z.enum(['listed', 'listed_under_appeal']),
  notice: z.literal(PUBLIC_REGISTRY_NOTICE),
});
export type PublicRegistryEntry = z.infer<typeof publicRegistryEntrySchema>;
