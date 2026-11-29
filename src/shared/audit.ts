import { z } from 'zod';
import { SHA256_HEX_REGEX } from './cases.js';
import { roleSchema } from './role.js';

export const AUDIT_ACTIONS = [
  'consent.requested',
  'consent.granted',
  'consent.denied',
  'consent.revoked',
  'consent.withdrawn',
  'consent.accessed',
  'consent.expired',
  'case.created',
  'case.submitted',
  'case.triaged',
  'case.info_requested',
  'case.info_provided',
  'case.review_started',
  'case.rejected',
  'case.upheld',
  'case.published',
  'case.appealed',
  'case.appeal_granted',
  'case.appeal_rejected',
  'case.delisted',
  'case.withdrawn',
  'case.closed',
  'registry.listed',
  'registry.delisted',
  'offer.issued',
  'offer.revoked',
  'role.granted',
  'domain.verified',
] as const;
export const auditActionSchema = z.enum(AUDIT_ACTIONS);
export type AuditAction = z.infer<typeof auditActionSchema>;

export const AUDIT_SUBJECT_TYPES = [
  'consent',
  'case',
  'registry',
  'offer',
  'role',
  'domain',
] as const;
export const auditSubjectTypeSchema = z.enum(AUDIT_SUBJECT_TYPES);
export type AuditSubjectType = z.infer<typeof auditSubjectTypeSchema>;

export const AUDIT_VERIFY_REASONS = [
  'seq_gap',
  'prev_mismatch',
  'hash_mismatch',
  'time_regression',
  'genesis_mismatch',
  'truncated',
] as const;
export const auditVerifyReasonSchema = z.enum(AUDIT_VERIFY_REASONS);
export type AuditVerifyReason = z.infer<typeof auditVerifyReasonSchema>;

export const auditEntrySchema = z.strictObject({
  v: z.literal(1),
  streamId: z.string().min(1).max(128),
  seq: z.number().int().min(1),
  at: z.number().int().nonnegative(),
  actor: z.strictObject({
    uidHash: z.string().regex(SHA256_HEX_REGEX),
    role: roleSchema,
  }),
  action: auditActionSchema,
  subject: z.strictObject({
    type: auditSubjectTypeSchema,
    id: z.string().min(1).max(128),
  }),
  detailsHash: z.string().regex(SHA256_HEX_REGEX),
  prevHash: z.string().regex(SHA256_HEX_REGEX),
  hash: z.string().regex(SHA256_HEX_REGEX),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditCheckpointSchema = z.strictObject({
  streamId: z.string().min(1).max(128),
  headSeq: z.number().int().min(1),
  headHash: z.string().regex(SHA256_HEX_REGEX),
  at: z.number().int().nonnegative(),
});
export type AuditCheckpoint = z.infer<typeof auditCheckpointSchema>;
