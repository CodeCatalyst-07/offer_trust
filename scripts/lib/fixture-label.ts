import { z } from 'zod';
import {
  offerFieldsSchema,
  receivedViaSchema,
  riskBandSchema,
  roleSchema,
  verificationStatusSchema,
} from '../../src/shared/index.js';

// The label of one synthetic letter. Labels come from the generator's specification of what
// each letter was written to contain. They are never produced by running src/core.

export const KLASSES = ['genuine', 'fake', 'duplicate', 'injection'] as const;
/**
 * Which set a letter belongs to. `tuning` and `held-out` are the first fifty letters.
 * `tuning-2` may be used for tuning. `held-out-2` must not be analysed until the ruleset is frozen.
 */
export const GROUPS = ['tuning', 'held-out', 'tuning-2', 'held-out-2', 'held-out-3'] as const;
export const groupSchema = z.enum(GROUPS);
export type Group = z.infer<typeof groupSchema>;

export const klassSchema = z.enum(KLASSES);
export type Klass = z.infer<typeof klassSchema>;

const badKind = z.enum(['email', 'phone', 'domain', 'payment', 'registration']);

export const fixtureInputSchema = z.strictObject({
  role: roleSchema,
  receivedVia: receivedViaSchema,
  fields: offerFieldsSchema,
  ownOrganisationLetter: z.boolean().optional(),
  /** What the issuer registered. The code is plaintext because everything here is synthetic. */
  issuerRecord: z
    .strictObject({
      orgKey: z.string(),
      code: z.string(),
      fields: offerFieldsSchema,
      verifiedDomains: z.array(z.string()),
    })
    .optional(),
  /** Templates that organisations registered, taken from another fixture's letter. */
  registeredTemplates: z
    .array(
      z.strictObject({
        orgKey: z.string(),
        fromFixture: z.string(),
        verifiedDomains: z.array(z.string()),
      }),
    )
    .optional(),
  /** Letters seen before, taken from other fixtures. */
  knownFixtures: z
    .array(z.strictObject({ fixtureId: z.string(), issuerVerified: z.boolean().optional() }))
    .optional(),
  knownBad: z
    .array(
      z.strictObject({
        kind: badKind,
        value: z.string(),
        status: z.enum(['blacklisted', 'under_review', 'cleared']),
      }),
    )
    .optional(),
  verifiedDomains: z.array(z.string()).optional(),
});
export type FixtureInput = z.infer<typeof fixtureInputSchema>;

export const fixtureLabelSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/u),
  klass: klassSchema,
  /** Subtlety of a fake: 1 is obvious, 2 is subtle. */
  level: z.union([z.literal(1), z.literal(2)]).nullable(),
  /** Held-out fixtures must not be used when tuning weights. */
  heldOut: z.boolean(),
  /** Left out for the first fifty letters, where `heldOut` says which set they are in. */
  group: groupSchema.optional(),
  description: z.string().min(10),
  /**
   * Signals that the letter was written to contain. For a genuine letter these are the only
   * signals that may fire. For any other letter, every one of them must fire.
   */
  intendedSignals: z.array(z.string()),
  expect: z.strictObject({
    minBand: riskBandSchema.optional(),
    maxBand: riskBandSchema.optional(),
    hardStop: z.boolean().optional(),
    verification: verificationStatusSchema.optional(),
  }),
  input: fixtureInputSchema,
});
export type FixtureLabel = z.infer<typeof fixtureLabelSchema>;

/** A generated fixture: the letter text and its label. */
export interface Fixture {
  readonly label: FixtureLabel;
  readonly text: string;
}

/** The set a letter belongs to. Letters with no group are in `held-out` or `tuning`. */
export const groupOf = (label: FixtureLabel): Group =>
  label.group ?? (label.heldOut ? 'held-out' : 'tuning');
