import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { evidenceText, foldMatch, normalizeText } from '../../src/core/text/index.js';

describe('foldMatch', () => {
  it('lowercases text and keeps its length', () => {
    expect(foldMatch('Pay The FEE')).toBe('pay the fee');
  });

  it('keeps a character whose lowercase is longer, so offsets do not shift', () => {
    expect('İ'.toLowerCase().length).toBe(2);
    const folded = foldMatch('İİİ Pay');
    expect(folded).toBe('İİİ pay');
    expect(folded.length).toBe('İİİ Pay'.length);
  });

  it('no code point lowercases to something shorter (so equal length means no growth either)', () => {
    const longer: number[] = [];
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const ch = String.fromCodePoint(cp);
      const lower = ch.toLowerCase();
      expect(lower.length, `U+${cp.toString(16)}`).toBeGreaterThanOrEqual(ch.length);
      if (lower.length > ch.length) longer.push(cp);
    }
    // Documents the set this build of Node has. Today only U+0130.
    expect(longer).toEqual([0x130]);
  });
});

describe('evidenceText', () => {
  it('keeps capitalization in display and folds it in match', () => {
    const e = evidenceText('  Pay the   Registration Fee\u200B today. ');
    expect(e.display).toBe('Pay the Registration Fee today.');
    expect(e.match).toBe('pay the registration fee today.');
    expect(e.hadZeroWidth).toBe(true);
  });

  it('match and display always have the same length', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 200 }), (s) => {
        const e = evidenceText(s);
        expect(e.match.length).toBe(e.display.length);
      }),
      { numRuns: 500 },
    );
  });

  it('match equals the legacy normalized text when no character changes length', () => {
    const plain = fc.string({
      unit: fc.constantFrom(
        'a',
        'b',
        'c',
        'X',
        'Y',
        'Z',
        ' ',
        ',',
        '.',
        ':',
        '/',
        '@',
        '-',
        '0',
        '7',
        '\u00a0',
        '\u200b',
        '\u2060',
        'P',
        'A',
        'Y',
        'f',
        'e',
      ),
      maxLength: 120,
    });
    fc.assert(
      fc.property(plain, (s) => {
        expect(evidenceText(s).match).toBe(normalizeText(s).text);
      }),
      { numRuns: 500 },
    );
  });

  it('leaves the hashed form alone', () => {
    expect(normalizeText('Pay THE Fee').text).toBe('pay the fee');
  });
});
