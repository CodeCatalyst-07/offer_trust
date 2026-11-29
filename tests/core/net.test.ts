import { describe, expect, it } from 'vitest';
import {
  boundedDistance,
  decodePunycode,
  findLookalike,
  isShortener,
  parseEmailHost,
  parseHost,
  toUnicodeHost,
  visualSkeleton,
  type ParsedHost,
} from '../../src/core/net/index.js';
import { RULESET } from '../../src/core/ruleset/index.js';
import { runOnAdversarial } from './helpers/adversarial.js';

function host(input: string): ParsedHost {
  const parsed = parseHost(input);
  if (!parsed.ok) throw new Error(`could not parse ${input}`);
  return parsed.value;
}

describe('parseHost', () => {
  it('splits reserved test domains with the public suffix list rules', () => {
    for (const [input, domain, suffix, label] of [
      ['https://hr.acme.test/jobs', 'acme.test', 'test', 'acme'],
      ['careers.globex.invalid', 'globex.invalid', 'invalid', 'globex'],
      ['www.example.com', 'example.com', 'com', 'example'],
      ['mail.example.org', 'example.org', 'org', 'example'],
      ['http://shop.acme.co.uk', 'acme.co.uk', 'co.uk', 'acme'],
    ] as const) {
      const parsed = host(input);
      expect(parsed.registrableDomain).toBe(domain);
      expect(parsed.publicSuffix).toBe(suffix);
      expect(parsed.label).toBe(label);
    }
  });

  it('accepts bare domains and lowercases them', () => {
    expect(host('ACME.Test').hostname).toBe('acme.test');
  });

  it('finds IP hosts in every notation a browser accepts', () => {
    for (const input of [
      'http://192.0.2.7/x',
      'http://0x7f.1/',
      'http://2130706433/',
      'http://[2001:db8::1]/',
    ]) {
      const parsed = host(input);
      expect(parsed.isIp, input).toBe(true);
      expect(parsed.registrableDomain, input).toBeNull();
    }
  });

  it('detects punycode', () => {
    expect(host('http://xn--acm-9ua.test').isPunycode).toBe(true);
    expect(host('http://acme.test').isPunycode).toBe(false);
  });

  it('turns international names into punycode and back', () => {
    const parsed = host('http://acm\u0435.test/');
    expect(parsed.hostname).toMatch(/^xn--/);
    expect(parsed.isPunycode).toBe(true);
    expect(parsed.unicodeHostname).toBe('acm\u0435.test');
  });

  it('takes the host after user info, not before it', () => {
    const parsed = host('http://acme.test@evil.test/');
    expect(parsed.registrableDomain).toBe('evil.test');
    expect(parsed.hasUserInfo).toBe(true);
    expect(host('http://evil.test/').hasUserInfo).toBe(false);
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['http://', 'invalid'],
    ['http://exa mple.test', 'invalid'],
    ['a'.repeat(3000), 'too_long'],
  ])('returns an error for %j', (input, error) => {
    expect(parseHost(input)).toEqual({ ok: false, error });
  });

  it('reads the domain of an email address', () => {
    const parsed = parseEmailHost('Hiring <hr@mail.acme.test>');
    expect(parsed.ok && parsed.value.registrableDomain).toBe('acme.test');
    expect(parseEmailHost('no-at-sign').ok).toBe(false);
    expect(parseEmailHost('trailing@').ok).toBe(false);
  });

  it('knows link shorteners', () => {
    const shorteners = new Set(['bit.ly']);
    expect(isShortener(host('https://bit.ly/abc'), shorteners)).toBe(true);
    expect(isShortener(host('https://acme.test'), shorteners)).toBe(false);
    expect(isShortener(host('http://10.0.0.1'), shorteners)).toBe(false);
  });

  it('finishes on adversarial input', () => {
    runOnAdversarial((s) => {
      parseHost(s);
      parseEmailHost(s);
    });
  });
});

describe('punycode', () => {
  it('decodes known labels (RFC 3492 and IDN examples)', () => {
    expect(decodePunycode('mnchen-3ya')).toBe('münchen');
    expect(decodePunycode('bcher-kva')).toBe('bücher');
  });

  it('rejects malformed input', () => {
    expect(decodePunycode('é')).toBeNull();
    expect(decodePunycode('abc-!!')).toBeNull();
    expect(decodePunycode('a'.repeat(101))).toBeNull();
    expect(decodePunycode('9'.repeat(40))).toBeNull();
  });

  it('keeps labels it cannot decode', () => {
    expect(toUnicodeHost('xn--!!.test')).toBe('xn--!!.test');
    expect(toUnicodeHost('www.acme.test')).toBe('www.acme.test');
  });
});

