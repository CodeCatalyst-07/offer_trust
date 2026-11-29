import type { Flag, ReceivedVia, Role, VerificationResult } from '../../shared/index.js';
import type { EvidenceSource } from '../flags.js';
import type { IdentifierKind } from '../identifiers.js';
import type { RuleId, Ruleset } from '../ruleset/index.js';
import type { NormalizedText } from '../text/normalize.js';
import type { OfferFields } from '../../shared/index.js';

/** An identifier that someone reported. Only `blacklisted` entries count as a hit. */
export interface KnownBadIdentifier {
  readonly kind: IdentifierKind;
  /** Keyed hash from `identifierHash`. */
  readonly hash: string;
  readonly status: 'blacklisted' | 'under_review' | 'cleared';
}

export interface RuleContext {
  /** Normalized letter text. All quotes are taken from here. */
  readonly text: string;
  readonly normalized: NormalizedText;
  readonly fields: OfferFields;
  readonly sender: { readonly email: string | null; readonly domain: string | null };
  readonly verification: VerificationResult;
  readonly knownBad: readonly KnownBadIdentifier[];
  readonly verifiedDomains: readonly string[];
  readonly user: { readonly role: Role; readonly receivedVia: ReceivedVia };
  /** The current time in milliseconds since 1970, supplied by the caller. */
  readonly now: number;
  readonly pepper: string;
  readonly ruleset: Ruleset;
  readonly source: EvidenceSource;
}

/** A rule is a pure function from the context to the flags it raises. */
export type Rule = (ctx: RuleContext) => Flag[];

export interface RuleDefinition {
  readonly id: RuleId;
  readonly run: Rule;
}
