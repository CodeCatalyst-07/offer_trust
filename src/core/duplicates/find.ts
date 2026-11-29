import type { DuplicateFinding, DuplicateKind } from '../../shared/index.js';
import { jaccardEstimate, DEFAULT_NEAR_DUPLICATE_THRESHOLD } from '../similarity/index.js';
import type { KnownDocumentSummary } from './types.js';

/** Most document ids listed in one finding. */
const MAX_IDS = 10;
/** Different unverified claimed issuers (including this letter's) that make a scam kit. */
const KIT_ISSUERS = 3;

const sameKey = (a: string | null, b: string | null): boolean => a !== null && a === b;
const differentKey = (a: string | null, b: string | null): boolean =>
  a !== null && b !== null && a !== b;
const byId = (a: KnownDocumentSummary, b: KnownDocumentSummary): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function finding(
  kind: DuplicateKind,
  docs: readonly KnownDocumentSummary[],
  informational: boolean,
  similarity?: number,
): DuplicateFinding {
  return {
    kind,
    documentIds: docs.slice(0, MAX_IDS).map((d) => d.id),
    ...(similarity === undefined ? {} : { similarity }),
    informational,
  };
}

/**
 * Compares a letter with documents seen before. Findings, in order:
 * exact repeats, near duplicates, the same letter for different candidates, one template
 * under three or more unverified issuers (a template kit), contact details reused across
 * unrelated issuers, and (for information only) the same candidate at other companies.
 *
 * A repeat for the same candidate is informational. Findings are reported even for a verified
 * issuer; whether they affect risk is decided by `duplicateFlags`.
 */
export function findDuplicates(
  current: KnownDocumentSummary,
  known: readonly KnownDocumentSummary[],
  threshold: number = DEFAULT_NEAR_DUPLICATE_THRESHOLD,
): DuplicateFinding[] {
  const others = known.filter((d) => d.id !== current.id).sort(byId);
  const out: DuplicateFinding[] = [];
  const bySame = (
    docs: readonly KnownDocumentSummary[],
  ): [KnownDocumentSummary[], KnownDocumentSummary[]] => {
    const same = docs.filter((d) => sameKey(d.candidateKeyHash, current.candidateKeyHash));
    return [docs.filter((d) => !same.includes(d)), same];
  };

  const exactFile =
    current.fileHash === undefined ? [] : others.filter((d) => d.fileHash === current.fileHash);
  const exactText = others.filter((d) => d.textHash === current.textHash && !exactFile.includes(d));
  for (const [kind, docs] of [
    ['exact_file', exactFile],
    ['exact_text', exactText],
  ] as const) {
    const [other, same] = bySame(docs);
    if (other.length > 0) out.push(finding(kind, other, false));
    if (same.length > 0) out.push(finding(kind, same, true));
  }

  const sameSkeleton =
    current.skeletonHash === ''
      ? []
      : others.filter((d) => d.skeletonHash === current.skeletonHash);
  const otherCandidates = sameSkeleton.filter(
    (d) =>
      differentKey(d.candidateKeyHash, current.candidateKeyHash) && d.textHash !== current.textHash,
  );
  const sameIssuer = otherCandidates.filter((d) =>
    sameKey(d.claimedIssuerKey, current.claimedIssuerKey),
  );

  // A letter that is the same wording for another candidate is reported once, as that.
  const reported = new Set([...exactFile, ...exactText, ...sameIssuer].map((d) => d.id));
  const near = others
    .filter((d) => !reported.has(d.id) && d.minhash.length > 0 && current.minhash.length > 0)
    .map((d) => ({ d, similarity: jaccardEstimate(current.minhash, d.minhash) }))
    .filter((x) => x.similarity >= threshold);
  const [nearOther, nearSame] = bySame(near.map((x) => x.d));
  const top = (docs: readonly KnownDocumentSummary[]): number =>
    Math.max(...near.filter((x) => docs.includes(x.d)).map((x) => x.similarity));
  if (nearOther.length > 0) out.push(finding('near_duplicate', nearOther, false, top(nearOther)));
  if (nearSame.length > 0) out.push(finding('near_duplicate', nearSame, true, top(nearSame)));

  if (sameIssuer.length > 0)
    out.push(finding('same_letter_different_candidate', sameIssuer, false));

  const unverified = sameSkeleton.filter((d) => !d.issuerVerified && d.claimedIssuerKey !== null);
  const issuers = new Set(unverified.map((d) => d.claimedIssuerKey));
  if (current.claimedIssuerKey !== null) issuers.add(current.claimedIssuerKey);
  if (!current.issuerVerified && issuers.size >= KIT_ISSUERS) {
    out.push(
      finding(
        'scam_kit',
        unverified.filter((d) => d.claimedIssuerKey !== current.claimedIssuerKey),
        false,
      ),
    );
  }

  const contacts = new Set(current.contactHashes);
  const reused = others.filter(
    (d) =>
      differentKey(d.claimedIssuerKey, current.claimedIssuerKey) &&
      d.contactHashes.some((h) => contacts.has(h)),
  );
  if (reused.length > 0) out.push(finding('reused_contact', reused, false));

  const elsewhere = others.filter(
    (d) =>
      sameKey(d.candidateKeyHash, current.candidateKeyHash) &&
      differentKey(d.claimedIssuerKey, current.claimedIssuerKey),
  );
  if (elsewhere.length > 0) out.push(finding('same_candidate_other_company', elsewhere, true));
  return out;
}
