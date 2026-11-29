import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { evidenceSource } from '../../src/core/flags.js';
import { RULESET } from '../../src/core/ruleset/index.js';
import {
  bandFor,
  deriveHardStops,
  scoreFlags,
  sortFlags,
  validateLlmFlags,
} from '../../src/core/scoring/index.js';
import type { Flag } from '../../src/shared/index.js';

const config = RULESET.scoring;
const plain = { saw: 'We saw something.', matters: 'It matters.', todo: 'Check it.' };

const flag = (
  id: string,
  weight: number,
  source: 'rule' | 'llm' = 'rule',
  quote = 'some words here',
): Flag => ({
  id,
  source,
  ruleset: '2026.11.1',
  weight,
  severity: 'medium',
  evidence: [{ field: 'text', quote }],
  plain,
});

describe('scoreFlags', () => {
  it('is zero without flags', () => {
    expect(scoreFlags([], config)).toEqual({ score: 0, ruleRisk: 0, llmRisk: 0 });
  });

  it('combines rule flags as 1 - product(1 - weight)', () => {
    expect(scoreFlags([flag('a', 0.5)], config).score).toBe(0.5);
    expect(scoreFlags([flag('a', 0.5), flag('b', 0.5)], config).score).toBe(0.75);
    // 1 - 0.4 * 0.7 * 0.85 = 0.762
    expect(scoreFlags([flag('a', 0.6), flag('b', 0.3), flag('c', 0.15)], config).score).toBe(0.762);
  });

  it('caps each model flag at 0.10 and all of them at 0.25', () => {
    const one = scoreFlags([flag('m', 0.9, 'llm')], config);
    expect(one).toEqual({ score: 0.1, ruleRisk: 0, llmRisk: 0.1 });
    const many = scoreFlags(
      Array.from({ length: 6 }, (_, i) => flag(`m${i}`, 0.1, 'llm')),
      config,
    );
    expect(many.llmRisk).toBe(0.25);
    expect(many.score).toBe(0.25);
  });

  it('combines rule and model risk without passing 1', () => {
    const s = scoreFlags([flag('a', 0.6), flag('m', 0.1, 'llm')], config);
    // 1 - 0.4 * 0.9 = 0.64
    expect(s.score).toBe(0.64);
    expect(scoreFlags([flag('a', 1), flag('m', 0.1, 'llm')], config).score).toBe(1);
  });

  it('never lowers the score when a flag is added, and stays within 0 to 1 (property)', () => {
    const weights = fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 12 });
    fc.assert(
      fc.property(
        weights,
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.boolean(),
        (ws, extra, llm) => {
          const base = ws.map((w, i) => flag(`f${i}`, w, i % 3 === 0 ? 'llm' : 'rule'));
          const before = scoreFlags(base, config).score;
          const after = scoreFlags(
            [...base, flag('extra', extra, llm ? 'llm' : 'rule')],
            config,
          ).score;
          expect(after).toBeGreaterThanOrEqual(before);
          expect(after).toBeLessThanOrEqual(1);
          expect(before).toBeGreaterThanOrEqual(0);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('does not depend on the order of the flags (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 10 }), (ws) => {
        const flags = ws.map((w, i) => flag(`f${i}`, w));
        expect(scoreFlags([...flags].reverse(), config).score).toBeCloseTo(
          scoreFlags(flags, config).score,
          3,
        );
      }),
      { numRuns: 100 },
    );
  });
});

describe('bandFor', () => {
  it.each([
    [0, 'low'],
    [0.249, 'low'],
    [0.25, 'medium'],
    [0.549, 'medium'],
    [0.55, 'high'],
    [0.799, 'high'],
    [0.8, 'critical'],
    [1, 'critical'],
  ])('puts %s in %s', (score, band) => {
    expect(bandFor(score, [], config)).toBe(band);
  });

  it('makes any hard stop critical, whatever the score', () => {
    expect(bandFor(0, [{ id: 'issuer_mismatch', flagIds: ['x'] }], config)).toBe('critical');
  });
});

