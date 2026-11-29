import { describe, expect, it } from 'vitest';
import {
  atLeast,
  disagreements,
  formatRules,
  formatHeadline,
  formatSummary,
  headline,
  meetsTargets,
  perRule,
  ratio95,
  reportSets,
  summarize,
  toRow,
  wilson,
  type Row,
} from '../../scripts/dev/calibration-metrics.js';
import type { Fixture } from '../../scripts/lib/fixture-label.js';
import type { AnalysisResult } from '../../src/shared/index.js';

const row = (over: Partial<Row>): Row => ({
  id: 'r',
  klass: 'fake',
  heldOut: false,
  group: 'tuning',
  intended: [],
  fired: [],
  band: 'low',
  score: 0,
  hardStop: false,
  ...over,
});

const ruleOf = (s: string): string => s.split(':')[0] ?? s;

describe('atLeast', () => {
  it('orders the bands', () => {
    expect(atLeast('high', 'medium')).toBe(true);
    expect(atLeast('medium', 'medium')).toBe(true);
    expect(atLeast('low', 'medium')).toBe(false);
    expect(atLeast('critical', 'high')).toBe(true);
  });
});

describe('toRow', () => {
  it('collects the signals that fired, once each', () => {
    const fixture = {
      text: 't',
      label: { id: '001-x', klass: 'genuine', heldOut: true, intendedSignals: ['a'] },
    } as unknown as Fixture;
    const result = {
      flags: [{ id: 'a' }, { id: 'a' }, { id: 'b' }],
      band: 'medium',
      score: 0.3,
      hardStops: [{ id: 'issuer_mismatch', flagIds: ['a'] }],
    } as unknown as AnalysisResult;
    expect(toRow(fixture, result)).toEqual({
      id: '001-x',
      klass: 'genuine',
      heldOut: true,
      group: 'held-out',
      intended: ['a'],
      fired: ['a', 'b'],
      band: 'medium',
      score: 0.3,
      hardStop: true,
    });
  });
});

describe('perRule', () => {
  it('counts true positives, false positives and misses per rule', () => {
    const rows = [
      row({ intended: ['pay:x'], fired: ['pay:x'] }), // true positive
      row({ intended: [], fired: ['pay:y'] }), // false positive
      row({ intended: ['pay:x', 'link:a'], fired: ['link:b'] }), // pay missed, link found
      row({ intended: ['link:a'], fired: [] }), // link missed
    ];
    const metrics = perRule(rows, ruleOf);
    expect(metrics.find((m) => m.rule === 'pay')).toEqual({
      rule: 'pay',
      tp: 1,
      fp: 1,
      fn: 1,
      precision: 0.5,
      recall: 0.5,
    });
    expect(metrics.find((m) => m.rule === 'link')).toEqual({
      rule: 'link',
      tp: 1,
      fp: 0,
      fn: 1,
      precision: 1,
      recall: 0.5,
    });
  });

  it('gives null when a rule never fired or was never intended', () => {
    const [onlyMissed] = perRule([row({ intended: ['a:1'], fired: [] })], ruleOf);
    expect(onlyMissed).toMatchObject({ precision: null, recall: 0 });
    const [onlyExtra] = perRule([row({ intended: [], fired: ['a:1'] })], ruleOf);
    expect(onlyExtra).toMatchObject({ precision: 0, recall: null });
  });

  it('sorts rules by name', () => {
    const names = perRule([row({ intended: ['b:1', 'a:1'], fired: ['b:1', 'a:1'] })], ruleOf).map(
      (m) => m.rule,
    );
    expect(names).toEqual(['a', 'b']);
  });
});

describe('summarize', () => {
  const rows = [
    row({ klass: 'genuine', band: 'low' }),
    row({ klass: 'genuine', band: 'medium' }),
    row({ klass: 'genuine', band: 'low' }),
    row({ klass: 'genuine', band: 'low' }),
    row({ klass: 'fake', band: 'high' }),
    row({ klass: 'fake', band: 'critical' }),
    row({ klass: 'fake', band: 'medium' }),
    row({ klass: 'duplicate', band: 'low' }),
  ];

  it('counts genuine letters at medium or above and fakes at high or above', () => {
    expect(summarize(rows)).toEqual({
      genuine: 4,
      genuineAtMedium: 1,
      falsePositiveRate: 0.25,
      fakes: 3,
      fakesAtHigh: 2,
      recallAtHigh: 2 / 3,
    });
  });

  it('reports no rate when there are no letters of a kind', () => {
    expect(summarize([])).toMatchObject({ falsePositiveRate: null, recallAtHigh: null });
  });
});

describe('meetsTargets', () => {
  const base = { genuine: 20, genuineAtMedium: 1, fakes: 20, fakesAtHigh: 16 };
  it('accepts exactly 5% and exactly 80%', () => {
    expect(meetsTargets({ ...base, falsePositiveRate: 0.05, recallAtHigh: 0.8 })).toEqual({
      falsePositives: true,
      recall: true,
    });
  });
  it('rejects values past the targets, and missing rates', () => {
    expect(meetsTargets({ ...base, falsePositiveRate: 0.0501, recallAtHigh: 0.7999 })).toEqual({
      falsePositives: false,
      recall: false,
    });
    expect(meetsTargets({ ...base, falsePositiveRate: null, recallAtHigh: null })).toEqual({
      falsePositives: false,
      recall: false,
    });
  });
});

