import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { canonicalTextHash, normalizeText, skeletonHash } from '../../src/core/text/index.js';

const anyText = fc.string({ unit: 'binary', maxLength: 300 });
const wordy = fc.array(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 40 });

describe('text properties', () => {
  it('normalization is idempotent', () => {
    fc.assert(
      fc.property(anyText, (s) => {
        const once = normalizeText(s).text;
        expect(normalizeText(once).text).toBe(once);
      }),
      { numRuns: 500 },
    );
  });

  it('normalized text has no hidden characters, edge spaces or double spaces', () => {
    fc.assert(
      fc.property(anyText, (s) => {
        const { text } = normalizeText(s);
        expect(text).not.toMatch(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/u);
        expect(text).not.toMatch(/ {2}/);
        expect(text).toBe(text.trim());
      }),
      { numRuns: 300 },
    );
  });

  it('whitespace changes never change the hashes', () => {
    fc.assert(
      fc.property(wordy, fc.constantFrom(' ', '  ', '\n', '\t ', '\u00a0'), (words, sep) => {
        const a = words.join(' ');
        const b = ` ${words.join(sep)}\n`;
        expect(canonicalTextHash(b)).toBe(canonicalTextHash(a));
        expect(skeletonHash(b)).toBe(skeletonHash(a));
      }),
      { numRuns: 200 },
    );
  });

  it('is never longer than the limit', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', minLength: 0, maxLength: 200 }), (s) => {
        expect(normalizeText(s.repeat(300)).text.length).toBeLessThanOrEqual(50_000);
      }),
      { numRuns: 20 },
    );
  });
});
