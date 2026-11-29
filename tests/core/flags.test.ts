import { describe, expect, it } from 'vitest';
import { evidenceHolds, evidenceSource, leadingQuote, makeFlag } from '../../src/core/flags.js';
import { RULESET } from '../../src/core/ruleset/index.js';
import { flagSchema } from '../../src/shared/index.js';

const source = evidenceSource('please pay the registration fee today. write to hr@acme.test', {
  senderEmail: 'HR@Acme.test',
  urls: ['https://a.test', 'https://b.test'],
  baseSalary: 5,
});

describe('evidenceHolds', () => {
  it('checks text quotes against the letter, ignoring case and spacing', () => {
    expect(evidenceHolds(source, { field: 'text', quote: 'Pay  the REGISTRATION fee' })).toBe(true);
    expect(evidenceHolds(source, { field: 'text', quote: 'send your passport' })).toBe(false);
  });

  it('checks field quotes against that field only', () => {
    expect(evidenceHolds(source, { field: 'senderEmail', quote: 'hr@acme.test' })).toBe(true);
    expect(evidenceHolds(source, { field: 'urls', quote: 'https://b.test' })).toBe(true);
    expect(evidenceHolds(source, { field: 'senderEmail', quote: 'pay the registration fee' })).toBe(
      false,
    );
    expect(evidenceHolds(source, { field: 'nothing', quote: 'hr@acme.test' })).toBe(false);
    expect(evidenceHolds(source, { field: 'baseSalary', quote: '5555' })).toBe(false);
  });
});

describe('makeFlag', () => {
  it('builds a valid flag from the ruleset and the catalog', () => {
    const flag = makeFlag(source, 'payment_demand', [
      { field: 'text', quote: 'pay the registration fee' },
    ]);
    expect(flag).not.toBeNull();
    expect(flagSchema.safeParse(flag).success).toBe(true);
    expect(flag?.weight).toBe(RULESET.signals.find((s) => s.id === 'payment_demand')?.weight);
    expect(flag?.source).toBe('rule');
    expect(flag?.ruleset).toBe(RULESET.version);
    expect(flag?.plain.saw).toBe('The letter asks you to pay money.');
  });

  it('drops evidence that is not in the letter, and makes no flag when none is left', () => {
    const mixed = makeFlag(source, 'payment_demand', [
      { field: 'text', quote: 'invented words here' },
      { field: 'text', quote: 'registration fee' },
    ]);
    expect(mixed?.evidence).toEqual([
      { field: 'text', quote: 'registration fee', start: 15, end: 31 },
    ]);
    expect(
      makeFlag(source, 'payment_demand', [{ field: 'text', quote: 'invented words here' }]),
    ).toBeNull();
  });

  it('keeps at most the configured number of quotes', () => {
    const quotes = ['pay the', 'registration', 'fee today', 'write to hr', 'acme.test'].map(
      (quote) => ({ field: 'text', quote }),
    );
    expect(makeFlag(source, 'payment_demand', quotes)?.evidence).toHaveLength(
      RULESET.thresholds.maxEvidence,
    );
  });

  it('fills in placeholders and records the languages that matched', () => {
    const flag = makeFlag(
      source,
      'lookalike_domain',
      [{ field: 'senderEmail', quote: 'hr@acme.test' }],
      {
        vars: { domain: 'acme.test' },
        languages: ['hi', 'en', 'en'],
      },
    );
    expect(flag?.plain.saw).toContain('acme.test');
    expect(flag?.languages).toEqual(['en', 'hi']);
  });

  it('refuses an unknown signal', () => {
    expect(() => makeFlag(source, 'nope', [])).toThrow(/Unknown signal/);
  });
});

describe('leadingQuote', () => {
  it('cuts at a word boundary', () => {
    expect(leadingQuote('short')).toBe('short');
    expect(leadingQuote('aaaa bbbb cccc', 10)).toBe('aaaa bbbb');
    expect(leadingQuote('a'.repeat(100), 10)).toBe('a'.repeat(10));
  });
});
