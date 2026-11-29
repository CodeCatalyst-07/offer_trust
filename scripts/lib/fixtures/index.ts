import { fixtureLabelSchema, type Fixture } from '../fixture-label.js';
import { duplicateFixtures } from './duplicates.js';
import { fakesA } from './fakes-a.js';
import { fakesB } from './fakes-b.js';
import { genuineFixtures } from './genuine.js';
import { injectionFixtures } from './injection.js';

/** All fifty synthetic fixtures, in file order. Deterministic: nothing here is random or time-based. */
export function buildFixtures(): Fixture[] {
  const first = [...genuineFixtures(), ...fakesA(), ...fakesB()];
  const all = [...first, ...duplicateFixtures(first), ...injectionFixtures()];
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
