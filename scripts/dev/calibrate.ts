// npm run calibrate              prints the tuning sets and the first held-out set
// npm run calibrate -- --tuning  prints and runs the tuning sets only
// npm run calibrate -- --final   freezes the ruleset, then analyses held-out-2 for the first time
//
// All letters are synthetic and were written by the same author. Calibration on them shows that
// the rules are consistent with the letters written to exercise them. It does not show how
// accurate they are on real letters.
//
// Held-out letters must never be used to tune. Without --final, held-out-2 is not analysed at
// all (analyzeFixture refuses). In every run only totals are printed for held-out letters, never
// per-letter detail. --final writes fixtures/held-out-2.lock.json, which ties held-out-2 to the
// ruleset as it is now. Editing the ruleset afterwards makes held-out-2 locked again, because it
// has then been seen.
import { RULESET } from '../../src/core/index.js';
import {
  disagreements,
  formatHeadline,
  formatRules,
  perRule,
  reportSets,
  toRow,
  type Row,
} from './calibration-metrics.js';
import {
  analyzeFixture,
  heldOut3Unlocked,
  loadAllFixtures,
  loadFixtures,
  unlockHeldOut3,
} from './fixture-input.js';

const tuningOnly = process.argv.includes('--tuning');
const final = process.argv.includes('--final');
if (tuningOnly && final) throw new Error('Use --tuning or --final, not both.');

if (final) {
  if (heldOut3Unlocked()) {
    throw new Error('held-out-3 is already unlocked for this ruleset. It is analysed only once.');
  }
  unlockHeldOut3();
}

const everything = loadAllFixtures();
const all = loadFixtures();
const ruleOf = (signal: string): string =>
  RULESET.signals.find((s) => s.id === signal)?.ruleId ?? signal;
const rowsOf = (...groups: string[]): Row[] =>
  all
    .filter((f) => groups.includes(f.label.group ?? (f.label.heldOut ? 'held-out' : 'tuning')))
    .map((f) => toRow(f, analyzeFixture(f, all)));

console.log(`Ruleset ${RULESET.version}`);
console.log(
  `${everything.length} letters on disk, ${all.length} analysed in this run${
    all.length < everything.length ? ' (locked held-out sets are not analysed)' : ''
  }.`,
);
console.log('All letters are synthetic and written by the same author: these numbers show');
console.log('internal consistency, not real-world accuracy.');

const tuning = rowsOf('tuning', 'tuning-2');
console.log(`\n== Tuning sets: per rule ==\n${formatRules(perRule(tuning, ruleOf))}`);
const notes = disagreements(tuning);
console.log(
  `\nLetters that disagree with their label (tuning sets):\n${notes.length > 0 ? notes.map((n) => `  ${n}`).join('\n') : '  none'}`,
);

const rows = tuningOnly ? tuning : [...tuning, ...rowsOf('held-out', 'held-out-2', 'held-out-3')];
console.log('\n== Headline numbers ==');
for (const set of reportSets(rows)) {
  if (set.rows.length === 0) {
    console.log(`\n${set.name}: not analysed`);
    continue;
  }
  console.log(`\n${formatHeadline(set.name, set.rows)}`);
}
if (!tuningOnly)
  console.log('\nHeld-out counts are small, so one letter moves a percentage a lot.');
