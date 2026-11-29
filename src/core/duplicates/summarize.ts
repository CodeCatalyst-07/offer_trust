import type { OfferFields } from '../../shared/index.js';
import { sha256Hex } from '../hash.js';
import { extractIdentifiers, identifierHash } from '../identifiers.js';
import { keyedHash } from '../keyed-hash.js';
import { RULESET } from '../ruleset/index.js';
import { minhashOfText } from '../similarity/index.js';
import { normalizeText } from '../text/normalize.js';
import { skeletonHash } from '../text/skeleton.js';
import type { KnownDocumentSummary } from './types.js';

export interface SummarizeInput {
  readonly id: string;
  readonly text: string;
  readonly fields: OfferFields;
  readonly pepper: string;
  readonly fileHash?: string | undefined;
  readonly issuerVerified: boolean;
}

const nameKey = (value: string | undefined): string | null => {
  const key = value === undefined ? '' : normalizeText(value).text;
  return key.length > 0 ? key : null;
};

/** Keyed hash of the claimed company name, or null when the letter names no company. */
export function claimedIssuerKey(fields: OfferFields, pepper: string): string | null {
  const name = nameKey(fields.companyName);
  return name === null ? null : keyedHash(pepper, 'claimed-issuer', name);
}

/** Keyed hash of the candidate (by name, else by email), or null. */
export function candidateKey(fields: OfferFields, pepper: string): string | null {
  const name = nameKey(fields.candidateName);
  if (name !== null) return keyedHash(pepper, 'candidate', name);
  const email = nameKey(fields.candidateEmail);
  return email === null ? null : keyedHash(pepper, 'candidate', email);
}

const CONTACT_KINDS = new Set(['email', 'phone', 'payment']);

/** Builds the stored summary of a letter. */
export function summarizeDocument(input: SummarizeInput): KnownDocumentSummary {
  const normalized = normalizeText(input.text).text;
  const eligible = normalized.length >= RULESET.thresholds.minTemplateChars;
  const contacts = extractIdentifiers(normalized, input.fields)
    .filter((i) => CONTACT_KINDS.has(i.kind))
    .map((i) => identifierHash(input.pepper, i.kind, i.value));
  return {
    id: input.id,
    fileHash: input.fileHash,
    textHash: sha256Hex(normalized),
    skeletonHash: eligible ? skeletonHash(normalized, input.fields) : '',
    minhash: eligible ? minhashOfText(normalized) : [],
    claimedIssuerKey: claimedIssuerKey(input.fields, input.pepper),
    candidateKeyHash: candidateKey(input.fields, input.pepper),
    contactHashes: [...new Set(contacts)].sort(),
    issuerVerified: input.issuerVerified,
  };
}
