import { fixtureLabelSchema, type Fixture } from '../fixture-label.js';
import { duplicateFixtures } from './duplicates.js';
import { fakesA } from './fakes-a.js';
import { fakesB } from './fakes-b.js';
import { genuineFixtures } from './genuine.js';
import { heldOut2Fixtures } from './held-out-2.js';
import { heldOut3Fixtures } from './held-out-3.js';
import { injectionFixtures } from './injection.js';
import { tuning2Fixtures } from './tuning-2.js';

/** All synthetic fixtures, in file order: the first fifty, then the later groups. Deterministic: nothing here is random or time-based. */
export function buildFixtures(): Fixture[] {
  const first = [...genuineFixtures(), ...fakesA(), ...fakesB()];
  const original = [...first, ...duplicateFixtures(first), ...injectionFixtures()];
  const all = [...original, ...tuning2Fixtures(), ...heldOut2Fixtures(), ...heldOut3Fixtures()];
  for (const fixture of all) fixtureLabelSchema.parse(fixture.label);
  return all;
}

export interface FixtureFile {
  /** Path relative to the fixtures folder. */
  readonly path: string;
  readonly content: string;
}

/** The files that represent the fixtures on disk. */
export function renderFixtureFiles(fixtures: readonly Fixture[]): FixtureFile[] {
  return fixtures.flatMap((f) => [
    { path: `letters/${f.label.id}.txt`, content: `${f.text}\n` },
    { path: `labels/${f.label.id}.json`, content: `${JSON.stringify(f.label, null, 2)}\n` },
  ]);
}
