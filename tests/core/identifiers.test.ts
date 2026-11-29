import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  displayDomain,
  emailAddress,
  extractIdentifiers,
  hashIdentifier,
  hashIdentifierWithKid,
  identifierHash,
  lookupDigests,
  maskEmail,
  maskPhone,
  normalizeIdentifier,
  senderDomainOf,
  validatePepperSet,
  type PepperSet,
} from '../../src/core/index.js';
import { normalizeText } from '../../src/core/text/index.js';
import { runOnAdversarial } from './helpers/adversarial.js';

const findFull = (text: string, fields = {}) =>
  extractIdentifiers(normalizeText(text).text, fields);
const find = (text: string, fields = {}) =>
  findFull(text, fields).map(({ kind, value }) => ({ kind, value }));

describe('extractIdentifiers', () => {
  it('finds emails, phones and sites in the text', () => {
    const found = find(
      'Write to hr@acme.test, call +91 90000 00000 or visit https://jobs.acme.test/apply.',
    );
    expect(found).toEqual([
      { kind: 'email', value: 'hr@acme.test' },
      { kind: 'phone', value: '919000000000' },
      { kind: 'domain', value: 'acme.test' },
    ]);
  });

  it('keeps where each identifier was found and the words as written', () => {
    const found = findFull('Call +91 90000 00000 or write to hr@acme.test', {
      senderEmail: 'Hiring <HR@Acme.test>',
    });
    expect(found).toEqual([
      { kind: 'email', value: 'hr@acme.test', field: 'senderEmail', quote: 'hr@acme.test' },
      { kind: 'phone', value: '919000000000', field: 'text', quote: '+91 90000 00000' },
    ]);
  });

  it('does not mistake dates for phone numbers', () => {
    expect(find('Joining on 2026-04-01 and 02/03/2026 sharp.')).toEqual([]);
  });

  it('reads the extracted fields too', () => {
    const found = find('x', {
      senderEmail: 'Hiring <HR@Acme.Test>',
      phones: ['+91 90000 00000', '12'],
      urls: ['https://bit.ly/x'],
      companyWebsite: 'www.acme.test',
      paymentInstructions: ['UPI: pay@bank'],
      registrationNumber: 'U12345',
    });
    expect(found).toEqual(
      expect.arrayContaining([
        { kind: 'email', value: 'hr@acme.test' },
        { kind: 'phone', value: '919000000000' },
        { kind: 'domain', value: 'bit.ly' },
        { kind: 'domain', value: 'acme.test' },
        { kind: 'payment', value: 'upi: pay@bank' },
        { kind: 'registration', value: 'u12345' },
      ]),
    );
    expect(found.some((i) => i.kind === 'phone' && i.value === '12')).toBe(false);
  });

  it('leaves out the candidate’s own email', () => {
    const found = find('Sent to asha@example.org by hr@acme.test', {
      candidateEmail: 'Asha@Example.org',
    });
    expect(found).toEqual([{ kind: 'email', value: 'hr@acme.test' }]);
  });

  it('keeps IP hosts as they are and ignores unparsable links', () => {
    expect(find('see http://192.0.2.7/x')).toEqual([{ kind: 'domain', value: '192.0.2.7' }]);
    expect(find('see http://exa mple')).toEqual([]);
  });

  it('removes repeats and caps the list', () => {
    expect(find('a@b.test a@b.test')).toHaveLength(1);
    const many = Array.from({ length: 300 }, (_, i) => `u${i}@b.test`).join(' ');
    expect(find(many)).toHaveLength(100);
  });

  it('finishes on adversarial input', () => {
    runOnAdversarial((s) => find(s));
  });
});

describe('identifier helpers', () => {
  it('hashes by kind and pepper', () => {
    const a = identifierHash('p', 'email', 'x@y.test');
    expect(identifierHash('p', 'email', 'x@y.test')).toBe(a);
    expect(identifierHash('p', 'phone', 'x@y.test')).not.toBe(a);
    expect(identifierHash('q', 'email', 'x@y.test')).not.toBe(a);
  });

  it('reads an address from display form', () => {
    expect(emailAddress('  Hiring <HR@Acme.test> ')).toBe('hr@acme.test');
    expect(emailAddress('plain@acme.test')).toBe('plain@acme.test');
  });

  it('finds the sender’s registrable domain', () => {
    expect(senderDomainOf('hr@mail.acme.test')).toBe('acme.test');
    expect(senderDomainOf(undefined)).toBeNull();
    expect(senderDomainOf('nonsense')).toBeNull();
  });
});

// Helper to build a valid 15-char GSTIN with computed check digit.
function makeGstin(prefix14: string): string {
  const alpha = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const prod = alpha.indexOf(prefix14.charAt(i)) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(prod / 36) + (prod % 36);
  }
  return prefix14 + alpha.charAt((36 - (sum % 36)) % 36);
}

