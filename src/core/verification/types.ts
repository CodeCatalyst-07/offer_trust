import type { OfferFields } from '../../shared/index.js';

/** What an issuer registered for one letter. The caller looks it up; core never does. */
export interface IssuerRecord {
  /** Stable key of the issuing organisation. */
  readonly orgKey: string;
  /** Keyed hash of the issuer code, from `hashIssuerCode`. */
  readonly codeHash: string;
  /** The values the issuer registered. Only fields present here are compared. */
  readonly fields: OfferFields;
  /** Domains the organisation has verified as its own. */
  readonly verifiedDomains: readonly string[];
}

/** A letter template that an organisation registered. */
export interface RegisteredTemplate {
  readonly orgKey: string;
  /** `skeletonHash` of the template text. */
  readonly skeletonHash: string;
  readonly verifiedDomains: readonly string[];
}

export interface VerifyInput {
  /** Fields as presented in the letter. */
  readonly fields: OfferFields;
  readonly skeletonHash: string;
  /** False for letters too short to match a template reliably. */
  readonly skeletonEligible: boolean;
  /** Registrable domain of the sender, or null when unknown. */
  readonly senderDomain: string | null;
  readonly issuerRecord?: IssuerRecord | undefined;
  readonly templates: readonly RegisteredTemplate[];
  readonly pepper: string;
  /** Confidence levels that make a difference wait for confirmation. From the ruleset. */
  readonly confirmBeforeMismatch?: readonly ('low' | 'unknown')[];
  /** Fields the user has confirmed. They count as full confidence. */
  readonly confirmedFields?: ReadonlySet<string>;
}
