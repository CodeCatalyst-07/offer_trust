import { jaccardEstimate } from './minhash.js';

export const DEFAULT_NEAR_DUPLICATE_THRESHOLD = 0.85;

export interface SignatureCandidate {
  readonly id: string;
  readonly minhash: readonly number[];
}

export interface NearDuplicate {
  readonly id: string;
  readonly similarity: number;
}

/**
 * Candidates whose estimated similarity to `signature` is at least `threshold`, most similar
 * first. Ties are broken by id so the order is the same on every run.
 */
export function findNearDuplicates(
  signature: readonly number[],
  candidates: readonly SignatureCandidate[],
  threshold: number = DEFAULT_NEAR_DUPLICATE_THRESHOLD,
): NearDuplicate[] {
  const found: NearDuplicate[] = [];
  for (const candidate of candidates) {
    const similarity = jaccardEstimate(signature, candidate.minhash);
    if (similarity >= threshold && similarity > 0) found.push({ id: candidate.id, similarity });
  }
  return found.sort((x, y) =>
    y.similarity !== x.similarity
      ? y.similarity - x.similarity
      : x.id < y.id
        ? -1
        : x.id > y.id
          ? 1
          : 0,
  );
}