describe('normalizeIdentifier', () => {
  it('normalizes emails with NFKC, trim, lowercase and punycode without dot/plus tricks', () => {
    expect(normalizeIdentifier('email', '  Alice.Smith+jobs@Bücher.test  ')).toEqual({
      ok: true,
      value: { kind: 'email', normalized: 'alice.smith+jobs@xn--bcher-kva.test' },
    });
    expect(normalizeIdentifier('email', 'user@gmail.com').ok).toBe(true);
    expect(normalizeIdentifier('email', '').ok).toBe(false);
    expect(normalizeIdentifier('email', `${'a'.repeat(250)}@acme.test`).ok).toBe(false);
    expect(normalizeIdentifier('email', 'hr@127.0.0.1').ok).toBe(false);
    expect(normalizeIdentifier('email', 'hr@localhost').ok).toBe(false);
    expect(normalizeIdentifier('email', 'no-at-sign').ok).toBe(false);
    expect(normalizeIdentifier('email', 'bad user@acme.test').ok).toBe(false);
    expect(normalizeIdentifier('email', `${'a'.repeat(65)}@acme.test`).ok).toBe(false);
    expect(normalizeIdentifier('email', 'a@').ok).toBe(false);
    expect(normalizeIdentifier('email', 'a@b..c').ok).toBe(false);
  });

  it('normalizes Indian phones by default and international E.164 with leading +', () => {
    for (const raw of ['9876543210', '+91 98765-43210', '0091 98765 43210', '91-9876543210']) {
      expect(normalizeIdentifier('phone', raw), raw).toEqual({
        ok: true,
        value: { kind: 'phone', normalized: '+919876543210' },
      });
    }
    expect(normalizeIdentifier('phone', '+1 415-555-0199')).toEqual({
      ok: true,
      value: { kind: 'phone', normalized: '+14155550199' },
    });
    for (const bad of ['', '5123456789', '14155550199', '+915123456789', '+123', '+012345678']) {
      expect(normalizeIdentifier('phone', bad).ok, bad).toBe(false);
    }
  });

  it('normalizes domains and urls with tldts, punycode, www stripping and rejects IP/localhost', () => {
    expect(normalizeIdentifier('domain', 'WWW.Bücher.test')).toEqual({
      ok: true,
      value: { kind: 'domain', normalized: 'xn--bcher-kva.test' },
    });
    expect(normalizeIdentifier('url', 'https://www.jobs.acme.co.uk/apply?ref=1')).toEqual({
      ok: true,
      value: { kind: 'url', normalized: 'acme.co.uk' },
    });
    expect(displayDomain('hr.acme.test')).toEqual({ ok: true, value: 'acme.test' });
    for (const bad of ['192.0.2.1', 'localhost', '']) {
      expect(normalizeIdentifier('domain', bad).ok, bad).toBe(false);
      expect(normalizeIdentifier('url', `http://${bad}/x`).ok, bad).toBe(false);
    }
    expect(normalizeIdentifier('url', 'acme.test').ok).toBe(false);
    expect(normalizeIdentifier('domain', 'https://acme.test').ok).toBe(false);
    expect(normalizeIdentifier('domain', 'acme .test').ok).toBe(false);
    expect(normalizeIdentifier('url', 'https://user:pass@acme.test').ok).toBe(false);
    expect(normalizeIdentifier('company_name', '   ').ok).toBe(false);
    expect(normalizeIdentifier('cin', '').ok).toBe(false);
    expect(normalizeIdentifier('gstin', '').ok).toBe(false);
    expect(normalizeIdentifier('gstin', 'BAD').ok).toBe(false);
  });

  it('normalizes company names by NFKC, case-folding, punctuation collapse and suffix stripping', () => {
    expect(normalizeIdentifier('company_name', '  Acme   Technologies, Pvt. Ltd. ')).toEqual({
      ok: true,
      value: { kind: 'company_name', normalized: 'acme technologies' },
    });
    expect(normalizeIdentifier('company_name', 'Brightline Labs OPC Private Limited')).toEqual({
      ok: true,
      value: { kind: 'company_name', normalized: 'brightline labs' },
    });
    expect(normalizeIdentifier('company_name', 'Pvt Ltd').ok).toBe(false);
  });

  it('validates CIN and GSTIN formats and GSTIN checksum', () => {
    expect(normalizeIdentifier('cin', ' u72900pn2015ptc000101 ')).toEqual({
      ok: true,
      value: { kind: 'cin', normalized: 'U72900PN2015PTC000101' },
    });
    expect(normalizeIdentifier('cin', 'BAD-CIN').ok).toBe(false);

    const validGstin = makeGstin('27AABCU9603R1Z');
    expect(normalizeIdentifier('gstin', validGstin.toLowerCase())).toEqual({
      ok: true,
      value: { kind: 'gstin', normalized: validGstin },
    });
    const wrongCheck = validGstin.slice(0, 14) + (validGstin.endsWith('0') ? '1' : '0');
    const badCheck = normalizeIdentifier('gstin', wrongCheck);
    expect(badCheck.ok).toBe(false);
    if (!badCheck.ok) expect(badCheck.error.kind).toBe('invalid_checksum');
  });
});

