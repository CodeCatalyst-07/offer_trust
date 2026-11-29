import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ALPHABET,
  formatIssuerCode,
  generateIssuerCode,
  hashIssuerCode,
  normalizeIssuerCode,
  validateIssuerCode,
} from '../../src/core/issuer-code/index.js';
import {
  VALID_ISSUER_CODES,
  withBadCheckCharacter,
} from '../../scripts/lib/fixtures/issuer-codes.js';
import { expectFastOnAdversarial } from './helpers/adversarial.js';
import { seededRandom } from './helpers/random.js';

describe('alphabet', () => {
  it('has 31 characters and none of 0, O, 1, I, L', () => {
    expect(ALPHABET).toHaveLength(31);
    expect(new Set(ALPHABET).size).toBe(31);
    for (const bad of ['0', 'O', '1', 'I', 'L']) expect(ALPHABET).not.toContain(bad);
  });

  it('formats in groups of four', () => {
    expect(formatIssuerCode('ABCDEFGHJKMNPQRS')).toBe('ABCD-EFGH-JKMN-PQRS');
  });
});

describe('generateIssuerCode', () => {
  it('makes a grouped 16 character code from the alphabet', () => {
    const code = generateIssuerCode(seededRandom(1));
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){3}$/);
  });

  it('is deterministic for a given random source', () => {
    expect(generateIssuerCode(seededRandom(7))).toBe(generateIssuerCode(seededRandom(7)));
  });

  it('skips biased bytes (>= 248) and uses unbiased ones', () => {
    const stream = [
      ...Array.from({ length: 10 }, () => 255),
      ...Array.from({ length: 22 }, (_, i) => i),
    ];
    let call = 0;
    const code = generateIssuerCode(() => {
      call++;
      return call === 1 ? Uint8Array.from(stream) : new Uint8Array(32);
    });
    expect(code.replaceAll('-', '').slice(0, 5)).toBe('23456');
  });

  it('maps bytes evenly onto the alphabet (no modulo bias)', () => {
    const counts = new Map<string, number>();
    for (let byte = 0; byte < 248; byte++) {
      const ch = ALPHABET.charAt(byte % 31);
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    expect(new Set(counts.values())).toEqual(new Set([8]));
  });

  it('fails loudly when the random source gives no usable bytes', () => {
    expect(() => generateIssuerCode(() => new Uint8Array(32).fill(255))).toThrow(/no usable bytes/);
  });
});

describe('normalizeIssuerCode', () => {
  it('folds case, spaces, hyphens, dots, underscores and Unicode dashes', () => {
    expect(normalizeIssuerCode(' ab-cd\u2013ef . gh_jk ')).toBe('ABCDEFGHJK');
    expect(normalizeIssuerCode('ａｂ－ｃｄ')).toBe('ABCD');
  });

  it('maps the usual look-alikes the way people read them', () => {
    expect(normalizeIssuerCode('OIl')).toBe('011');
  });

  it('caps very long input', () => {
    expect(normalizeIssuerCode('A'.repeat(10_000))).toHaveLength(64);
  });
});

