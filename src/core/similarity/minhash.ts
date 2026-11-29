import { shingles } from './shingles.js';

/** Number of hash permutations in a signature. */
export const PERMUTATIONS = 128;

const EMPTY = 0xffffffff;

/** SplitMix32: a tiny deterministic generator used only to derive the fixed seeds. */
function splitMix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

const SEEDS: readonly number[] = (() => {
  const next = splitMix32(0x0ff3a7);
  return Array.from({ length: PERMUTATIONS }, next);
})();

/** Murmur3 finalizer: a fast bijective mix of 32 bits. */
function fmix32(x: number): number {
  let h = x >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** MinHash signature of a set of shingle hashes: the minimum of each seeded permutation. */
export function minhash(set: Uint32Array): number[] {
  const signature = new Array<number>(PERMUTATIONS).fill(EMPTY);
  for (const x of set) {
    for (let i = 0; i < PERMUTATIONS; i++) {
      const h = fmix32(x ^ (SEEDS[i] ?? 0));
      if (h < (signature[i] ?? EMPTY)) signature[i] = h;
    }
  }
  return signature;
}

/** MinHash signature of normalized text, using word 5-shingles. */
export function minhashOfText(text: string): number[] {
  return minhash(shingles(text));
}

const isEmptySignature = (s: readonly number[]): boolean => s.every((v) => v === EMPTY);

/**
 * Estimated Jaccard similarity of the two sets behind the signatures, from 0 to 1.
 * Signatures of different lengths, and signatures of empty sets, have similarity 0.
 */
export function jaccardEstimate(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  if (isEmptySignature(a) || isEmptySignature(b)) return 0;
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
  return same / a.length;
}
