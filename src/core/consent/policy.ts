import { z } from 'zod';
import {
  COMPENSATION_FIELDS,
  CONSENT_GRANTEE_ROLES,
  CONSENT_PURPOSES,
  consentFieldSchema,
  consentGranteeRoleSchema,
  consentPurposeSchema,
  err,
  ok,
  type ConsentField,
  type ConsentPurpose,
  type Result,
} from '../../shared/index.js';

export const DAY_MS = 24 * 60 * 60 * 1000;

export const consentPolicySchema = z
  .strictObject({
    version: z.string().regex(/^\d{4}\.\d{1,2}\.\d{1,2}$/u),
    requestTtlDays: z.number().int().min(1).max(30),
    defaultGrantDays: z.number().int().min(1).max(90),
    maxGrantDays: z.number().int().min(1).max(90),
    allowedGranteeRoles: z.array(consentGranteeRoleSchema).min(1),
    purposeFields: z.record(consentPurposeSchema, z.array(consentFieldSchema).min(1)),
  })
  .refine((p) => p.defaultGrantDays <= p.maxGrantDays, 'defaultGrantDays cannot exceed maxGrantDays')
  .refine(
    (p) =>
      CONSENT_PURPOSES.every((purpose) => Array.isArray(p.purposeFields[purpose])) &&
      !COMPENSATION_FIELDS.some((f) => p.purposeFields.background_check.includes(f)),
    'background_check may never allow compensation fields',
  );

export type ConsentPolicy = z.infer<typeof consentPolicySchema>;

export const CONSENT_POLICY_DATA: ConsentPolicy = {
  version: '2026.11.7',
  requestTtlDays: 7,
  defaultGrantDays: 30,
  maxGrantDays: 90,
  allowedGranteeRoles: [...CONSENT_GRANTEE_ROLES],
  purposeFields: {
    employment_verification: [
      'employer_name',
      'designation',
      'joining_date',
      'work_location',
      'offer_status',
    ],
    background_check: [
      'employer_name',
      'designation',
      'joining_date',
      'work_location',
      'offer_status',
    ],
    offer_negotiation: [
      'employer_name',
      'designation',
      'joining_date',
      'work_location',
      'offer_status',
      'fixed_pay',
      'variable_pay',
      'total_ctc',
    ],
  },
};

export function parseConsentPolicy(raw: unknown): Result<ConsentPolicy, string[]> {
  const parsed = consentPolicySchema.safeParse(raw);
  if (parsed.success) return ok(parsed.data);
  return err(parsed.error.issues.map((i) => `${i.path.join('.') || 'policy'}: ${i.message}`));
}

const loaded = parseConsentPolicy(CONSENT_POLICY_DATA);
if (!loaded.ok) throw new Error(`Invalid consent policy: ${loaded.error.join('\n')}`);
export const CONSENT_POLICY: ConsentPolicy = loaded.value;

/** True when `field` may ever be requested or released for `purpose` under `policy`. */
export function purposeAllowsField(
  purpose: ConsentPurpose,
  field: ConsentField,
  policy: ConsentPolicy = CONSENT_POLICY,
): boolean {
  return policy.purposeFields[purpose].includes(field);
}
