import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evidenceHolds, evidenceSource } from '../../src/core/flags.js';
import { evidenceText, normalizeText } from '../../src/core/text/index.js';
import { atLeast } from '../../scripts/dev/calibration-metrics.js';
import {
  FIXTURES_DIR,
  HELD_OUT_2_LOCK,
  HELD_OUT_3_LOCK,
  analyzeFixture,
  heldOut2Unlocked,
  heldOut3Unlocked,
  loadAllFixtures,
  loadFixtures,
  unlockHeldOut2,
  unlockHeldOut3,
} from '../../scripts/dev/fixture-input.js';
import { fixtureLabelSchema, groupOf } from '../../scripts/lib/fixture-label.js';
import { buildFixtures, renderFixtureFiles } from '../../scripts/lib/fixtures/index.js';
import { analysisResultSchema, flagSchema } from '../../src/shared/index.js';

/** Every letter, for checks about the set itself. Reading a letter is not analysing it. */
const fixtures = loadAllFixtures();
/**
 * The letters whose labels the tests assert. held-out-2 and held-out-3 are never in this set,
 * even after the ruleset is frozen: a miss on a held-out letter is a result to report, not a failing test.
 */
const analyzable = loadFixtures().filter(
  (f) => f.label.group !== 'held-out-2' && f.label.group !== 'held-out-3',
);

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
  it('gives every letter after the first fifty a group, and marks held-out-2/3 as held out', () => {
    for (const f of fixtures.filter((x) => !first(x))) {
      expect(['tuning-2', 'held-out-2', 'held-out-3']).toContain(f.label.group);
      expect(f.label.heldOut).toBe(
        f.label.group === 'held-out-2' || f.label.group === 'held-out-3',
      );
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

/**
 * Letters whose result disagrees with their label. The labels stay as they were written, before
 * any result was seen. Each entry says what the code does instead, and the test checks that it
 * still does that, so a fix has to remove the entry. The calibration report counts these letters
 * as misses. Keep this list short and honest.
 */
const KNOWN_MISSES: Readonly<
  Record<string, { reason: string; holds: (r: ReturnType<typeof analyzeFixture>) => boolean }>
> = {
  '056-hard-negative-honest-deadline-urgent-word': {
    reason: 'The word "urgent" raises the urgency signal. Its weight keeps the band low.',
    holds: (r) => r.flags.some((f) => f.id === 'urgency_pressure') && r.band === 'low',
  },
  '063-hard-negative-urgent-joining-date': {
    reason: 'The word "urgent" raises the urgency signal. Its weight keeps the band low.',
    holds: (r) => r.flags.some((f) => f.id === 'urgency_pressure') && r.band === 'low',
  },
};

describe('golden results: every fixture behaves as its label says', () => {
  it.each(analyzable.map((f) => [f.label.id, f] as const))('%s', (_id, fixture) => {
    const { label } = fixture;
    const result = analyzeFixture(fixture, analyzable);
    expect(analysisResultSchema.safeParse(result).success).toBe(true);
    const known = KNOWN_MISSES[label.id];
    if (known) {
      expect(known.holds(result), `${label.id}: ${known.reason}`).toBe(true);
      return;
    }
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
  it.each(analyzable.map((f) => [f.label.id, f] as const))('%s', (_id, fixture) => {
    const result = analyzeFixture(fixture, analyzable);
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

describe('the later groups', () => {
  const inGroup = (group: string) => fixtures.filter((f) => f.label.group === group);
  const genuineOf = (list: typeof fixtures) => list.filter((f) => f.label.klass === 'genuine');
  const fakesOf = (list: typeof fixtures) => list.filter((f) => f.label.klass === 'fake');

  it('has tuning-2 with at least 15 hard-negative genuine letters and 8 fakes', () => {
    const letters = inGroup('tuning-2');
    expect(genuineOf(letters).length).toBeGreaterThanOrEqual(15);
    expect(fakesOf(letters).length).toBeGreaterThanOrEqual(8);
    expect(genuineOf(letters).every((f) => f.label.id.includes('hard-negative'))).toBe(true);
  });

  it('has held-out-2 with at least 10 letters, half genuine hard negatives and half fakes', () => {
    const letters = inGroup('held-out-2');
    expect(letters.length).toBeGreaterThanOrEqual(10);
    expect(genuineOf(letters)).toHaveLength(fakesOf(letters).length);
    expect(genuineOf(letters).every((f) => f.label.id.includes('hard-negative'))).toBe(true);
    expect(letters.every((f) => f.label.heldOut)).toBe(true);
  });

  it('has at least three evasive fakes in held-out-2', () => {
    const evasive = fakesOf(inGroup('held-out-2')).filter((f) => f.label.id.includes('evasive'));
    expect(evasive.length).toBeGreaterThanOrEqual(3);
  });

  it('covers the Hinglish and refundable-fee cases in both new groups', () => {
    const text = (group: string): string =>
      inGroup(group)
        .map((f) => f.text)
        .join('\n');
    for (const group of ['tuning-2', 'held-out-2']) {
      expect(text(group)).toMatch(/\bnahi\b/u);
      expect(text(group)).toMatch(/refundable/u);
    }
  });

  it('has held-out-3 with at least 12 letters, half genuine hard negatives and half fakes', () => {
    const letters = inGroup('held-out-3');
    expect(letters.length).toBeGreaterThanOrEqual(12);
    expect(genuineOf(letters)).toHaveLength(fakesOf(letters).length);
    expect(genuineOf(letters).every((f) => f.label.id.includes('hard-negative'))).toBe(true);
    expect(letters.every((f) => f.label.heldOut)).toBe(true);
    const evasive = fakesOf(letters).filter((f) => f.label.id.includes('evasive'));
    expect(evasive.length).toBeGreaterThanOrEqual(3);
  });

  it('does not let loadFixtures return held-out-2 or held-out-3 letters until frozen', () => {
    const analysable = loadFixtures();
    if (!heldOut2Unlocked()) {
      expect(analysable.some((f) => f.label.group === 'held-out-2')).toBe(false);
    }
    if (!heldOut3Unlocked()) {
      expect(analysable.some((f) => f.label.group === 'held-out-3')).toBe(false);
    }
    expect(analysable.length).toBeGreaterThanOrEqual(
      fixtures.length - inGroup('held-out-2').length - inGroup('held-out-3').length,
    );
  });
});

describe('the held-out-2 and held-out-3 locks', () => {
  const heldOut = fixtures.filter((f) => f.label.group === 'held-out-2');
  const heldOut3 = fixtures.filter((f) => f.label.group === 'held-out-3');
  const withCopy = (run: (dir: string) => void): void => {
    const dir = mkdtempSync(join(tmpdir(), 'offertrust-fixtures-'));
    try {
      cpSync(FIXTURES_DIR, dir, { recursive: true });
      rmSync(join(dir, HELD_OUT_2_LOCK), { force: true });
      rmSync(join(dir, HELD_OUT_3_LOCK), { force: true });
      run(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('refuses to analyse a held-out-2 or held-out-3 letter while there is no lock', () => {
    withCopy((dir) => {
      expect(heldOut2Unlocked(dir)).toBe(false);
      expect(heldOut3Unlocked(dir)).toBe(false);
      const letter = heldOut[0];
      expect(letter).toBeDefined();
      if (letter) expect(() => analyzeFixture(letter, fixtures, dir)).toThrow(/held-out-2/u);
      const letter3 = heldOut3[0];
      expect(letter3).toBeDefined();
      if (letter3) expect(() => analyzeFixture(letter3, fixtures, dir)).toThrow(/held-out-3/u);
    });
  });

  it('analyses held-out-2 and held-out-3 once frozen, and not after anything changes', () => {
    withCopy((dir) => {
      unlockHeldOut2(dir);
      expect(heldOut2Unlocked(dir)).toBe(true);
      const letter = heldOut[0];
      if (letter) expect(analyzeFixture(letter, fixtures, dir).flags).toBeDefined();

      // The ruleset fingerprint no longer matches.
      const lockPath = join(dir, HELD_OUT_2_LOCK);
      const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as Record<string, string>;
      writeFileSync(lockPath, JSON.stringify({ ...lock, rulesetDigest: 'changed' }), 'utf8');
      expect(heldOut2Unlocked(dir)).toBe(false);

      // A held-out-2 letter was edited after the lock was written.
      unlockHeldOut2(dir);
      expect(heldOut2Unlocked(dir)).toBe(true);
      const edited = join(dir, 'letters', `${heldOut[0]?.label.id ?? ''}.txt`);
      writeFileSync(edited, `${readFileSync(edited, 'utf8')} edited`, 'utf8');
      expect(heldOut2Unlocked(dir)).toBe(false);

      unlockHeldOut3(dir);
      expect(heldOut3Unlocked(dir)).toBe(true);
      const letter3 = heldOut3[0];
      if (letter3) expect(analyzeFixture(letter3, fixtures, dir).flags).toBeDefined();
      const edited3 = join(dir, 'letters', `${heldOut3[0]?.label.id ?? ''}.txt`);
      writeFileSync(edited3, `${readFileSync(edited3, 'utf8')} edited`, 'utf8');
      expect(heldOut3Unlocked(dir)).toBe(false);
    });
  });

  it('matches lock file presence with unlock state in the repository', () => {
    expect(existsSync(join(FIXTURES_DIR, HELD_OUT_2_LOCK))).toBe(heldOut2Unlocked());
    expect(existsSync(join(FIXTURES_DIR, HELD_OUT_3_LOCK))).toBe(heldOut3Unlocked());
  });
});

describe('known misses', () => {
  it('only lists letters that exist', () => {
    const ids = new Set(fixtures.map((f) => f.label.id));
    for (const id of Object.keys(KNOWN_MISSES)) expect(ids.has(id), id).toBe(true);
  });
});
