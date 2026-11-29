import type { AnalysisResult, RiskBand } from '../../src/shared/index.js';
import { groupOf, type Fixture, type Group, type Klass } from '../lib/fixture-label.js';

// Pure arithmetic over analysis results and fixture labels. No I/O, so it is unit-tested.

const ORDER: readonly RiskBand[] = ['low', 'medium', 'high', 'critical'];

/** True when `band` is at or above `floor`. */
export const atLeast = (band: RiskBand, floor: RiskBand): boolean =>
  ORDER.indexOf(band) >= ORDER.indexOf(floor);

export interface Row {
  readonly id: string;
  readonly klass: Klass;
  readonly heldOut: boolean;
  readonly group: Group;
  readonly intended: readonly string[];
  readonly fired: readonly string[];
  readonly band: RiskBand;
  readonly score: number;
  readonly hardStop: boolean;
}

/** One row of results for a fixture. */
export function toRow(fixture: Fixture, result: AnalysisResult): Row {
  return {
    id: fixture.label.id,
    klass: fixture.label.klass,
    heldOut: fixture.label.heldOut,
    group: groupOf(fixture.label),
    intended: fixture.label.intendedSignals,
    fired: [...new Set(result.flags.map((f) => f.id))],
    band: result.band,
    score: result.score,
    hardStop: result.hardStops.length > 0,
  };
}

export interface RuleMetric {
  readonly rule: string;
  readonly tp: number;
  readonly fp: number;
  readonly fn: number;
  /** TP / (TP + FP), or null when the rule never fired. */
  readonly precision: number | null;
  /** TP / (TP + FN), or null when the rule was never intended. */
  readonly recall: number | null;
}

const ratio = (n: number, d: number): number | null => (d === 0 ? null : n / d);

/**
 * Precision and recall per rule. A rule counts as intended on a letter when the letter was
 * written to contain one of its signals, and as fired when core raised one of them.
 */
export function perRule(rows: readonly Row[], ruleOf: (signal: string) => string): RuleMetric[] {
  const rules = new Set<string>();
  for (const row of rows) for (const s of [...row.intended, ...row.fired]) rules.add(ruleOf(s));
  return [...rules].sort().map((rule) => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const row of rows) {
      const wanted = row.intended.some((s) => ruleOf(s) === rule);
      const got = row.fired.some((s) => ruleOf(s) === rule);
      if (wanted && got) tp++;
      else if (got) fp++;
      else if (wanted) fn++;
    }
    return { rule, tp, fp, fn, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) };
  });
}

export interface Summary {
  readonly genuine: number;
  /** Genuine letters that reached medium or above. */
  readonly genuineAtMedium: number;
  readonly falsePositiveRate: number | null;
  readonly fakes: number;
  /** Fakes that reached high or above. */
  readonly fakesAtHigh: number;
  readonly recallAtHigh: number | null;
}

/** The two headline numbers: false positives on genuine letters, and recall on fakes. */
export function summarize(rows: readonly Row[]): Summary {
  const genuine = rows.filter((r) => r.klass === 'genuine');
  const fakes = rows.filter((r) => r.klass === 'fake');
  const genuineAtMedium = genuine.filter((r) => atLeast(r.band, 'medium')).length;
  const fakesAtHigh = fakes.filter((r) => atLeast(r.band, 'high')).length;
  return {
    genuine: genuine.length,
    genuineAtMedium,
    falsePositiveRate: ratio(genuineAtMedium, genuine.length),
    fakes: fakes.length,
    fakesAtHigh,
    recallAtHigh: ratio(fakesAtHigh, fakes.length),
  };
}

export const TARGETS = { maxFalsePositiveRate: 0.05, minRecallAtHigh: 0.8 } as const;

/** Whether the summary meets both targets. A missing rate (no letters) does not meet a target. */
export function meetsTargets(s: Summary): { falsePositives: boolean; recall: boolean } {
  return {
    falsePositives:
      s.falsePositiveRate !== null && s.falsePositiveRate <= TARGETS.maxFalsePositiveRate,
    recall: s.recallAtHigh !== null && s.recallAtHigh >= TARGETS.minRecallAtHigh,
  };
}

const pct = (x: number | null): string => (x === null ? 'n/a' : `${(x * 100).toFixed(1)}%`);

/** Letters whose result disagrees with their label, for tuning. Never used on held-out rows. */
export function disagreements(rows: readonly Row[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    const extra = r.fired.filter((s) => !r.intended.includes(s));
    const missed = r.intended.filter((s) => !r.fired.includes(s));
    const tooHigh = r.klass === 'genuine' && atLeast(r.band, 'medium');
    const tooLow = r.klass === 'fake' && !atLeast(r.band, 'high');
    if (extra.length + missed.length === 0 && !tooHigh && !tooLow) continue;
    const notes = [
      `${r.band} (${r.score})`,
      ...(missed.length > 0 ? [`missed: ${missed.join(', ')}`] : []),
      ...(extra.length > 0 ? [`extra: ${extra.join(', ')}`] : []),
    ];
    out.push(`${r.id}: ${notes.join('; ')}`);
  }
  return out;
}

