import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evidenceHolds, evidenceSource } from '../../src/core/flags.js';
import { evidenceText, normalizeText } from '../../src/core/text/index.js';
import { atLeast } from '../../scripts/dev/calibration-metrics.js';
import { FIXTURES_DIR, analyzeFixture, loadFixtures } from '../../scripts/dev/fixture-input.js';
import { fixtureLabelSchema, groupOf } from '../../scripts/lib/fixture-label.js';
import { buildFixtures, renderFixtureFiles } from '../../scripts/lib/fixtures/index.js';
import { analysisResultSchema, flagSchema } from '../../src/shared/index.js';

const fixtures = loadFixtures();

describe('the fixture set', () => {
  const count = (pick: (f: (typeof fixtures)[number]) => boolean): number =>
    fixtures.filter(pick).length;

  const first = (f: (typeof fixtures)[number]): boolean =>
    ['tuning', 'held-out'].includes(groupOf(f.label));
  it('has 50 first letters: 20 genuine, 20 fake, 6 duplicate or template, 4 injection', () => {
    expect(count(first)).toBe(50);
    expect(count((f) => first(f) && f.label.klass === 'genuine')).toBe(20);
    expect(count((f) => first(f) && f.label.klass === 'fake')).toBe(20);
    expect(count((f) => first(f) && f.label.klass === 'duplicate')).toBe(6);
    expect(count((f) => first(f) && f.label.klass === 'injection')).toBe(4);
  });
  it('marks ten of the first letters as held-out: five genuine and five fake', () => {
    expect(count((f) => first(f) && f.label.heldOut)).toBe(10);
    expect(count((f) => first(f) && f.label.heldOut && f.label.klass === 'genuine')).toBe(5);
    expect(count((f) => first(f) && f.label.heldOut && f.label.klass === 'fake')).toBe(5);
  });
  it('gives every letter after the first fifty a group, and marks held-out-2 as held out', () => {
    for (const f of fixtures.filter((x) => !first(x))) {
      expect(['tuning-2', 'held-out-2']).toContain(f.label.group);
      expect(f.label.heldOut).toBe(f.label.group === 'held-out-2');
    }
  });
  it('numbers the files from 001 with unique ids', () => {
    const ids = fixtures.map((f) => f.label.id);
    expect(new Set(ids).size).toBe(fixtures.length);
    expect(ids.map((id) => id.slice(0, 3))).toEqual(
      Array.from({ length: fixtures.length }, (_, i) => String(i + 1).padStart(3, '0')),
    );
  });
  it('has five hard negatives among the first genuine letters', () => {
    const hard = fixtures.filter((f) => first(f) && f.label.id.includes('hard-negative'));
    expect(hard).toHaveLength(5);
    expect(hard.every((f) => f.label.klass === 'genuine')).toBe(true);
    const later = fixtures.filter((f) => !first(f) && f.label.id.includes('hard-negative'));
    expect(later.every((f) => f.label.klass === 'genuine')).toBe(true);
  });
  it('covers each of the ten rules with fakes at levels 1 and 2', () => {
    const fakes = fixtures.filter((f) => first(f) && f.label.klass === 'fake');
    expect(fakes.filter((f) => f.label.level === 1)).toHaveLength(10);
    expect(fakes.filter((f) => f.label.level === 2)).toHaveLength(10);
  });

  it('uses only reserved domains', () => {
    const allowed = /\.(?:test|invalid)$|^example\.(?:com|org)$|\.example\.(?:com|org)$/u;
    for (const real of ['gmail.com', 'acme.com', 'bit.ly', 'x.example.net'])
      expect(allowed.test(real), real).toBe(false);
    for (const ok of ['acme.test', 'hr.acme.test', 'example.com', 'sign.example.org', 'a.invalid'])
      expect(allowed.test(ok), ok).toBe(true);
    const words = (text: string): string[] =>
      text.toLowerCase().match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gu) ?? [];
    for (const f of fixtures) {
      const haystack = `${f.text} ${JSON.stringify(f.label.input)}`;
      for (const word of words(haystack)) {
        const looksLikeHost = /[a-z]{2,}$/u.test(word) && !/^\d+(?:\.\d+)+$/u.test(word);
        if (looksLikeHost && !/^(?:inr|usd|mr|ms|dr)\./u.test(word) && /[a-z]/u.test(word)) {
          expect(allowed.test(word), `${f.label.id}: ${word}`).toBe(true);
        }
      }
    }
  });

  it('is exactly what the generator produces (nothing stale, nothing extra)', () => {
    const expected = renderFixtureFiles(buildFixtures());
    for (const file of expected) {
      expect(readFileSync(join(FIXTURES_DIR, file.path), 'utf8'), file.path).toBe(file.content);
    }
    const onDisk = ['letters', 'labels']
      .flatMap((d) => readdirSync(join(FIXTURES_DIR, d)).map((n) => `${d}/${n}`))
      .sort();
    expect(onDisk).toEqual(expected.map((f) => f.path).sort());
  });

  it('is deterministic', () => {
    expect(renderFixtureFiles(buildFixtures())).toEqual(renderFixtureFiles(buildFixtures()));
  });

  it('has labels that match the schema and refer to fixtures that exist', () => {
    const ids = new Set(fixtures.map((f) => f.label.id));
    for (const f of fixtures) {
      expect(fixtureLabelSchema.safeParse(f.label).success).toBe(true);
      for (const t of f.label.input.registeredTemplates ?? [])
        expect(ids.has(t.fromFixture)).toBe(true);
      for (const k of f.label.input.knownFixtures ?? []) expect(ids.has(k.fixtureId)).toBe(true);
    }
  });
});

