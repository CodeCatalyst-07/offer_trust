// Turns a fixture (a letter and its label) into core's input and runs core on it.
// This is the one place that connects the fixtures to src/core. It lives in scripts/dev because
// the fixture generator itself may import only src/shared.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeOffer,
  RULESET,
  hashIssuerCode,
  identifierHash,
  ruleSource,
  skeletonHash,
  summarizeDocument,
  type AnalyzeInput,
} from '../../src/core/index.js';
import type { AnalysisResult } from '../../src/shared/index.js';
import { fixtureLabelSchema, groupOf, type Fixture } from '../lib/fixture-label.js';

/** The clock for every fixture run: 2026-03-10. Core never reads the real clock. */
export const FIXTURE_NOW = Date.UTC(2026, 2, 10);
export const FIXTURE_PEPPER = 'fixture-pepper-not-a-secret';

export const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures');

/** Reads every fixture from disk, including the held-out-2 letters. Reading is not analysing. */
export function loadAllFixtures(dir: string = FIXTURES_DIR): Fixture[] {
  return readdirSync(join(dir, 'labels'))
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const label = fixtureLabelSchema.parse(
        JSON.parse(readFileSync(join(dir, 'labels', name), 'utf8')),
      );
      const text = readFileSync(join(dir, 'letters', `${label.id}.txt`), 'utf8').replace(
        /\n$/u,
        '',
      );
      return { label, text };
    });
}

/**
 * Every fixture that may be analysed now. The held-out-2 letters are left out until the ruleset
 * is frozen (see `unlockHeldOut2`), so no test or script can look at their results by accident.
 */
export function loadFixtures(dir: string = FIXTURES_DIR): Fixture[] {
  const all = loadAllFixtures(dir);
  const allow2 = heldOut2Unlocked(dir);
  const allow3 = heldOut3Unlocked(dir);
  return all.filter((f) => {
    const g = groupOf(f.label);
    if (g === 'held-out-2') return allow2;
    if (g === 'held-out-3') return allow3;
    return true;
  });
}

export const HELD_OUT_2_LOCK = 'held-out-2.lock.json';
export const HELD_OUT_3_LOCK = 'held-out-3.lock.json';

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

/** Fingerprint of the ruleset data. Any edit to a list, weight or threshold changes it. */
export function rulesetDigest(): string {
  return sha256(JSON.stringify(ruleSource()));
}

function groupDigest(group: 'held-out-2' | 'held-out-3', dir: string): string {
  const parts = readdirSync(join(dir, 'labels'))
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) => {
      const raw = readFileSync(join(dir, 'labels', name), 'utf8');
      const label = fixtureLabelSchema.parse(JSON.parse(raw));
      if (groupOf(label) !== group) return [];
      return [raw, readFileSync(join(dir, 'letters', `${label.id}.txt`), 'utf8')];
    });
  return sha256(parts.join('\u0000'));
}

/** Fingerprint of the held-out-2 files, so the letters cannot be edited after they are written. */
export function heldOut2Digest(dir: string = FIXTURES_DIR): string {
  return groupDigest('held-out-2', dir);
}

/** Fingerprint of the held-out-3 files, so the letters cannot be edited after they are written. */
export function heldOut3Digest(dir: string = FIXTURES_DIR): string {
  return groupDigest('held-out-3', dir);
}

/**
 * True only when a lock file says the ruleset was frozen at exactly this content and the
 * held-out-2 letters are the ones that were written before. Editing the ruleset afterwards
 * locks the letters again, because they have then been seen.
 */
export function heldOut2Unlocked(dir: string = FIXTURES_DIR): boolean {
  const path = join(dir, HELD_OUT_2_LOCK);
  if (!existsSync(path)) return false;
  const lock = JSON.parse(readFileSync(path, 'utf8')) as {
    rulesetDigest?: string;
    heldOut2Digest?: string;
  };
  return lock.rulesetDigest === rulesetDigest() && lock.heldOut2Digest === heldOut2Digest(dir);
}