/** A fixed-width text table of per-rule results. */
export function formatRules(metrics: readonly RuleMetric[]): string {
  const head = `${'rule'.padEnd(18)}${'TP'.padStart(4)}${'FP'.padStart(4)}${'FN'.padStart(4)}${'precision'.padStart(11)}${'recall'.padStart(9)}`;
  const lines = metrics.map(
    (m) =>
      `${m.rule.padEnd(18)}${String(m.tp).padStart(4)}${String(m.fp).padStart(4)}${String(m.fn).padStart(4)}${pct(m.precision).padStart(11)}${pct(m.recall).padStart(9)}`,
  );
  return [head, ...lines].join('\n');
}

/** The headline numbers as text, with counts, and whether each target is met. */
export function formatSummary(s: Summary): string {
  const met = meetsTargets(s);
  const mark = (ok: boolean): string => (ok ? 'met' : 'NOT met');
  return [
    `Genuine letters at medium or above: ${s.genuineAtMedium}/${s.genuine} = ${pct(s.falsePositiveRate)} (target <= 5%: ${mark(met.falsePositives)})`,
    `Fakes at high or above:             ${s.fakesAtHigh}/${s.fakes} = ${pct(s.recallAtHigh)} (target >= 80%: ${mark(met.recall)})`,
  ].join('\n');
}

/** A count out of a total, with its 95% Wilson score interval. */
export interface Ratio {
  readonly k: number;
  readonly n: number;
  readonly rate: number | null;
  readonly low: number | null;
  readonly high: number | null;
}

const Z95 = 1.959964;

/**
 * The 95% Wilson score interval for `k` successes out of `n`. Unlike the plain normal interval it
 * stays inside 0 to 1 and behaves sensibly for small counts and for rates near 0% or 100%.
 */
export function wilson(k: number, n: number): { low: number; high: number } | null {
  if (n === 0) return null;
  const p = k / n;
  const z2 = Z95 * Z95;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (Z95 * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

export const ratio95 = (k: number, n: number): Ratio => {
  const interval = wilson(k, n);
  return {
    k,
    n,
    rate: n === 0 ? null : k / n,
    low: interval?.low ?? null,
    high: interval?.high ?? null,
  };
};

/** The three headline numbers for a set of letters. */
export interface Headline {
  /** Genuine letters at medium or above. Lower is better. */
  readonly genuineAtMedium: Ratio;
  /** Fakes at medium or above. */
  readonly fakesAtMedium: Ratio;
  /** Fakes at high or above. */
  readonly fakesAtHigh: Ratio;
}

export function headline(rows: readonly Row[]): Headline {
  const genuine = rows.filter((r) => r.klass === 'genuine');
  const fakes = rows.filter((r) => r.klass === 'fake');
  const count = (list: readonly Row[], floor: RiskBand): number =>
    list.filter((r) => atLeast(r.band, floor)).length;
  return {
    genuineAtMedium: ratio95(count(genuine, 'medium'), genuine.length),
    fakesAtMedium: ratio95(count(fakes, 'medium'), fakes.length),
    fakesAtHigh: ratio95(count(fakes, 'high'), fakes.length),
  };
}

/** The targets, stated once. They are never reworded to fit a result. */
export const HEADLINE_TARGETS = {
  genuineAtMedium: { text: '<= 5%', test: (rate: number) => rate <= 0.05 },
  fakesAtMedium: { text: '>= 90%', test: (rate: number) => rate >= 0.9 },
  fakesAtHigh: { text: '>= 80%', test: (rate: number) => rate >= 0.8 },
} as const;

const interval = (r: Ratio): string =>
  r.low === null || r.high === null ? 'n/a' : `${pct(r.low)} to ${pct(r.high)}`;

function line(label: string, r: Ratio, target: keyof typeof HEADLINE_TARGETS): string {
  const t = HEADLINE_TARGETS[target];
  const verdict = r.rate === null ? 'no letters' : t.test(r.rate) ? 'met' : 'NOT met';
  return `  ${label.padEnd(34)}${`${r.k}/${r.n}`.padStart(7)}  ${pct(r.rate).padStart(7)}  95% Wilson ${interval(r).padEnd(16)} target ${t.text}: ${verdict}`;
}

/** One block of text for a named set of letters. */
export function formatHeadline(name: string, rows: readonly Row[]): string {
  const h = headline(rows);
  return [
    `${name} (${rows.length} letters)`,
    line('genuine at medium or above', h.genuineAtMedium, 'genuineAtMedium'),
    line('fakes at MEDIUM or above', h.fakesAtMedium, 'fakesAtMedium'),
    line('fakes at HIGH or above', h.fakesAtHigh, 'fakesAtHigh'),
  ].join('\n');
}

/** Rows grouped the way the report presents them. `held-out-2` is empty until it is unlocked. */
export function reportSets(rows: readonly Row[]): { name: string; rows: Row[] }[] {
  const of = (...groups: Group[]): Row[] => rows.filter((r) => groups.includes(r.group));
  return [
    { name: 'Tuning (letters 1 to 50 and tuning-2)', rows: of('tuning', 'tuning-2') },
    { name: '  of which the first tuning letters', rows: of('tuning') },
    { name: '  of which tuning-2', rows: of('tuning-2') },
    { name: 'Held-out (the first ten)', rows: of('held-out') },
    { name: 'Held-out-2', rows: of('held-out-2') },
    { name: 'Held-out-3', rows: of('held-out-3') },
    { name: 'Overall', rows: [...rows] },
  ];
}
