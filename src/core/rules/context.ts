import type { OfferFields, ReceivedVia, Role, VerificationResult } from '../../shared/index.js';
import { evidenceSource } from '../flags.js';
import { senderDomainOf } from '../identifiers.js';
import { RULESET, type Ruleset } from '../ruleset/index.js';
import type { NormalizedText } from '../text/normalize.js';
import type { KnownBadIdentifier, RuleContext } from './types.js';

export interface ContextInput {
  readonly normalized: NormalizedText;
  readonly fields: OfferFields;
  readonly verification: VerificationResult;
  readonly knownBad?: readonly KnownBadIdentifier[];
  readonly verifiedDomains?: readonly string[];
  readonly role?: Role;
  readonly receivedVia?: ReceivedVia;
  readonly now: number;
  readonly pepper: string;
  readonly ruleset?: Ruleset;
}

/** Collects everything a rule may read into one immutable object. */
export function buildContext(input: ContextInput): RuleContext {
  const email = input.fields.senderEmail?.trim() ?? '';
  const ruleset = input.ruleset ?? RULESET;
  return {
    text: input.normalized.text,
    normalized: input.normalized,
    fields: input.fields,
    sender: {
      email: email === '' ? null : email,
      domain: senderDomainOf(email === '' ? undefined : email),
    },
    verification: input.verification,
    knownBad: input.knownBad ?? [],
    verifiedDomains: input.verifiedDomains ?? [],
    user: { role: input.role ?? 'candidate', receivedVia: input.receivedVia ?? 'unknown' },
    now: input.now,
    pepper: input.pepper,
    ruleset,
    source: evidenceSource(input.normalized.text, input.fields, ruleset),
  };
}