/** True only when a lock file freezes the ruleset and held-out-3 letters together. */
export function heldOut3Unlocked(dir: string = FIXTURES_DIR): boolean {
  const path = join(dir, HELD_OUT_3_LOCK);
  if (!existsSync(path)) return false;
  const lock = JSON.parse(readFileSync(path, 'utf8')) as {
    rulesetDigest?: string;
    heldOut3Digest?: string;
  };
  return lock.rulesetDigest === rulesetDigest() && lock.heldOut3Digest === heldOut3Digest(dir);
}

/** Freezes the ruleset: writes the lock that lets held-out-2 be analysed, once, at this content. */
export function unlockHeldOut2(dir: string = FIXTURES_DIR): void {
  const lock = {
    rulesetVersion: RULESET.version,
    rulesetDigest: rulesetDigest(),
    heldOut2Digest: heldOut2Digest(dir),
  };
  writeFileSync(join(dir, HELD_OUT_2_LOCK), `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

/** Freezes the ruleset: writes the lock that lets held-out-3 be analysed, once, at this content. */
export function unlockHeldOut3(dir: string = FIXTURES_DIR): void {
  const lock = {
    rulesetVersion: RULESET.version,
    rulesetDigest: rulesetDigest(),
    heldOut3Digest: heldOut3Digest(dir),
  };
  writeFileSync(join(dir, HELD_OUT_3_LOCK), `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

function find(all: readonly Fixture[], id: string): Fixture {
  const found = all.find((f) => f.label.id === id);
  if (!found) throw new Error(`Fixture ${id} not found`);
  return found;
}

/** Builds core's input for one fixture. Records, templates and known documents come from the label. */
export function buildInput(fixture: Fixture, all: readonly Fixture[]): AnalyzeInput {
  const { input } = fixture.label;
  const pepper = FIXTURE_PEPPER;
  return {
    text: fixture.text,
    fields: input.fields,
    role: input.role,
    receivedVia: input.receivedVia,
    documentId: fixture.label.id,
    ownOrganisationLetter: input.ownOrganisationLetter ?? false,
    verifiedDomains: input.verifiedDomains ?? [],
    ...(input.issuerRecord
      ? {
          issuerRecord: {
            orgKey: input.issuerRecord.orgKey,
            codeHash: hashIssuerCode(input.issuerRecord.code, pepper),
            fields: input.issuerRecord.fields,
            verifiedDomains: input.issuerRecord.verifiedDomains,
          },
        }
      : {}),
    registeredTemplates: (input.registeredTemplates ?? []).map((t) => {
      const source = find(all, t.fromFixture);
      return {
        orgKey: t.orgKey,
        skeletonHash: skeletonHash(source.text, source.label.input.fields),
        verifiedDomains: t.verifiedDomains,
      };
    }),
    knownDocuments: (input.knownFixtures ?? []).map((k) => {
      const source = find(all, k.fixtureId);
      return summarizeDocument({
        id: source.label.id,
        text: source.text,
        fields: source.label.input.fields,
        pepper,
        issuerVerified: k.issuerVerified ?? false,
      });
    }),
    knownBadIdentifiers: (input.knownBad ?? []).map((b) => ({
      kind: b.kind,
      hash: identifierHash(pepper, b.kind, b.value),
      status: b.status,
    })),
  };
}

/** Runs core on a fixture. */
export function analyzeFixture(
  fixture: Fixture,
  all: readonly Fixture[],
  dir: string = FIXTURES_DIR,
): AnalysisResult {
  const group = groupOf(fixture.label);
  if (group === 'held-out-2' && !heldOut2Unlocked(dir)) {
    throw new Error(
      `${fixture.label.id} is in held-out-2. It cannot be analysed until the ruleset is frozen.`,
    );
  }
  if (group === 'held-out-3' && !heldOut3Unlocked(dir)) {
    throw new Error(
      `${fixture.label.id} is in held-out-3. It cannot be analysed until the ruleset is frozen.`,
    );
  }
  return analyzeOffer(buildInput(fixture, all), { now: FIXTURE_NOW, pepper: FIXTURE_PEPPER });
}
