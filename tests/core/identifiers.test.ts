import { describe, expect, it } from 'vitest';
import {
  emailAddress,
  extractIdentifiers,
  identifierHash,
  senderDomainOf,
} from '../../src/core/identifiers.js';
import { normalizeText } from '../../src/core/text/index.js';
import { expectFastOnAdversarial } from './helpers/adversarial.js';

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

  it('is fast on adversarial input', () => {
    expectFastOnAdversarial((s) => find(s));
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