describe('boundedDistance', () => {
  it('counts edits and adjacent swaps as one', () => {
    expect(boundedDistance('acme', 'acme', 2)).toBe(0);
    expect(boundedDistance('acme', 'acne', 2)).toBe(1);
    expect(boundedDistance('acme', 'acem', 2)).toBe(1);
    expect(boundedDistance('acme', 'acmee', 2)).toBe(1);
    expect(boundedDistance('', 'ab', 2)).toBe(2);
  });

  it('stops counting past the cap', () => {
    expect(boundedDistance('acme', 'globex', 1)).toBe(2);
    expect(boundedDistance('a'.repeat(70), 'a'.repeat(70), 1)).toBe(2);
  });
});

describe('visualSkeleton', () => {
  it('folds the usual tricks', () => {
    expect(visualSkeleton('acrne', RULESET.homoglyphs)).toBe('acme');
    expect(visualSkeleton('vvork', RULESET.homoglyphs)).toBe('work');
    expect(visualSkeleton('acm\u0435', RULESET.homoglyphs)).toBe('acme');
    expect(visualSkeleton('acm3', RULESET.homoglyphs)).toBe('acm3');
    expect(visualSkeleton('hire0ne', RULESET.homoglyphs)).toBe('hireone');
    expect(visualSkeleton('b1g', RULESET.homoglyphs)).toBe('blg');
  });
  it('folds the extra Cyrillic, Armenian and small-capital forms from the ruleset', () => {
    expect(visualSkeleton('\u0475ork', RULESET.homoglyphs)).toBe('vork');
    expect(visualSkeleton('\u0585ne', RULESET.homoglyphs)).toBe('one');
    expect(visualSkeleton('\u1d00cme', RULESET.homoglyphs)).toBe('acme');
    expect(visualSkeleton('acm\u0585', RULESET.homoglyphs)).toBe('acmo');
  });
  it('uses only the table it is given', () => {
    expect(visualSkeleton('acm\u0435', {})).toBe('acm\u0435');
    expect(visualSkeleton('acm3', { '3': 'e' })).toBe('acme');
  });
});

describe('findLookalike', () => {
  const verified = ['acme.test', 'https://www.initech.test'];

  it.each([
    ['acrne.test', 'homoglyph'],
    ['acm\u0435.test', 'homoglyph'],
    ['acme-careers.test', 'embedded'],
    ['careers-acme.test', 'embedded'],
    ['acme.example', 'tld_swap'],
  ])('flags %s as a %s look-alike of acme.test', (domain, technique) => {
    expect(findLookalike(host(domain), verified, RULESET.homoglyphs)).toEqual({
      verifiedDomain: 'acme.test',
      technique,
    });
  });

  it('flags one-edit typos of longer names', () => {
    const list = ['acmecorp.test'];
    expect(findLookalike(host('acmecrp.test'), list, RULESET.homoglyphs)?.technique).toBe('typo');
    expect(findLookalike(host('acmeocrp.test'), list, RULESET.homoglyphs)?.technique).toBe('typo');
    expect(findLookalike(host('acmecorpp.test'), list, RULESET.homoglyphs)?.technique).toBe('typo');
    expect(findLookalike(host('acmecxxp.test'), list, RULESET.homoglyphs)).toBeNull();
  });

  it('does not flag the verified domain, its subdomains or unrelated domains', () => {
    expect(findLookalike(host('acme.test'), verified, RULESET.homoglyphs)).toBeNull();
    expect(findLookalike(host('hr.acme.test'), verified, RULESET.homoglyphs)).toBeNull();
    expect(findLookalike(host('globex.test'), verified, RULESET.homoglyphs)).toBeNull();
    expect(findLookalike(host('initech.test'), verified, RULESET.homoglyphs)).toBeNull();
  });

  it('does not flag one-edit differences on short names', () => {
    expect(findLookalike(host('abc.test'), ['abd.test'], RULESET.homoglyphs)).toBeNull();
  });

  it('ignores IP hosts, bare suffixes and unparsable verified entries', () => {
    expect(findLookalike(host('http://192.0.2.1'), verified, RULESET.homoglyphs)).toBeNull();
    expect(findLookalike(host('http://localhost'), verified, RULESET.homoglyphs)).toBeNull();
    expect(findLookalike(host('acrne.test'), ['', 'not a domain'], RULESET.homoglyphs)).toBeNull();
  });
});
