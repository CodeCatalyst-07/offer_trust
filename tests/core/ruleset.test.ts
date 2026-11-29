import { describe, expect, it } from 'vitest';
import {
  FLAG_CATALOG,
  LANGUAGES,
  LIST_NAMES,
  PLACEHOLDERS,
  RULESET,
  RULE_IDS,
  parseRuleset,
  plainFor,
  regexProblems,
  renderRulesDoc,
  ruleSource,
} from '../../src/core/ruleset/index.js';
import { ADVERSARIAL } from './helpers/adversarial.js';
import { gradeLevel, verdictWordsIn } from './helpers/readability.js';

const source = (): Record<string, unknown> =>
  structuredClone(ruleSource()) as Record<string, unknown>;

describe('the 2026.11.6 ruleset', () => {
  it('validates and carries its version', () => {
    expect(RULESET.version).toBe('2026.11.6');
    expect(RULESET.signals.length).toBeGreaterThanOrEqual(25);
  });

  it('keeps the confirm-before-mismatch policy in data, and validates it', () => {
    expect(RULESET.verification.confirmBeforeMismatch).toEqual(['low']);
    const withLevels = (levels: unknown): Record<string, unknown> => ({
      ...source(),
      verification: { confirmBeforeMismatch: levels },
    });
    expect(parseRuleset(withLevels([])).ok).toBe(true);
    expect(parseRuleset(withLevels(['low', 'unknown'])).ok).toBe(true);
    expect(parseRuleset(withLevels(['low', 'low'])).ok).toBe(false);
    expect(parseRuleset(withLevels(['high'])).ok).toBe(false);
    expect(parseRuleset({ ...source(), verification: undefined }).ok).toBe(false);
  });

  it('keeps the country and currency table in data, and validates it', () => {
    expect(RULESET.countryCurrencies.length).toBeGreaterThan(5);
    const withTable = (table: unknown): Record<string, unknown> => ({
      ...source(),
      countryCurrencies: table,
    });
    const ok = [{ names: ['india'], currencies: ['INR'] }];
    expect(parseRuleset(withTable(ok)).ok).toBe(true);
    expect(parseRuleset(withTable([])).ok).toBe(false);
    expect(parseRuleset(withTable([{ names: ['India'], currencies: ['INR'] }])).ok).toBe(false);
    expect(parseRuleset(withTable([{ names: ['india'], currencies: ['inr'] }])).ok).toBe(false);
    expect(parseRuleset(withTable([{ names: [], currencies: ['INR'] }])).ok).toBe(false);
    const twice = [...ok, { names: ['india'], currencies: ['USD'] }];
    expect(parseRuleset(withTable(twice)).ok).toBe(false);
  });

  it('keeps the homoglyph table in data, and validates it', () => {
    expect(RULESET.homoglyphs['\u0430']).toBe('a');
    expect(RULESET.homoglyphs['0']).toBe('o');
    const withTable = (table: unknown): Record<string, unknown> => ({
      ...source(),
      homoglyphs: table,
    });
    expect(parseRuleset(withTable({ '\u0430': 'a' })).ok).toBe(true);
    expect(parseRuleset(withTable({})).ok).toBe(true);
    expect(parseRuleset(withTable({ ab: 'a' })).ok).toBe(false);
    expect(parseRuleset(withTable({ '\u0430': 'A' })).ok).toBe(false);
    expect(parseRuleset(withTable({ '\u0430': 'ab' })).ok).toBe(false);
    expect(parseRuleset(withTable({ a: 'a' })).ok).toBe(false);
  });

  it('has unique signal ids, valid weights and a note on each', () => {
    const ids = RULESET.signals.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of RULESET.signals) {
      expect(s.weight).toBeGreaterThanOrEqual(0);
      expect(s.weight).toBeLessThanOrEqual(1);
      expect(s.falsePositiveNote.length).toBeGreaterThan(9);
      expect(RULE_IDS).toContain(s.ruleId);
    }
  });

  it('has English and Hindi lists for every list name', () => {
    for (const name of LIST_NAMES) {
      for (const lang of LANGUAGES) {
        expect(RULESET.lists[name]?.[lang]?.phrases.length, `${name}/${lang}`).toBeGreaterThan(0);
      }
    }
  });

  it('includes the Devanagari list as real Devanagari', () => {
    const hindi = RULESET.lists.payment_request?.hi?.phrases.join('') ?? '';
    expect(hindi).toMatch(/\p{Script=Devanagari}/u);
  });

  it('keeps the band edges and caps the brief asks for', () => {
    expect(RULESET.scoring).toEqual({
      llmFlagCap: 0.1,
      llmTotalCap: 0.25,
      mediumFrom: 0.25,
      highFrom: 0.55,
      criticalFrom: 0.8,
    });
  });

  it('has a catalog entry for every signal and no orphans', () => {
    const signalIds = RULESET.signals.map((s) => s.id).sort();
    const catalogIds = Object.keys(FLAG_CATALOG).sort();
    expect(catalogIds).toEqual(signalIds);
  });
});

