import { z } from 'zod';

/** A short excerpt from the letter that supports a flag. Verified to exist in the text. */
export const evidenceSchema = z
  .strictObject({
    /** Which part of the letter or record this came from, e.g. `text`, `senderEmail`. */
    field: z.string().min(1).max(64),
    quote: z.string().min(1).max(500),
    page: z.number().int().positive().optional(),
    /**
     * Where the quote sits in the letter text, as offsets into the normalized text with the
     * letter's own capitalization (`text.slice(start, end) === quote`). Only quotes from the
     * letter body (`field: 'text'`) have a span.
     */
    start: z.number().int().nonnegative().optional(),
    end: z.number().int().positive().optional(),
  })
  .refine((e) => (e.start === undefined) === (e.end === undefined), {
    error: 'start and end go together',
  })
  .refine(
    (e) => e.start === undefined || (e.field === 'text' && e.end !== undefined && e.end > e.start),
    {
      error: 'a span belongs to a text quote and must not be empty',
    },
  );
export type Evidence = z.infer<typeof evidenceSchema>;

export const SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'] as const;
export const severitySchema = z.enum(SEVERITIES);
export type Severity = z.infer<typeof severitySchema>;

/** Plain-language explanation shown to people: what we saw, why it matters, what to do. */
export const plainSchema = z.strictObject({
  saw: z.string().min(1).max(600),
  matters: z.string().min(1).max(600),
  todo: z.string().min(1).max(600),
});
export type Plain = z.infer<typeof plainSchema>;

export const flagSourceSchema = z.enum(['rule', 'llm']);
export type FlagSource = z.infer<typeof flagSourceSchema>;

/**
 * One explainable risk signal. `id` names the signal (for example `payment_demand`).
 * `weight` is the signal's contribution to the risk score, from 0 to 1.
 */
export const flagSchema = z.strictObject({
  id: z.string().min(1).max(64),
  source: flagSourceSchema,
  ruleset: z.string().min(1).max(32),
  weight: z.number().min(0).max(1),
  severity: severitySchema,
  evidence: z.array(evidenceSchema).min(1).max(5),
  plain: plainSchema,
  /** Keyword lists that matched, such as `en` or `hi`. Present for keyword-driven signals. */
  languages: z.array(z.string().min(2).max(8)).max(8).optional(),
});
export type Flag = z.infer<typeof flagSchema>;
