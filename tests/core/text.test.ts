import { describe, expect, it } from 'vitest';
import {
  canonicalTextHash,
  findQuote,
  findQuoteNormalized,
  normalizeText,
  skeletonHash,
  skeletonize,
  truncate,
} from '../../src/core/text/index.js';
import { expectFastOnAdversarial } from './helpers/adversarial.js';

describe('truncate', () => {
  it('leaves short text alone', () => {
    expect(truncate('abc', 10)).toEqual({ text: 'abc', truncated: false });
  });

  it('cuts long text and reports it', () => {
    expect(truncate('abcdef', 3)).toEqual({ text: 'abc', truncated: true });
  });

  it('never leaves half of a surrogate pair', () => {
    const result = truncate('ab😀cd', 3);
    expect(result.text).toBe('ab');
    expect(result.truncated).toBe(true);
  });

  it('defaults to the 50,000 character limit', () => {
    expect(truncate('x'.repeat(50_000)).truncated).toBe(false);
    const cut = truncate('x'.repeat(50_001));
    expect(cut.text).toHaveLength(50_000);
    expect(cut.truncated).toBe(true);
  });
});

describe('normalizeText', () => {
  it('applies NFKC, lowercases and collapses whitespace', () => {
    const result = normalizeText('  ＨＥＬＬＯ \n\t World\u00a0 ');
    expect(result.text).toBe('hello world');
    expect(result.hadZeroWidth).toBe(false);
    expect(result.hadBidi).toBe(false);
    expect(result.truncated).toBe(false);
  });

  it('removes zero-width characters and says they were there', () => {
    const result = normalizeText('pay\u200b the fee');
    expect(result.text).toBe('pay the fee');
    expect(result.hadZeroWidth).toBe(true);
    expect(result.hadBidi).toBe(false);
    expect(result.controlSites).toEqual([3]);
  });

  it('removes bidi controls and says they were there', () => {
    const result = normalizeText('abc\u202edef');
    expect(result.text).toBe('abcdef');
    expect(result.hadBidi).toBe(true);
    expect(result.hadZeroWidth).toBe(false);
  });

  it('reports a site after a pending space', () => {
    expect(normalizeText('a \u200bb').controlSites).toEqual([2]);
  });

  it('caps the number of reported sites', () => {
    expect(normalizeText('a\u200b'.repeat(100)).controlSites).toHaveLength(20);
  });

  it('truncates raw input over the limit', () => {
    const result = normalizeText('a'.repeat(60_000));
    expect(result.text).toHaveLength(50_000);
    expect(result.truncated).toBe(true);
  });

  it('truncates again when NFKC expands the text past the limit', () => {
    const result = normalizeText('\ufdfa'.repeat(10_000));
    expect(result.text.length).toBeLessThanOrEqual(50_000);
    expect(result.truncated).toBe(true);
    expect(normalizeText(result.text).text).toBe(result.text);
  });

  it('keeps Devanagari text', () => {
    expect(normalizeText('शुल्क   जमा').text).toBe('शुल्क जमा');
  });

  it('settles characters whose lowercase form is not NFKC-stable', () => {
    const once = normalizeText('İ').text;
    expect(normalizeText(once).text).toBe(once);
  });

  it('is fast on adversarial input', () => {
    expectFastOnAdversarial((s) => normalizeText(s));
  });
});

describe('canonicalTextHash', () => {
  it('ignores spacing, case and hidden characters', () => {
    const a = canonicalTextHash('Dear Asha,\nYou have been selected.');
    const b = canonicalTextHash('dear   asha,\u200b you have  been selected.  ');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when the words change', () => {
    expect(canonicalTextHash('pay 100')).not.toBe(canonicalTextHash('pay 200'));
  });
});