describe('ruleset schema', () => {
  it.each([
    [
      'a duplicate signal id',
      (r: Record<string, unknown>) => {
        const signals = r.signals as { id: string }[];
        signals.push({ ...signals[0]! });
      },
    ],
    [
      'a weight above 1',
      (r: Record<string, unknown>) => {
        (r.signals as { weight: number }[])[0]!.weight = 1.5;
      },
    ],
    [
      'an unknown rule id',
      (r: Record<string, unknown>) => {
        (r.signals as { ruleId: string }[])[0]!.ruleId = 'nope';
      },
    ],
    [
      'a phrase that is not normalized',
      (r: Record<string, unknown>) => {
        const lists = r.lists as Record<string, { en: { phrases: string[] } }>;
        lists.payment_request!.en.phrases.push('Registration  Fee');
      },
    ],
    [
      'an unsafe pattern',
      (r: Record<string, unknown>) => {
        const lists = r.lists as Record<string, { en: { patterns: string[] } }>;
        lists.payment_request!.en.patterns.push('(a+)+b');
      },
    ],
    [
      'band edges that do not increase',
      (r: Record<string, unknown>) => {
        (r.scoring as { highFrom: number }).highFrom = 0.2;
      },
    ],
    [
      'an LLM flag cap above the total cap',
      (r: Record<string, unknown>) => {
        (r.scoring as { llmFlagCap: number }).llmFlagCap = 0.5;
      },
    ],
    [
      'a list with no English phrases',
      (r: Record<string, unknown>) => {
        const lists = r.lists as Record<string, { en: { phrases: string[] } }>;
        lists.injection!.en.phrases = [];
      },
    ],
    [
      'an unknown top-level key',
      (r: Record<string, unknown>) => {
        r.surprise = true;
      },
    ],
    [
      'a bad version',
      (r: Record<string, unknown>) => {
        r.version = 'v1';
      },
    ],
  ])('rejects %s', (_label, mutate) => {
    const bad = source();
    mutate(bad);
    const parsed = parseRuleset(bad);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error.length).toBeGreaterThan(0);
  });

  it('explains an unsafe pattern in the error', () => {
    const bad = source();
    const lists = bad.lists as Record<string, { en: { patterns: string[] } }>;
    lists.injection!.en.patterns.push('(a+)+b');
    const parsed = parseRuleset(bad);
    expect(!parsed.ok && parsed.error.join(' ')).toMatch(/unbounded repeat/);
  });
});

describe('regexProblems', () => {
  it.each([
    ['(a+)+b', /unbounded repeat/],
    ['a*', /unbounded repeat/],
    ['.*x', /unbounded repeat/],
    ['a{1,}', /open-ended/],
    ['(a|b){1,5}', /repeated group/],
    ['(?:ab{1,3}){1,3}', /repeated group/],
    ['(a)\\1', /back-references/],
    ['(?=a)b', /look-around/],
    ['a{1,200}', /repeat bound/],
    ['a{5,2}', /does not compile/],
    ['(', /does not compile/],
    ['a?', /empty string/],
    ['', /empty/],
    ['a'.repeat(201), /longer than/],
    ['a?b?c?d?e?f?g?h?i?j?z', /more than 8/],
  ])('rejects %j', (pattern, expected) => {
    expect(regexProblems(pattern).join('; ')).toMatch(expected);
  });

  it.each([
    '\\bfee\\b',
    '\\b(?:pay|send)\\b[a-z0-9 ,.₹$]{0,40}\\b(?:fee|charges)\\b',
    'colou?r',
    'x{2,5}y',
    '[a-z]{1,3}\\d{2}',
    '(?<name>ab)c',
    '\\bonly (?:\\d{1,2}|a few) seats\\b',
    'a{3}b',
    'ab{1,3}?c',
    '[\\]a]{1,2}z',
  ])('accepts %j', (pattern) => {
    expect(regexProblems(pattern)).toEqual([]);
  });
});

