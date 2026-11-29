import { z } from 'zod';

/**
 * Normalizable entity identifier kinds used for consent, reporting, and keyed lookup.
 * PAN and Aadhaar are intentionally excluded: they are redacted, never stored as identifiers.
 */
export const ENTITY_IDENTIFIER_KINDS = [
  'email',
  'phone',
  'domain',
  'url',
  'company_name',
  'cin',
  'gstin',
] as const;
export const entityIdentifierKindSchema = z.enum(ENTITY_IDENTIFIER_KINDS);
export type EntityIdentifierKind = z.infer<typeof entityIdentifierKindSchema>;

/** Identifier kinds that can accuse an entity in a fraud report. */
export const REPORT_IDENTIFIER_KINDS = [
  'domain',
  'email',
  'phone',
  'company_name',
  'cin',
] as const;
export const reportIdentifierKindSchema = z.enum(REPORT_IDENTIFIER_KINDS);
export type ReportIdentifierKind = z.infer<typeof reportIdentifierKindSchema>;

export const PEPPER_KID_REGEX = /^k[0-9]{1,4}$/u;

export const keyedDigestSchema = z.strictObject({
  kid: z.string().regex(PEPPER_KID_REGEX),
  digest: z.string().regex(/^[0-9a-f]{64}$/u),
});
export type KeyedDigest = z.infer<typeof keyedDigestSchema>;

export const REDACTION_KINDS = [
  'aadhaar',
  'pan',
  'card',
  'bank_account',
  'otp',
  'phone',
  'email',
] as const;
export type RedactionKind = (typeof REDACTION_KINDS)[number];