describe('validateIssuerCode', () => {
  it.each(VALID_ISSUER_CODES)('accepts the fixture code %s', (code) => {
    expect(validateIssuerCode(code)).toEqual({ ok: true, value: code.replaceAll('-', '') });
  });

  it('accepts noisy input', () => {
    const code = VALID_ISSUER_CODES[0];
    expect(validateIssuerCode(` ${code.toLowerCase().replaceAll('-', ' ')} `).ok).toBe(true);
  });

  it('reports a bad checksum as misread, never forged', () => {
    const result = validateIssuerCode(withBadCheckCharacter(VALID_ISSUER_CODES[1]));
    expect(result).toEqual({ ok: false, error: { kind: 'misread', reason: 'checksum' } });
  });

  it('reports characters outside the alphabet as misread with a position', () => {
    for (const [typed, position] of [
      ['0HBH-6KRQ-KAR7-MPJT', 0],
      ['XHBH-6KRQ-KAR7-MPJO', 15],
      ['XHBH-1KRQ-KAR7-MPJT', 4],
      ['XHBH-6KRQ-KARL-MPJT', 11],
    ] as const) {
      const result = validateIssuerCode(typed);
      expect(result).toEqual({
        ok: false,
        error: { kind: 'misread', reason: 'bad_character', position },
      });
    }
  });

  it('reports the wrong length and foreign characters as malformed', () => {
    expect(validateIssuerCode('ABC')).toEqual({
      ok: false,
      error: { kind: 'malformed', reason: 'length' },
    });
    expect(validateIssuerCode('')).toEqual({
      ok: false,
      error: { kind: 'malformed', reason: 'length' },
    });
    const foreign = validateIssuerCode('XHBH-6KRQ-KAR7-MPJ#');
    expect(foreign).toEqual({
      ok: false,
      error: { kind: 'malformed', reason: 'characters', position: 15 },
    });
  });

  it('detects every adjacent swap that changes the code', () => {
    const compact = VALID_ISSUER_CODES[2].replaceAll('-', '');
    for (let i = 0; i < compact.length - 1; i++) {
      if (compact[i] === compact[i + 1]) continue;
      const swapped = `${compact.slice(0, i)}${compact.charAt(i + 1)}${compact.charAt(i)}${compact.slice(i + 2)}`;
      expect(validateIssuerCode(swapped).ok, `swap at ${i}`).toBe(false);
    }
  });

  it('detects every single-character substitution', () => {
    const compact = VALID_ISSUER_CODES[3].replaceAll('-', '');
    for (let i = 0; i < compact.length; i++) {
      for (const ch of ALPHABET) {
        if (ch === compact[i]) continue;
        const changed = compact.slice(0, i) + ch + compact.slice(i + 1);
        expect(validateIssuerCode(changed).ok, `${i}${ch}`).toBe(false);
      }
    }
  });

  it('is fast on adversarial input', () => {
    expectFastOnAdversarial((s) => validateIssuerCode(s));
  });
});

describe('hashIssuerCode', () => {
  const code = VALID_ISSUER_CODES[0];

  it('is stable across formatting and depends on the pepper', () => {
    const a = hashIssuerCode(code, 'pepper-one');
    expect(hashIssuerCode(code.toLowerCase().replaceAll('-', ' '), 'pepper-one')).toBe(a);
    expect(hashIssuerCode(code, 'pepper-two')).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses an empty pepper', () => {
    expect(() => hashIssuerCode(code, '')).toThrow(/pepper/);
  });
});

describe('issuer code properties', () => {
  it('round-trips: generate, add noise, validate, hash is stable', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.constantFrom(' ', '-', '  ', '\u2013', '.'),
        fc.boolean(),
        (seed, sep, lower) => {
          const code = generateIssuerCode(seededRandom(seed));
          const compact = code.replaceAll('-', '');
          const noisy = (lower ? compact.toLowerCase() : compact).replace(/(.{4})/gu, `$1${sep}`);
          const result = validateIssuerCode(noisy);
          expect(result).toEqual({ ok: true, value: compact });
          expect(hashIssuerCode(noisy, 'p')).toBe(hashIssuerCode(code, 'p'));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('any single substitution of a generated code is misread (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 0, max: 15 }),
        fc.integer({ min: 1, max: 30 }),
        (seed, index, shift) => {
          const compact = generateIssuerCode(seededRandom(seed)).replaceAll('-', '');
          const original = ALPHABET.indexOf(compact.charAt(index));
          const replacement = ALPHABET.charAt((original + shift) % 31);
          const changed = compact.slice(0, index) + replacement + compact.slice(index + 1);
          const result = validateIssuerCode(changed);
          expect(result.ok).toBe(false);
          if (!result.ok) expect(result.error.kind).toBe('misread');
        },
      ),
      { numRuns: 200 },
    );
  });
});