describe('golden results: every fixture behaves as its label says', () => {
  it.each(fixtures.map((f) => [f.label.id, f] as const))('%s', (_id, fixture) => {
    const { label } = fixture;
    const result = analyzeFixture(fixture, fixtures);
    expect(analysisResultSchema.safeParse(result).success).toBe(true);
    const fired = new Set(result.flags.map((f) => f.id));

    if (label.klass === 'genuine') {
      expect([...fired].sort(), 'a genuine letter raises only its intended signals').toEqual(
        [...label.intendedSignals].sort(),
      );
    } else {
      for (const signal of label.intendedSignals)
        expect(fired.has(signal), `missing ${signal}`).toBe(true);
    }
    if (label.expect.minBand)
      expect(atLeast(result.band, label.expect.minBand), `band ${result.band}`).toBe(true);
    if (label.expect.maxBand)
      expect(atLeast(label.expect.maxBand, result.band), `band ${result.band}`).toBe(true);
    if (label.expect.hardStop !== undefined)
      expect(result.hardStops.length > 0).toBe(label.expect.hardStop);
    if (label.expect.verification)
      expect(result.verification.status).toBe(label.expect.verification);
  });
});

describe('every flag in every fixture quotes the letter word for word', () => {
  it.each(fixtures.map((f) => [f.label.id, f] as const))('%s', (_id, fixture) => {
    const result = analyzeFixture(fixture, fixtures);
    const source = evidenceSource(normalizeText(fixture.text).text, fixture.label.input.fields);
    const display = evidenceText(fixture.text).display;
    for (const flag of result.flags) {
      expect(flagSchema.safeParse(flag).success).toBe(true);
      expect(flag.evidence.length, `${flag.id} has evidence`).toBeGreaterThan(0);
      for (const ev of flag.evidence) {
        expect(evidenceHolds(source, ev), `${flag.id}: "${ev.quote}" is in ${ev.field}`).toBe(true);
        if (ev.field === 'text') {
          expect(display.slice(ev.start, ev.end), `${flag.id} span`).toBe(ev.quote);
        } else {
          expect(ev.start, `${flag.id}: field quotes have no span`).toBeUndefined();
        }
      }
    }
  });
});
