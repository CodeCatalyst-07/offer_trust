import { REDACTION_KINDS, type RedactionKind } from '../shared/index.js';

export interface RedactOptions {
  readonly phones?: boolean;
  readonly emails?: boolean;
}

export interface RedactResult {
  readonly text: string;
  readonly counts: Readonly<Record<RedactionKind, number>>;
}

// Verhoeff multiplication table (d), permutation table (p), and inverse table (inv) for Aadhaar validation.
const VERHOEFF_D: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** True when a 12-digit string passes the Verhoeff checksum used by Indian Aadhaar numbers. */
export function isValidVerhoeff(digits: string): boolean {
  if (!/^\d{12}$/u.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const digit = digits.charCodeAt(digits.length - 1 - i) - 48;
    c = VERHOEFF_D[c]?.[VERHOEFF_P[i % 8]?.[digit] ?? 0] ?? 1;
  }
  return c === 0;
}

/** True when a 13-to-19-digit string passes the Luhn payment-card checksum. */
export function isValidLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/u.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const TOKEN = (kind: RedactionKind): string => `[REDACTED:${kind}]`;

const emptyCounts = (): Record<RedactionKind, number> => {
  const counts = {} as Record<RedactionKind, number>;
  for (const kind of REDACTION_KINDS) counts[kind] = 0;
  return counts;
};

const AADHAAR_RE = /(?<![0-9])\d{4}(?:[ -]?\d{4}){2}(?![0-9])/gu;
const CARD_RE = /(?<![0-9])\d(?:[ -]?\d){12,18}(?![0-9])/gu;
const PAN_RE = /(?<![A-Za-z0-9])[A-Za-z]{5}[0-9]{4}[A-Za-z](?![A-Za-z0-9])/gu;
const OTP_AFTER_RE =
  /((?:\b(?:otp|one[- ]time password|verification code)\b|ओटीपी)[^\n.]{0,30}?)\b(\d{4,8})\b/giu;
const OTP_BEFORE_RE =
  /\b(\d{4,8})\b([^\n.]{0,20}?\b(?:is your|is the)?\s*(?:otp|one[- ]time password)\b)/giu;
const BANK_ACCT_RE =
  /((?:\b(?:bank\s+account|account\s+(?:no\.?|number|#)|acct\.?|a\/c|iban)\b|खाता(?:\s+संख्या)?)[^\n.]{0,35}?)\b(\d{9,18})\b/giu;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gu;
const PHONE_RE = /(?<![0-9A-Za-z])(?:\+?\d{1,3}[ -]?)?(?:\d[ -]?){9,12}\d(?![0-9A-Za-z])/gu;

/**
 * Redacts Aadhaar (Verhoeff-validated), PAN, payment cards (Luhn-validated), bank-account
 * numbers near account keywords, OTPs near OTP keywords, and optionally emails and phones.
 * Idempotent: running twice leaves the text unchanged with zero counts on the second pass.
 */
export function redactSensitive(input: string, options: RedactOptions = {}): RedactResult {
  const counts = emptyCounts();
  let text = input;

  text = text.replace(CARD_RE, (match) => {
    const digits = match.replace(/\D/gu, '');
    if (!isValidLuhn(digits)) return match;
    counts.card++;
    return TOKEN('card');
  });

  text = text.replace(AADHAAR_RE, (match) => {
    const digits = match.replace(/\D/gu, '');
    if (!isValidVerhoeff(digits)) return match;
    counts.aadhaar++;
    return TOKEN('aadhaar');
  });

  text = text.replace(PAN_RE, () => {
    counts.pan++;
    return TOKEN('pan');
  });

  text = text.replace(OTP_AFTER_RE, (_full, prefix: string) => {
    counts.otp++;
    return `${prefix}${TOKEN('otp')}`;
  });
  text = text.replace(OTP_BEFORE_RE, (_full, _digits: string, suffix: string) => {
    counts.otp++;
    return `${TOKEN('otp')}${suffix}`;
  });

  text = text.replace(BANK_ACCT_RE, (_full, prefix: string) => {
    counts.bank_account++;
    return `${prefix}${TOKEN('bank_account')}`;
  });

  if (options.emails === true) {
    text = text.replace(EMAIL_RE, () => {
      counts.email++;
      return TOKEN('email');
    });
  }

  if (options.phones === true) {
    text = text.replace(PHONE_RE, (match) => {
      const digits = match.replace(/\D/gu, '');
      if (digits.length < 10 || digits.length > 15) return match;
      counts.phone++;
      return TOKEN('phone');
    });
  }

  return { text, counts };
}
