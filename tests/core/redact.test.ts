import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isValidLuhn, isValidVerhoeff, redactSensitive } from '../../src/core/index.js';

function withVerhoeffDigit(prefix11: string): string {
  for (let d = 0; d <= 9; d++) {
    const candidate = `${prefix11}${d}`;
    if (isValidVerhoeff(candidate)) return candidate;
  }
  throw new Error('unreachable');
}

function withLuhnDigit(prefix: string): string {
  for (let d = 0; d <= 9; d++) {
    const candidate = `${prefix}${d}`;
    if (isValidLuhn(candidate)) return candidate;
  }
  throw new Error('unreachable');
}

describe('redactSensitive', () => {
  it('redacts Verhoeff-valid Aadhaar, PAN, Luhn-valid card, bank account and OTP', () => {
    const aadhaar = withVerhoeffDigit('23456789012');
    const card = withLuhnDigit('411111111111111');
    const input = [
      `Aadhaar: ${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8, 12)}.`,
      'PAN: ABCDE1234F.',
      `Card: ${card}.`,
      'Bank account number: 001122334455.',
      'Your OTP is 482910 and 991122 is your OTP.',
    ].join(' ');
    const res = redactSensitive(input);
    expect(res.text).toBe(
      'Aadhaar: [REDACTED:aadhaar]. PAN: [REDACTED:pan]. Card: [REDACTED:card]. Bank account number: [REDACTED:bank_account]. Your OTP is [REDACTED:otp] and [REDACTED:otp] is your OTP.',
    );
    expect(res.counts).toEqual({
      aadhaar: 1,
      pan: 1,
      card: 1,
      bank_account: 1,
      otp: 2,
      phone: 0,
      email: 0,
    });
  });

  it('ignores 12-digit numbers that fail Verhoeff, 16-digit numbers that fail Luhn, and wrong lengths', () => {
    expect(isValidVerhoeff('123')).toBe(false);
    expect(isValidLuhn('123')).toBe(false);
    const validAadhaar = withVerhoeffDigit('23456789012');
    const badLast = (Number(validAadhaar.slice(-1)) + 1) % 10;
    const badAadhaar = `${validAadhaar.slice(0, 11)}${badLast}`;

    const validCard = withLuhnDigit('411111111111111');
    const badCardLast = (Number(validCard.slice(-1)) + 1) % 10;
    const badCard = `${validCard.slice(0, 15)}${badCardLast}`;

    const text = `Ref ${badAadhaar} and ref ${badCard}.`;
    expect(redactSensitive(text).text).toBe(text);
  });

  it('optionally redacts emails and phones when requested', () => {
    const text = 'Contact hr@acme.test or +91 98765 43210 on 2026-04-01. Ref 1234-5678-90.';
    expect(redactSensitive(text).text).toBe(text);
    const full = redactSensitive(text, { emails: true, phones: true });
    expect(full.text).toBe(
      'Contact [REDACTED:email] or [REDACTED:phone] on 2026-04-01. Ref [REDACTED:phone].',
    );
    expect(full.counts.email).toBe(1);
    expect(full.counts.phone).toBe(2);
  });

  it('is idempotent', () => {
    const aadhaar = withVerhoeffDigit('45678901234');
    const card = withLuhnDigit('550000000000000');
    const sample = `PAN ABCDE1234F, Aadhaar ${aadhaar}, Card ${card}, OTP 554433, Account 123456789012, hr@acme.test, +91 9876543210`;
    const first = redactSensitive(sample, { emails: true, phones: true });
    const second = redactSensitive(first.text, { emails: true, phones: true });
    expect(second.text).toBe(first.text);
    expect(Object.values(second.counts).every((c) => c === 0)).toBe(true);
  });

  it('property: redacted output never contains a valid Aadhaar, PAN or Luhn-valid card', () => {
    const panGen = fc
      .tuple(
        fc.stringMatching(/^[A-Z]{5}$/u),
        fc.stringMatching(/^[0-9]{4}$/u),
        fc.stringMatching(/^[A-Z]$/u),
      )
      .map(([a, b, c]) => `${a}${b}${c}`);
    const aadhaarGen = fc.stringMatching(/^[2-9][0-9]{10}$/u).map(withVerhoeffDigit);
    const cardGen = fc.stringMatching(/^[45][0-9]{14}$/u).map(withLuhnDigit);

    fc.assert(
      fc.property(panGen, aadhaarGen, cardGen, (pan, aadhaar, card) => {
        const out = redactSensitive(`IDs: ${pan}, ${aadhaar}, ${card}`).text;
        expect(out).not.toMatch(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/u);
        const digitRuns = out.match(/\d{12,19}/gu) ?? [];
        for (const run of digitRuns) {
          if (run.length === 12) expect(isValidVerhoeff(run)).toBe(false);
          else expect(isValidLuhn(run)).toBe(false);
        }
      }),
      { numRuns: 200 },
    );
  });
});