describe('every ruleset regex is linear-time safe', () => {
  const extras: Record<string, string> = {
    pay: 'pay '.repeat(25_000),
    check: 'check '.repeat(16_000),
    only: 'only 12 seats '.repeat(7_000),
    ignore: 'ignore '.repeat(14_000),
    send: 'send passport '.repeat(7_000),
  };
  const patterns = LIST_NAMES.flatMap((name) =>
    LANGUAGES.flatMap((lang) =>
      (RULESET.lists[name]?.[lang]?.patterns ?? []).map((p) => ({
        label: `${name}/${lang}: ${p}`,
        p,
      })),
    ),
  );

  it('has patterns to check', () => {
    expect(patterns.length).toBeGreaterThan(5);
  });

  it.each(patterns)('$label', ({ p }) => {
    const re = new RegExp(p, 'gu');
    for (const [name, input] of [...Object.entries(ADVERSARIAL), ...Object.entries(extras)]) {
      re.lastIndex = 0;
      let n = 0;
      while (re.exec(input) !== null && n++ < 10) {
        /* keep scanning for the first matches */
      }
      expect(n, name).toBeLessThanOrEqual(11);
      expect(regexProblems(p), name).toEqual([]);
    }
  });
});

describe('flag catalog wording', () => {
  const entries = Object.entries(FLAG_CATALOG);

  it.each(entries)('%s is calm, plain and short', (_id, plain) => {
    expect(verdictWordsIn(`${plain.saw} ${plain.matters}`)).toEqual([]);
    for (const text of [plain.saw, plain.matters, plain.todo]) {
      expect(text).not.toMatch(/\b[A-Z]{4,}\b/u);
      expect(text).not.toMatch(/!/u);
      expect(text.length).toBeLessThanOrEqual(220);
    }
    expect(gradeLevel(`${plain.saw} ${plain.matters} ${plain.todo}`)).toBeLessThanOrEqual(9);
  });

  it('reads at about grade 8 on average', () => {
    const grades = entries.map(([, p]) => gradeLevel(`${p.saw} ${p.matters} ${p.todo}`));
    const mean = grades.reduce((a, b) => a + b, 0) / grades.length;
    expect(mean).toBeLessThanOrEqual(8);
  });

  it('only uses known placeholders', () => {
    for (const [, plain] of entries) {
      for (const text of [plain.saw, plain.matters, plain.todo]) {
        for (const m of text.matchAll(/\{([a-z]+)\}/gu)) expect(PLACEHOLDERS).toContain(m[1]);
      }
    }
  });

  it('fills placeholders and rejects unknown signals', () => {
    expect(plainFor('lookalike_domain', { domain: 'acme.test' }).saw).toContain('acme.test');
    expect(plainFor('lookalike_domain', { domain: 'acme.test' }).todo).toContain('acme.test');
    expect(plainFor('payment_demand').saw).toBe('The letter asks you to pay money.');
    expect(() => plainFor('nope')).toThrow(/No wording/);
  });
});

describe('renderRulesDoc', () => {
  const doc = renderRulesDoc(RULESET);

  it('lists every signal with its weight', () => {
    for (const s of RULESET.signals) expect(doc).toContain(`\`${s.id}\``);
    expect(doc).toContain('Ruleset version: **2026.11.6**');
  });

  it('says that synthetic calibration proves consistency, not accuracy', () => {
    expect(doc).toMatch(/consistent with themselves/);
    expect(doc).toMatch(/does not show how accurate/);
  });

  it('is deterministic', () => {
    expect(renderRulesDoc(RULESET)).toBe(doc);
  });

  it('never claims to detect fake letters', () => {
    expect(doc).not.toMatch(/detects? (?:fake|forged)/iu);
  });
});
