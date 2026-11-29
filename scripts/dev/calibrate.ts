// npm run calibrate            prints the tuning set, the held-out set and the totals
// npm run calibrate -- --tuning  prints and runs the tuning set only
//
// Calibration on synthetic data shows that the rules are consistent with the letters written
// to exercise them. It does not show how accurate they are on real letters.
//
// Held-out fixtures must never be used to tune weights. In --tuning mode they are not analysed
// at all. In the full run only their totals are printed, never per-letter detail.
import { RULESET } from '../../src/core/index.js';
import {
  disagreements,
  formatRules,
  formatSummary,
  perRule,
  summarize,
  toRow,
  type Row,
} from './calibration-metrics.js';
import { analyzeFixture, loadFixtures } from './fixture-input.js';

const tuningOnly = process.argv.includes('--tuning');
const all = loadFixtures();
const ruleOf = (signal: string): string =>
  RULESET.signals.find((s) => s.id === signal)?.ruleId ?? signal;

const run = (heldOut: boolean): Row[] =>
  all.filter((f) => f.label.heldOut === heldOut).map((f) => toRow(f, analyzeFixture(f, all)));

function section(title: string, rows: readonly Row[]): void {
  console.log(`\n== ${title} (${rows.length} letters) ==`);
  console.log(formatSummary(summarize(rows)));
  console.log(`\n${formatRules(perRule(rows, ruleOf))}`);
}

console.log(
  `Ruleset ${RULESET.version}${tuningOnly ? ' (tuning set only; held-out letters are not analysed)' : ''}`,
);

const tuning = run(false);
section('Tuning set', tuning);
const notes = disagreements(tuning);
console.log(
  `\nLetters that disagree with their label (tuning set):\n${notes.length > 0 ? notes.map((n) => `  ${n}`).join('\n') : '  none'}`,
);

if (!tuningOnly) {
  const held = run(true);
  section('Held-out set (totals only)', held);
  section('Overall', [...tuning, ...held]);
  console.log('\nHeld-out counts are small, so one letter moves a percentage a lot.');
}