describe('disagreements', () => {
  it('lists missed signals, extra signals, risky genuine letters and weak fakes', () => {
    const lines = disagreements([
      row({ id: 'ok', klass: 'fake', intended: ['a'], fired: ['a'], band: 'high' }),
      row({ id: 'extra', klass: 'genuine', intended: [], fired: ['x'], band: 'low' }),
      row({ id: 'missed', klass: 'fake', intended: ['a'], fired: [], band: 'high' }),
      row({ id: 'risky', klass: 'genuine', band: 'medium', score: 0.3 }),
      row({ id: 'weak', klass: 'fake', intended: ['a'], fired: ['a'], band: 'low', score: 0.1 }),
    ]);
    expect(lines).toEqual([
      'extra: low (0); extra: x',
      'missed: high (0); missed: a',
      'risky: medium (0.3)',
      'weak: low (0.1)',
    ]);
  });

  it('is empty when everything agrees', () => {
    expect(
      disagreements([row({ klass: 'fake', intended: ['a'], fired: ['a'], band: 'critical' })]),
    ).toEqual([]);
  });
});

describe('formatting', () => {
  it('prints a table with percentages and n/a', () => {
    const text = formatRules([
      { rule: 'pay', tp: 3, fp: 1, fn: 0, precision: 0.75, recall: 1 },
      { rule: 'link', tp: 0, fp: 0, fn: 0, precision: null, recall: null },
    ]);
    expect(text).toContain('75.0%');
    expect(text).toContain('100.0%');
    expect(text).toContain('n/a');
    expect(text.split('\n')).toHaveLength(3);
  });

  it('prints the headline numbers with counts and whether the targets are met', () => {
    const text = formatSummary({
      genuine: 20,
      genuineAtMedium: 1,
      falsePositiveRate: 0.05,
      fakes: 20,
      fakesAtHigh: 13,
      recallAtHigh: 0.65,
    });
    expect(text).toContain('1/20 = 5.0% (target <= 5%: met)');
    expect(text).toContain('13/20 = 65.0% (target >= 80%: NOT met)');
  });
});

describe('wilson', () => {
  it('gives the 95% Wilson score interval', () => {
    const near = (actual: number | undefined, want: number): void => {
      expect(actual ?? Number.NaN).toBeCloseTo(want, 3);
    };
    near(wilson(0, 15)?.low, 0);
    near(wilson(0, 15)?.high, 0.2039);
    near(wilson(1, 30)?.low, 0.0059);
    near(wilson(1, 30)?.high, 0.1667);
    near(wilson(18, 24)?.low, 0.551);
    near(wilson(18, 24)?.high, 0.88);
  });
  it('stays inside 0 and 1, and has no interval for no letters', () => {
    expect(wilson(5, 5)?.high).toBeLessThanOrEqual(1);
    expect(wilson(0, 5)?.low).toBeGreaterThanOrEqual(0);
    expect(wilson(0, 0)).toBeNull();
    expect(ratio95(0, 0)).toEqual({ k: 0, n: 0, rate: null, low: null, high: null });
    expect(ratio95(1, 4)).toMatchObject({ k: 1, n: 4, rate: 0.25 });
  });
});
describe('headline', () => {
  const rows = [
    row({ klass: 'genuine', band: 'low' }),
    row({ klass: 'genuine', band: 'medium' }),
    row({ klass: 'fake', band: 'high' }),
    row({ klass: 'fake', band: 'medium' }),
    row({ klass: 'fake', band: 'low' }),
    row({ klass: 'duplicate', band: 'critical' }),
  ];
  it('counts genuine at medium and fakes at medium and at high, separately', () => {
    const h = headline(rows);
    expect([h.genuineAtMedium.k, h.genuineAtMedium.n]).toEqual([1, 2]);
    expect([h.fakesAtMedium.k, h.fakesAtMedium.n]).toEqual([2, 3]);
    expect([h.fakesAtHigh.k, h.fakesAtHigh.n]).toEqual([1, 3]);
  });
  it('states each target and whether it was met, with the interval', () => {
    const text = formatHeadline('A set', rows);
    expect(text).toContain('A set (6 letters)');
    expect(text).toContain('target <= 5%: NOT met');
    expect(text).toContain('target >= 90%: NOT met');
    expect(text).toContain('target >= 80%: NOT met');
    expect(text).toContain('95% Wilson');
    const good = formatHeadline('Good', [
      ...Array.from({ length: 40 }, () => row({ klass: 'genuine', band: 'low' })),
      ...Array.from({ length: 10 }, () => row({ klass: 'fake', band: 'critical' })),
    ]);
    expect(good.match(/: met/gu)).toHaveLength(3);
    expect(formatHeadline('Empty', [])).toContain('no letters');
  });
  it('groups rows into the sets of the report', () => {
    const mixed = [
      row({ id: 'a', group: 'tuning' }),
      row({ id: 'b', group: 'tuning-2' }),
      row({ id: 'c', group: 'held-out' }),
      row({ id: 'd', group: 'held-out-2' }),
    ];
    const sets = Object.fromEntries(
      reportSets(mixed).map((s) => [s.name.trim(), s.rows.map((r) => r.id)]),
    );
    expect(sets['Tuning (letters 1 to 50 and tuning-2)']).toEqual(['a', 'b']);
    expect(sets['of which the first tuning letters']).toEqual(['a']);
    expect(sets['of which tuning-2']).toEqual(['b']);
    expect(sets['Held-out (the first ten)']).toEqual(['c']);
    expect(sets['Held-out-2']).toEqual(['d']);
    expect(sets.Overall).toEqual(['a', 'b', 'c', 'd']);
  });
});
