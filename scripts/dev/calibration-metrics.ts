import type { AnalysisResult, RiskBand } from '../../src/shared/index.js';
import type { Fixture, Klass } from '../lib/fixture-label.js';

// Pure arithmetic over analysis results and fixture labels. No I/O, so it is unit-tested.

const ORDER: readonly RiskBand[] = ['low', 'medium', 'high', 'critical'];

/** True when `band` is at or above `floor`. */
export const atLeast = (band: RiskBand, floor: RiskBand): boolean =>
  ORDER.indexOf(band) >= ORDER.indexOf(floor);

export interface Row {
  readonly id: string;
  readonly klass: Klass;
  readonly heldOut: boolean;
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
