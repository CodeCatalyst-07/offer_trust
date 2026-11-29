// Token classifiers for skeletonize. Everything here is a bounded scan or an unambiguous
// pattern run over a single token, so cost stays linear in the input length.

/** Tokens longer than this are left alone. No real name, date or amount is this long. */
export const MAX_TOKEN = 200;

const MONTHS = new Set([
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
  'jan',
  'feb',
  'mar',
  'apr',
  'jun',
  'jul',
  'aug',
  'sep',
  'sept',
  'oct',
  'nov',
  'dec',
]);
const WEEKDAYS = new Set([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  'mon',
  'tue',
  'tues',
  'wed',
  'thu',
  'thur',
  'thurs',
  'fri',
  'sat',
  'sun',
]);
export const CURRENCY_WORDS = new Set([
  'inr',
  'usd',
  'eur',
  'gbp',
  'aed',
  'cad',
  'aud',
  'rs',
  'rs.',
]);

const LEAD = '([{"\'';
const TRAIL = ',.;:!?)]}"\'';

export interface Piece {
  readonly lead: string;
  readonly core: string;
  readonly trail: string;
}

/** Splits surrounding punctuation off a token. */
export function splitPunct(token: string): Piece {
  let a = 0;
  let b = token.length;
  while (a < b && LEAD.includes(token.charAt(a))) a++;
  while (b > a && TRAIL.includes(token.charAt(b - 1))) b--;
  return { lead: token.slice(0, a), core: token.slice(a, b), trail: token.slice(b) };
}

const isDigit = (ch: string): boolean => ch >= '0' && ch <= '9';
const countDigits = (s: string): number => {
  let n = 0;
  for (let i = 0; i < s.length; i++) if (isDigit(s.charAt(i))) n++;
  return n;
};
const allOf = (s: string, ok: (ch: string) => boolean): boolean => {
  for (let i = 0; i < s.length; i++) if (!ok(s.charAt(i))) return false;
  return s.length > 0;
};

export const isEmail = (c: string): boolean => {
  const at = c.indexOf('@');
  return at > 0 && c.indexOf('.', at + 2) > at + 1 && !c.includes('@', at + 1);
};

export function isUrl(c: string): boolean {
  if (c.startsWith('http://') || c.startsWith('https://') || c.startsWith('www.')) return true;
  if (c.includes('@') || !c.includes('.')) return false;
  const parts = c.split('/')[0]?.split('.') ?? [];
  const last = parts[parts.length - 1] ?? '';
  const labelOk = (p: string): boolean => allOf(p, (ch) => /[a-z0-9-]/.test(ch));
  return (
    parts.length >= 2 &&
    parts.every(labelOk) &&
    last.length >= 2 &&
    last.length <= 24 &&
    !isDigit(last.charAt(0)) &&
    allOf(last, (ch) => ch >= 'a' && ch <= 'z')
  );
}

const isDay = (c: string | undefined): boolean => {
  if (c === undefined) return false;
  const m = c.replace(/(st|nd|rd|th)$/, '');
  return m.length >= 1 && m.length <= 2 && allOf(m, isDigit);
};
const isYear = (c: string | undefined): boolean => c?.length === 4 && allOf(c, isDigit);

/** True for 2026-03-02 and 02/03/2026 style single tokens. */
function isNumericDate(c: string): boolean {
  if (c.length < 8 || c.length > 10) return false;
  return ['-', '/', '.'].some((sep) => {
    const parts = c.split(sep);
    return parts.length === 3 && parts.every((p) => allOf(p, isDigit));
  });
}

/** Number of tokens (from `i`) that form a date, or 0. `cores` are punctuation-free tokens. */
export function dateLength(cores: readonly string[], i: number): number {
  let j = i;
  if (WEEKDAYS.has(cores[j] ?? '')) j++;
  const t = cores[j];
  if (t === undefined) return 0;
  if (isNumericDate(t)) return j - i + 1;
  if (isDay(t) && MONTHS.has(cores[j + 1] ?? '')) return j + 2 + (isYear(cores[j + 2]) ? 1 : 0) - i;
  if (MONTHS.has(t) && (isDay(cores[j + 1]) || isYear(cores[j + 1]))) {
    let k = j + 1;
    if (isDay(cores[k])) k++;
    if (isYear(cores[k])) k++;
    return k - i;
  }
  return 0;
}

const phoneChar = (ch: string): boolean =>
  isDigit(ch) || ch === '+' || ch === '-' || ch === '(' || ch === ')';

/** Number of tokens (from `i`) that form a phone number, or 0. */
export function phoneLength(cores: readonly string[], i: number): number {
  let digits = 0;
  let n = 0;
  while (n < 4) {
    const c = cores[i + n];
    if (c === undefined || c.length > 20 || !allOf(c, phoneChar)) break;
    const d = countDigits(c);
    if (d === 0 || digits + d > 15) break;
    digits += d;
    n++;
  }
  return digits >= 8 ? n : 0;
}

const CURRENCY_PREFIXES = ['₹', '$', '€', '£', 'rs.', 'rs'];
const AMOUNT_SUFFIXES = ['/-', 'lpa', 'k', 'm'];

/** Classifies a number-like token as AMOUNT, ID or neither. */
export function numberKind(core: string): 'AMOUNT' | 'ID' | null {
  let body = core;
  let marked = false;
  for (const p of CURRENCY_PREFIXES) {
    if (body.startsWith(p) && body.length > p.length && isDigit(body.charAt(p.length))) {
      body = body.slice(p.length);
      marked = true;
      break;
    }
  }
  for (const s of AMOUNT_SUFFIXES) {
    if (
      body.endsWith(s) &&
      body.length > s.length &&
      isDigit(body.charAt(body.length - s.length - 1))
    ) {
      body = body.slice(0, body.length - s.length);
      marked = true;
      break;
    }
  }
  if (!isDigit(body.charAt(0)) || !allOf(body, (ch) => isDigit(ch) || ch === ',' || ch === '.'))
    return null;
  const digits = countDigits(body);
  if (marked) return 'AMOUNT';
  if (body.includes(',') && digits >= 4) return 'AMOUNT';
  if (!body.includes(',') && !body.includes('.') && digits >= 6) return 'ID';
  return digits >= 5 ? 'AMOUNT' : null;
}

/** An identifier: long, mixes digits with letters or separators (ref-2026-0042, ab12cd34). */
export function isIdentifier(c: string): boolean {
  if (c.length < 6 || countDigits(c) === 0) return false;
  return !allOf(c, (ch) => isDigit(ch) || ch === ',' || ch === '.');
}