describe('versioned peppers and keyed hashing', () => {
  const k1 = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
  const k2 = Buffer.from('fedcba9876543210fedcba9876543210').toString('base64url');
  const k3 = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
  const peppers: PepperSet = { activeKid: 'k2', keys: { k1, k2, k3 } };

  it('validates kids and >= 32-byte secrets', () => {
    expect(validatePepperSet(peppers).ok).toBe(true);
    expect(validatePepperSet({ activeKid: 'bad', keys: { bad: k1 } }).ok).toBe(false);
    expect(validatePepperSet({ activeKid: 'k1', keys: { k1, bad: k2 } }).ok).toBe(false);
    expect(validatePepperSet({ activeKid: 'k2', keys: { k1 } }).ok).toBe(false);
    expect(validatePepperSet({ activeKid: 'k1', keys: { k1: '' } }).ok).toBe(false);
    expect(validatePepperSet({ activeKid: 'k1', keys: { k1: 'not!base64' } }).ok).toBe(false);
    expect(validatePepperSet({ activeKid: 'k1', keys: { k1: 'short' } }).ok).toBe(false);
  });

  it('hashes with activeKid, returns all lookup digests, and rejects retired or invalid kids', () => {
    const hashed = hashIdentifier('email', 'hr@acme.test', peppers);
    expect(hashed.ok).toBe(true);
    if (!hashed.ok) return;
    expect(hashed.value.kid).toBe('k2');
    expect(hashed.value.digest).toMatch(/^[0-9a-f]{64}$/u);

    const lookups = lookupDigests('email', 'hr@acme.test', peppers);
    expect(lookups.ok).toBe(true);
    if (!lookups.ok) return;
    expect(lookups.value.map((d) => d.kid)).toEqual(['k1', 'k2', 'k3']);
    expect(lookups.value.find((d) => d.kid === 'k2')?.digest).toBe(hashed.value.digest);

    // Domain separation between identifier kinds:
    const phoneHash = hashIdentifier('phone', 'hr@acme.test', peppers);
    expect(phoneHash.ok && phoneHash.value.digest).not.toBe(hashed.value.digest);

    // Retired kid gives explicit pepper_retired error:
    const retired = hashIdentifierWithKid('email', 'hr@acme.test', 'k99', peppers);
    expect(retired.ok).toBe(false);
    if (!retired.ok) expect(retired.error.kind).toBe('pepper_retired');

    expect(hashIdentifierWithKid('email', 'hr@acme.test', 'bad', peppers).ok).toBe(false);
    expect(hashIdentifierWithKid('email', 'hr@acme.test', 'k1', { activeKid: 'bad', keys: {} }).ok).toBe(false);
    expect(hashIdentifier('email', 'hr@acme.test', { activeKid: 'bad', keys: {} }).ok).toBe(false);
    expect(lookupDigests('email', 'hr@acme.test', { activeKid: 'bad', keys: {} }).ok).toBe(false);
  });
});

describe('masking (unit and property tests)', () => {
  it('masks emails and phones with bounded prefix/suffix disclosure', () => {
    expect(maskEmail('asha@acme.test')).toBe('as***@acme.test');
    expect(maskEmail('ab@acme.test')).toBe('***@acme.test');
    expect(maskPhone('+91 98765 43210')).toBe('+9*********10');
    expect(maskPhone('1234')).toBe('****');
  });

  it('property: maskEmail reveals at most 2 chars of local part and never the full local part when > 2 chars', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z0-9]{1,20}$/u),
        fc.constantFrom('acme.test', 'example.org'),
        (local, domain) => {
          const masked = maskEmail(`${local}@${domain}`);
          const [maskedLocal] = masked.split('@');
          const prefix = (maskedLocal ?? '').replace(/\*/gu, '');
          expect(prefix.length).toBeLessThanOrEqual(2);
          expect(maskedLocal).toContain('***');
          if (local.length > 2) expect(prefix.length).toBeLessThan(local.length);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('property: maskPhone never reveals more than first 2 chars and last 2 digits', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[6-9][0-9]{9}$/u), (num) => {
        const masked = maskPhone(num);
        const visible = masked.replace(/\*/gu, '');
        expect(visible.length).toBeLessThanOrEqual(4);
        expect(masked).toContain('****');
        expect(masked.endsWith(num.slice(-2))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
