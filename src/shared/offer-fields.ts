import { z } from 'zod';

/**
 * Fields extracted from an offer letter (by a person or, in a later phase, by an LLM).
 * Everything is optional because extraction can miss a field. Dates are ISO `YYYY-MM-DD`.
 * Unknown keys are rejected so extraction output cannot smuggle in extra data.
 */

export const OFFER_FIELD_NAMES = [
  'candidateName',
  'candidateEmail',
  'companyName',
  'senderEmail',
  'companyWebsite',
  'roleTitle',
  'country',
  'currency',
  'baseSalary',
  'payComponents',
  'totalCompensation',
  'offerDate',
  'joiningDate',
  'acceptanceDeadline',
  'signatoryName',
  'signatoryTitle',
  'registeredAddress',
  'registrationNumber',
  'issuerCode',
  'phones',
  'urls',
  'paymentInstructions',
] as const;

export const offerFieldNameSchema = z.enum(OFFER_FIELD_NAMES);
export type OfferFieldName = z.infer<typeof offerFieldNameSchema>;

export const confidenceSchema = z.enum(['high', 'low']);
export type Confidence = z.infer<typeof confidenceSchema>;

const text = z.string().max(2000);
const listOfText = z.array(text).max(50);
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const amount = z.number().nonnegative();

export const PAY_PERIODS = ['hourly', 'daily', 'weekly', 'monthly', 'annual', 'one_time'] as const;
export const payPeriodSchema = z.enum(PAY_PERIODS);
export type PayPeriod = z.infer<typeof payPeriodSchema>;

export const payComponentSchema = z.strictObject({
  name: text,
  amount,
  period: payPeriodSchema,
});
export type PayComponent = z.infer<typeof payComponentSchema>;

export const offerFieldsSchema = z.strictObject({
  candidateName: text.optional(),
  candidateEmail: text.optional(),
  companyName: text.optional(),
  senderEmail: text.optional(),
  companyWebsite: text.optional(),
  roleTitle: text.optional(),
  country: text.optional(),
  currency: z.string().max(10).optional(),
  baseSalary: amount.optional(),
  payComponents: z.array(payComponentSchema).max(50).optional(),
  totalCompensation: amount.optional(),
  offerDate: isoDateSchema.optional(),
  joiningDate: isoDateSchema.optional(),
  acceptanceDeadline: isoDateSchema.optional(),
  signatoryName: text.optional(),
  signatoryTitle: text.optional(),
  registeredAddress: text.optional(),
  registrationNumber: text.optional(),
  issuerCode: text.optional(),
  phones: listOfText.optional(),
  urls: listOfText.optional(),
  paymentInstructions: listOfText.optional(),
  /** How sure the extractor is about each field. A missing entry means unknown. */
  confidence: z.partialRecord(offerFieldNameSchema, confidenceSchema).optional(),
});
export type OfferFields = z.infer<typeof offerFieldsSchema>;
