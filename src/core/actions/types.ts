import type { Role, RiskBand, VerificationStatus } from '../../shared/index.js';

/** The facts that decide what a person should do next. */
export interface ActionContext {
  readonly role: Role;
  readonly verification: VerificationStatus;
  readonly band: RiskBand;
  /** A payment, fee or deposit is demanded. */
  readonly paymentDemanded: boolean;
  /** The letter claims to come from the user's own organisation (for hr and company roles). */
  readonly ownOrganisationLetter: boolean;
  /** Some claims made about the letter had no quote that could be found in it. */
  readonly claimsLackEvidence: boolean;
  /** A field that differs from the issuer record was read with low confidence, so ask first. */
  readonly needsConfirmation: boolean;
  /** The submitted text is below the minimum analyzable length. */
  readonly tooShort: boolean;
}

/** A condition. A missing key matches anything. A list matches any of its members. */
export type Condition<T> = T | readonly T[];

export interface ActionWhen {
  readonly role: Condition<Role>;
  readonly verification?: Condition<VerificationStatus>;
  readonly band?: Condition<RiskBand>;
  readonly paymentDemanded?: boolean;
  readonly ownOrganisationLetter?: boolean;
  readonly claimsLackEvidence?: boolean;
  readonly needsConfirmation?: boolean;
  readonly tooShort?: boolean;
}

/** One row of the decision table. The first row that matches wins. */
export interface ActionRow {
  readonly id: string;
  readonly when: ActionWhen;
  readonly headline: string;
  readonly steps: readonly string[];
}

export const ALL_BANDS = ['low', 'medium', 'high', 'critical'] as const;
export const SERIOUS = ['high', 'critical'] as const;
export const MILD = ['low', 'medium'] as const;
