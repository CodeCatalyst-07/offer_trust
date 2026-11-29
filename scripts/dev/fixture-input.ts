// Turns a fixture (a letter and its label) into core's input and runs core on it.
// This is the one place that connects the fixtures to src/core. It lives in scripts/dev because
// the fixture generator itself may import only src/shared.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeOffer,
  hashIssuerCode,
  identifierHash,
  skeletonHash,
  summarizeDocument,
  type AnalyzeInput,
} from '../../src/core/index.js';
import type { AnalysisResult } from '../../src/shared/index.js';
import { fixtureLabelSchema, type Fixture } from '../lib/fixture-label.js';

/** The clock for every fixture run: 2026-03-10. Core never reads the real clock. */
export const FIXTURE_NOW = Date.UTC(2026, 2, 10);
export const FIXTURE_PEPPER = 'fixture-pepper-not-a-secret';

export const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures');

/** Reads every fixture from disk, in file order. */
export function loadFixtures(dir: string = FIXTURES_DIR): Fixture[] {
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
export function analyzeFixture(fixture: Fixture, all: readonly Fixture[]): AnalysisResult {
  return analyzeOffer(buildInput(fixture, all), { now: FIXTURE_NOW, pepper: FIXTURE_PEPPER });
}
