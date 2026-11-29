import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  findNearDuplicates,
  fnv1a,
  jaccardEstimate,
  minhash,
  minhashOfText,
  PERMUTATIONS,
  shingles,
} from '../../src/core/similarity/index.js';
import { normalizeText } from '../../src/core/text/index.js';
import { bestOfMs, expectFastOnAdversarial } from './helpers/adversarial.js';

/** Deterministic pseudo-text, so tests need no randomness. */
function words(n: number, offset = 0): string[] {
  return Array.from({ length: n }, (_, i) => `w${String((i * 7919 + offset) % 5003)}x`);
}

describe('shingles', () => {
  it('is empty for text with no words', () => {
    expect(shingles('').length).toBe(0);
    expect(shingles('!!! ... ---').length).toBe(0);
  });

  it('uses one shingle for fewer than five words', () => {
    expect(shingles('one two three').length).toBe(1);
  });

  it('makes n - 4 shingles for n distinct words', () => {
    expect(shingles(words(20).join(' ')).length).toBe(16);
  });

  it('ignores punctuation and case-insensitive input is the caller’s job', () => {
    expect(Array.from(shingles('a b c d e, f.'))).toEqual(Array.from(shingles('a b c d e f')));
  });

  it('handles Devanagari words', () => {
    expect(shingles('शुल्क जमा करें तभी नौकरी मिलेगी').length).toBe(2);
  });

  it('has a stable hash', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
  });
});

describe('minhash', () => {
  const base = words(400).join(' ');

  it('has 128 entries', () => {
    expect(minhashOfText(base)).toHaveLength(PERMUTATIONS);
  });

  it('is deterministic', () => {
    expect(minhashOfText(base)).toEqual(minhashOfText(base));
  });

  it('gives similarity 1 for identical text and near 0 for unrelated text', () => {
    expect(jaccardEstimate(minhashOfText(base), minhashOfText(base))).toBe(1);
    const other = words(400, 100_000).join(' ').replaceAll('w', 'q');
    expect(jaccardEstimate(minhashOfText(base), minhashOfText(other))).toBeLessThan(0.1);
  });

  it('estimates a known overlap within tolerance', () => {
    // 300 shared shingles plus 100 distinct on each side: Jaccard = 300 / 500 = 0.6.
    const a = new Uint32Array(Array.from({ length: 400 }, (_, i) => fnv1a(`s${i}`)));
    const b = new Uint32Array(
      Array.from({ length: 400 }, (_, i) => fnv1a(i < 300 ? `s${i}` : `t${i}`)),
    );
    const estimate = jaccardEstimate(minhash(a), minhash(b));
    expect(Math.abs(estimate - 0.6)).toBeLessThan(0.12);
  });

  it('finds a near copy with one edited sentence', () => {
    const edited = base.replace(words(400)[200] ?? '', 'changed salary figure here now');
    expect(jaccardEstimate(minhashOfText(base), minhashOfText(edited))).toBeGreaterThan(0.85);
  });

  it('has similarity 0 for empty sets, mismatched lengths and empty signatures', () => {
    const empty = minhash(new Uint32Array(0));
    expect(jaccardEstimate(empty, empty)).toBe(0);
    expect(jaccardEstimate(empty, minhashOfText(base))).toBe(0);
    expect(jaccardEstimate([1, 2], [1, 2, 3])).toBe(0);
    expect(jaccardEstimate([], [])).toBe(0);
  });

  it('is symmetric and in range (property)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat(), { maxLength: 60 }),
        fc.array(fc.nat(), { maxLength: 60 }),
        (xs, ys) => {
          const a = minhash(Uint32Array.from(xs));
          const b = minhash(Uint32Array.from(ys));
          const ab = jaccardEstimate(a, b);
          expect(ab).toBe(jaccardEstimate(b, a));
          expect(ab).toBeGreaterThanOrEqual(0);
          expect(ab).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('gives 1 for any non-empty set compared with itself (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 40 }), (xs) => {
        const s = minhash(Uint32Array.from(xs));
        expect(jaccardEstimate(s, s)).toBe(1);
      }),
      { numRuns: 100 },
    );
  });
});

describe('findNearDuplicates', () => {
  const sig = (text: string): number[] => minhashOfText(normalizeText(text).text);
  const base = words(300).join(' ');
  const candidates = [
    { id: 'b-copy', minhash: sig(base) },
    { id: 'a-copy', minhash: sig(base) },
    { id: 'unrelated', minhash: sig(words(300, 50_000).join(' ').replaceAll('w', 'q')) },
    { id: 'bad-length', minhash: [1, 2, 3] },
  ];

  it('returns candidates at or above the threshold, ties broken by id', () => {
    expect(findNearDuplicates(sig(base), candidates)).toEqual([
      { id: 'a-copy', similarity: 1 },
      { id: 'b-copy', similarity: 1 },
    ]);
  });

  it('orders by similarity first', () => {
    const slightlyEdited = sig(
      base.replace(words(300)[10] ?? '', 'a different phrase appears here'),
    );
    const result = findNearDuplicates(sig(base), [
      { id: 'a', minhash: slightlyEdited },
      { id: 'z', minhash: sig(base) },
    ]);
    expect(result.map((r) => r.id)).toEqual(['z', 'a']);
  });

  it('honours a custom threshold', () => {
    expect(findNearDuplicates(sig(base), candidates, 1.01)).toEqual([]);
  });

  it('never reports similarity 0, even with threshold 0', () => {
    expect(
      findNearDuplicates(
        sig(base),
        [{ id: 'unrelated', minhash: candidates[2]?.minhash ?? [] }],
        0,
      ),
    ).toEqual([]);
  });

  it('is deterministic', () => {
    expect(findNearDuplicates(sig(base), candidates)).toEqual(
      findNearDuplicates(sig(base), candidates),
    );
  });
});

describe('similarity performance', () => {
  it('is fast on adversarial input', () => {
    expectFastOnAdversarial((s) => minhashOfText(normalizeText(s).text), 100);
  });

  it('signs a 20,000 character letter quickly', () => {
    const text = words(3500).join(' ').slice(0, 20_000);
    expect(bestOfMs(() => minhashOfText(text))).toBeLessThan(30);
  });
});