describe('skeletonize', () => {
  const fields = { candidateName: 'Asha Rao', companyName: 'Acme Technologies Pvt Ltd' };
  const letter =
    'Dear Asha Rao, Acme Technologies Pvt Ltd offers you a role. Your salary is ₹12,00,000/- per year. ' +
    'Joining date: 2026-04-01. Reply to hr@acme.test or call +91 90000 00000. ' +
    'Reference hr/2026/0042. See https://acme.test/offer. Signed on Monday, 2 March 2026.';

  it('replaces variable parts with typed placeholders', () => {
    const skeleton = skeletonize(letter, fields);
    expect(skeleton).toContain('<NAME>');
    expect(skeleton).toContain('<ORG>');
    expect(skeleton).toContain('<AMOUNT>');
    expect(skeleton).toContain('<DATE>');
    expect(skeleton).toContain('<EMAIL>');
    expect(skeleton).toContain('<PHONE>');
    expect(skeleton).toContain('<ID>');
    expect(skeleton).toContain('<URL>');
    expect(skeleton).not.toContain('asha');
    expect(skeleton).not.toContain('12,00,000');
    expect(skeleton).not.toContain('2026');
  });

  it('gives the same skeleton for two candidates on one template', () => {
    const other = letter
      .replace('Asha Rao', 'Ravi Kumar')
      .replace('12,00,000', '9,50,000')
      .replace('2026-04-01', '2026-05-15');
    expect(skeletonHash(other, { ...fields, candidateName: 'Ravi Kumar' })).toBe(
      skeletonHash(letter, fields),
    );
  });

  it('gives the same skeleton for different company names (scam-kit shape)', () => {
    const a = skeletonHash('Dear Asha Rao, Acme Corp invites you. Pay the fee.', {
      candidateName: 'Asha Rao',
      companyName: 'Acme Corp',
    });
    const b = skeletonHash('Dear Asha Rao, Globex Corp invites you. Pay the fee.', {
      candidateName: 'Asha Rao',
      companyName: 'Globex Corp',
    });
    expect(a).toBe(b);
  });

  it('differs when the wording differs', () => {
    expect(skeletonHash('you must pay a fee')).not.toBe(skeletonHash('you must not pay a fee'));
  });

  it('handles month-first dates and ignores ordinary words like "may"', () => {
    expect(skeletonize('start march 3, 2026 ok')).toBe('start <DATE> ok');
    expect(skeletonize('you may join')).toBe('you may join');
  });

  it('merges currency words with amounts', () => {
    expect(skeletonize('inr 1,20,000 and 90,000 usd')).toBe('<AMOUNT> and <AMOUNT>');
  });

  it('treats small numbers as ordinary text', () => {
    expect(skeletonize('within 30 days')).toBe('within 30 days');
  });

  it('is unaffected by whitespace changes', () => {
    expect(skeletonHash(letter.replaceAll(' ', '  \n '), fields)).toBe(
      skeletonHash(letter, fields),
    );
  });

  it('is fast on adversarial input', () => {
    expectFastOnAdversarial((s) => skeletonize(s, fields));
  });
});

describe('findQuote', () => {
  const text = 'Please pay the registration fee of ₹5,000 to confirm your seat.';

  it('finds a quote ignoring case and spacing', () => {
    const match = findQuote(text, 'PAY  the registration   fee');
    expect(match).not.toBeNull();
    expect(normalizeText(text).text.slice(match?.start, match?.end)).toBe(
      'pay the registration fee',
    );
  });

  it('finds quotes across hidden characters', () => {
    expect(findQuote('pay\u200b the fee', 'pay the fee')).not.toBeNull();
  });

  it('returns null when the words are not there', () => {
    expect(findQuote(text, 'send your passport copy')).toBeNull();
  });

  it('rejects very short and very long quotes', () => {
    expect(findQuote(text, 'pay')).toBeNull();
    expect(findQuoteNormalized('a'.repeat(1000), 'a'.repeat(501))).toBeNull();
  });

  it('is fast on adversarial input', () => {
    const quote = `${'a'.repeat(499)}b`;
    expectFastOnAdversarial((s) => findQuote(s, quote));
  });
});
