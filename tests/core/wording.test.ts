import { describe, expect, it } from 'vitest';
import { ACTION_ROWS } from '../../src/core/actions/index.js';
import { FLAG_CATALOG, RULESET } from '../../src/core/ruleset/index.js';
import { analyzeFixture, loadFixtures } from '../../scripts/dev/fixture-input.js';
import { groupOf } from '../../scripts/lib/fixture-label.js';

// Wording about the document. The product says "risk signals", "does not match the issuer
// record" and "could not be verified". It never says the letter itself is fake, forged or
// fraudulent. Names of scam types, such as "fake check", are fine.
const ABOUT_THE_DOCUMENT =
  /\b(?:fake|forged|fraudulent|bogus|counterfeit)\s+(?:offer\s+|job\s+|appointment\s+)?(?:letters?|offers?|documents?)\b|\bforged\b|\bforgery\b|\bfraudulent\b/iu;

function problems(label: string, text: string): string[] {
  return ABOUT_THE_DOCUMENT.test(text) ? [`${label}: ${text}`] : [];
}

describe('user-facing wording never says the document is fake', () => {
  it('detects the phrases it forbids, and allows scam-type names', () => {
    for (const bad of [
      'This is a fake letter.',
      'a forged offer',
      'It is a fraudulent letter',
      'This fake offer letter',
    ])
      expect(ABOUT_THE_DOCUMENT.test(bad), bad).toBe(true);
    for (const ok of [
      'A fake check can bounce days later.',
      'This letter has risk signals.',
      'The letter does not match the issuer record.',
      'We could not verify this letter.',
    ])
      expect(ABOUT_THE_DOCUMENT.test(ok), ok).toBe(false);
  });

  it('holds for the flag catalog', () => {
    const found = Object.entries(FLAG_CATALOG).flatMap(([id, plain]) => [
      ...problems(`${id}.saw`, plain.saw),
      ...problems(`${id}.matters`, plain.matters),
      ...problems(`${id}.todo`, plain.todo),
    ]);
    expect(found).toEqual([]);
  });

  it('holds for every action headline and step', () => {
    const found = ACTION_ROWS.flatMap((row) => [
      ...problems(`${row.id} headline`, row.headline),
      ...row.steps.flatMap((step, i) => problems(`${row.id} step ${i}`, step)),
    ]);
    expect(found).toEqual([]);
  });

  it('holds for the signal titles and false-positive notes', () => {
    const found = RULESET.signals.flatMap((s) => [
      ...problems(`${s.id} title`, s.title),
      ...problems(`${s.id} note`, s.falsePositiveNote),
    ]);
    expect(found).toEqual([]);
  });

  it('holds for the explanations produced for every fixture, with their values filled in', () => {
    const fixtures = loadFixtures().filter(
      (f) => groupOf(f.label) !== 'held-out-2' && groupOf(f.label) !== 'held-out-3',
    );
    const found = fixtures.flatMap((f) => {
      const result = analyzeFixture(f, fixtures);
      return [
        ...result.flags.flatMap((flag) => [
          ...problems(`${f.label.id} ${flag.id} saw`, flag.plain.saw),
          ...problems(`${f.label.id} ${flag.id} matters`, flag.plain.matters),
          ...problems(`${f.label.id} ${flag.id} todo`, flag.plain.todo),
        ]),
        ...problems(`${f.label.id} action`, result.action.headline),
        ...result.action.steps.flatMap((s) => problems(`${f.label.id} step`, s)),
      ];
    });
    expect(found).toEqual([]);
  });
});
