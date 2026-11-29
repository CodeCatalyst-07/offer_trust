import { z } from 'zod';

export const CONSENT_FIELDS = [
  'employer_name',
  'designation',
  'joining_date',
  'work_location',
  'offer_status',
  'fixed_pay',
  'variable_pay',
  'total_ctc',
] as const;
export const consentFieldSchema = z.enum(CONSENT_FIELDS);
export type ConsentField = z.infer<typeof consentFieldSchema>;

export const COMPENSATION_FIELDS: readonly ConsentField[] = [
  'fixed_pay',
  'variable_pay',
  'total_ctc',
] as const;

export const CONSENT_GRANULARITIES = ['exact', 'band', 'meets_threshold'] as const;
export const consentGranularitySchema = z.enum(CONSENT_GRANULARITIES);
export type ConsentGranularity = z.infer<typeof consentGranularitySchema>;

export const CONSENT_PURPOSES = [
  'employment_verification',
  'offer_negotiation',
  'background_check',
] as const;
export const consentPurposeSchema = z.enum(CONSENT_PURPOSES);
export type ConsentPurpose = z.infer<typeof consentPurposeSchema>;

export const CONSENT_STATES = [
  'requested',
  'granted',
  'denied',
  'withdrawn',
  'expired',
  'revoked',
] as const;
export const consentStateSchema = z.enum(CONSENT_STATES);
export type ConsentState = z.infer<typeof consentStateSchema>;

export const CONSENT_GRANTEE_TYPES = ['user', 'org'] as const;
export const consentGranteeTypeSchema = z.enum(CONSENT_GRANTEE_TYPES);
export type ConsentGranteeType = z.infer<typeof consentGranteeTypeSchema>;

export const CONSENT_GRANTEE_ROLES = ['hr', 'company'] as const;
export const consentGranteeRoleSchema = z.enum(CONSENT_GRANTEE_ROLES);
export type ConsentGranteeRole = z.infer<typeof consentGranteeRoleSchema>;

export const CONSENT_DENY_REASONS = [
  'not_grantee',
  'expired',
  'revoked',
  'field_not_in_scope',
  'purpose_mismatch',
  'offer_not_verified',
  'offer_changed',
  'role_not_allowed',
  'policy_forbids_field',
  'not_granted',
] as const;
export const consentDenyReasonSchema = z.enum(CONSENT_DENY_REASONS);
export type ConsentDenyReason = z.infer<typeof consentDenyReasonSchema>;

export const consentFieldScopesSchema = z.partialRecord(
  consentFieldSchema,
  consentGranularitySchema,
);
export type ConsentFieldScopes = z.infer<typeof consentFieldScopesSchema>;

export const consentGrantSchema = z.strictObject({
  id: z.string().min(1).max(128),
  version: z.number().int().min(1),
  status: consentStateSchema,
  grantorUid: z.string().min(1).max(128),
  granteeId: z.string().min(1).max(128),
  granteeType: consentGranteeTypeSchema,
  granteeRole: consentGranteeRoleSchema,
  offerRef: z.string().min(1).max(128),
  offerRecordVersion: z.number().int().min(1),
  purpose: consentPurposeSchema,
  requestedFields: z.array(consentFieldSchema).min(1).max(CONSENT_FIELDS.length),
  grantedFields: consentFieldScopesSchema,
  requestedAt: z.number().int().nonnegative(),
  expiresAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  decidedAt: z.number().int().nonnegative().optional(),
});
export type ConsentGrant = z.infer<typeof consentGrantSchema>;

export const consentAccessDecisionSchema = z.strictObject({
  allow: z.boolean(),
  effect: z.enum(['allow', 'deny']),
  reasons: z.array(consentDenyReasonSchema),
  grantId: z.string().min(1),
});
export type ConsentAccessDecision = z.infer<typeof consentAccessDecisionSchema>;