describe('deriveHardStops', () => {
  it('makes an issuer mismatch or impersonation a hard stop', () => {
    expect(deriveHardStops([flag('issuer_mismatch', 0.95)])).toEqual([
      { id: 'issuer_mismatch', flagIds: ['issuer_mismatch'] },
    ]);
    expect(deriveHardStops([flag('issuer_impersonation', 0.95)])[0]?.id).toBe('issuer_mismatch');
  });

  it('needs a blacklist hit and a payment demand together', () => {
    expect(deriveHardStops([flag('registry_blacklisted', 0.6)])).toEqual([]);
    expect(deriveHardStops([flag('payment_demand', 0.6)])).toEqual([]);
    expect(
      deriveHardStops([flag('registry_blacklisted', 0.6), flag('payment_demand', 0.6)]),
    ).toEqual([
      { id: 'blacklist_with_payment', flagIds: ['registry_blacklisted', 'payment_demand'] },
    ]);
  });

  it('can report both hard stops', () => {
    const stops = deriveHardStops([
      flag('issuer_mismatch', 0.95),
      flag('registry_blacklisted', 0.6),
      flag('payment_demand', 0.6),
    ]);
    expect(stops.map((s) => s.id)).toEqual(['issuer_mismatch', 'blacklist_with_payment']);
  });

  it('never lets a model flag cause a hard stop', () => {
    expect(deriveHardStops([flag('issuer_mismatch', 0.1, 'llm')])).toEqual([]);
    expect(
      deriveHardStops([
        flag('registry_blacklisted', 0.1, 'llm'),
        flag('payment_demand', 0.1, 'llm'),
      ]),
    ).toEqual([]);
    expect(
      deriveHardStops([flag('registry_blacklisted', 0.1, 'llm'), flag('payment_demand', 0.6)]),
    ).toEqual([]);
  });
});

describe('sortFlags', () => {
  it('puts the heaviest first and breaks ties by id', () => {
    const sorted = sortFlags([flag('b', 0.2), flag('a', 0.2), flag('c', 0.9)]);
    expect(sorted.map((f) => f.id)).toEqual(['c', 'a', 'b']);
  });

  it('does not change its input', () => {
    const input = [flag('b', 0.1), flag('a', 0.5)];
    sortFlags(input);
    expect(input.map((f) => f.id)).toEqual(['b', 'a']);
  });
});

describe('validateLlmFlags', () => {
  const source = evidenceSource('please send the registration fee by friday to hr@acme.test', {
    senderEmail: 'hr@acme.test',
  });

  it('keeps a flag whose quote is in the letter, marks it as a model flag and caps its weight', () => {
    const proposed = flag('llm_fee', 0.9, 'rule', 'send the registration fee');
    const { kept, dropped } = validateLlmFlags([proposed], source, config);
    expect(dropped).toBe(0);
    expect(kept).toHaveLength(1);
    expect(kept[0]?.source).toBe('llm');
    expect(kept[0]?.weight).toBe(0.1);
  });

  it('drops a flag whose quote is not found verbatim', () => {
    const { kept, dropped } = validateLlmFlags(
      [flag('x', 0.1, 'llm', 'transfer ten thousand rupees')],
      source,
      config,
    );
    expect(kept).toEqual([]);
    expect(dropped).toBe(1);
  });

  it('drops a flag if any one of its quotes is missing', () => {
    const two: Flag = {
      ...flag('x', 0.1, 'llm'),
      evidence: [
        { field: 'text', quote: 'registration fee' },
        { field: 'text', quote: 'not in the letter' },
      ],
    };
    expect(validateLlmFlags([two], source, config).dropped).toBe(1);
  });

  it('checks quotes against the field they name', () => {
    const fromField: Flag = {
      ...flag('x', 0.05, 'llm'),
      evidence: [{ field: 'senderEmail', quote: 'hr@acme.test' }],
    };
    expect(validateLlmFlags([fromField], source, config).kept).toHaveLength(1);
  });

  it('drops malformed proposals and counts them', () => {
    const { kept, dropped } = validateLlmFlags(
      [null, 'text', { id: 'x' }, flag('ok', 0.05, 'llm', 'registration fee')],
      source,
      config,
    );
    expect(kept.map((f) => f.id)).toEqual(['ok']);
    expect(dropped).toBe(3);
  });

  it('leaves low weights alone', () => {
    const { kept } = validateLlmFlags([flag('w', 0.04, 'llm', 'registration fee')], source, config);
    expect(kept[0]?.weight).toBe(0.04);
  });
});
