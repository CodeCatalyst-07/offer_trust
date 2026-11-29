import type { EntityIdentifierKind, OfferFields, Result } from '../shared/index.js';
import { err, ok } from '../shared/index.js';
import { keyedHash } from './keyed-hash.js';
import { parseEmailHost, parseHost } from './net/host.js';
import { normalizeText } from './text/normalize.js';
import {
  MAX_TOKEN,
  dateLength,
  isEmail,
  isUrl,
  phoneLength,
  splitPunct,
} from './text/skeleton-tokens.js';

/** Things a letter or report can name: entity identifiers plus payment/registration markers. */
export type IdentifierKind = EntityIdentifierKind | 'payment' | 'registration';

export interface Identifier {
  readonly kind: IdentifierKind;
  /** Canonical form: lowercase email, digits/E.164 phone, registrable domain, etc. */
  readonly value: string;
  /** Where it was found: `text`, or the name of a field. */
  readonly field: string;
  /** The words as written there, for use as evidence. */
  readonly quote: string;
}

export type IdentifierErrorKind =
  | 'empty'
  | 'too_long'
  | 'invalid_format'
  | 'unsupported_host'
  | 'invalid_checksum';

export interface IdentifierError {
  readonly kind: IdentifierErrorKind;
  readonly field: EntityIdentifierKind;
  readonly message: string;
}

export interface NormalizedIdentifier {
  readonly kind: EntityIdentifierKind;
  readonly normalized: string;
}

const MAX_IDENTIFIERS = 100;
const MAX_EMAIL_CHARS = 254;
const MAX_LOCAL_CHARS = 64;
const LEGAL_SUFFIXES = new Set([
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'inc',
  'llc',
  'corp',
  'opc',
]);
const CIN_REGEX = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/u;
const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/u;
const GSTIN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const idErr = (
  field: EntityIdentifierKind,
  kind: IdentifierErrorKind,
  message: string,
): Result<NormalizedIdentifier, IdentifierError> => err({ kind, field, message });

function validGstinChecksum(gstin: string): boolean {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const code = GSTIN_ALPHABET.indexOf(gstin.charAt(i));
    if (code === -1) return false;
    const prod = code * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(prod / 36) + (prod % 36);
  }
  const expected = GSTIN_ALPHABET.charAt((36 - (sum % 36)) % 36);
  return gstin.charAt(14) === expected;
}

function normalizeEmail(raw: string): Result<NormalizedIdentifier, IdentifierError> {
  const cleaned = emailAddress(raw.normalize('NFKC'));
  if (cleaned.length === 0) return idErr('email', 'empty', 'Email address is empty.');
  if (cleaned.length > MAX_EMAIL_CHARS) {
    return idErr('email', 'too_long', 'Email address exceeds 254 characters.');
  }
  if (/\s/u.test(cleaned)) return idErr('email', 'invalid_format', 'Email cannot contain spaces.');
  const at = cleaned.indexOf('@');
  if (at < 1 || at !== cleaned.lastIndexOf('@') || at === cleaned.length - 1) {
    return idErr('email', 'invalid_format', 'Email address is malformed.');
  }
  const local = cleaned.slice(0, at);
  const domainPart = cleaned.slice(at + 1);
  if (local.length > MAX_LOCAL_CHARS || !/^[^\s@]+$/u.test(local)) {
    return idErr('email', 'invalid_format', 'Email local part is invalid.');
  }
  if (domainPart.includes('..')) {
    return idErr('email', 'invalid_format', 'Email domain is invalid.');
  }
  const parsed = parseHost(domainPart);
  if (!parsed.ok || parsed.value.hasUserInfo) {
    return idErr('email', 'invalid_format', 'Email domain is invalid.');
  }
  const { hostname, isIp, registrableDomain } = parsed.value;
  if (isIp || hostname === 'localhost' || hostname.endsWith('.localhost') || !registrableDomain) {
    return idErr('email', 'unsupported_host', 'Email domain must be a valid public domain.');
  }
  const normalized = `${local}@${hostname}`;
  if (normalized.length > MAX_EMAIL_CHARS) {
    return idErr('email', 'too_long', 'Normalized email exceeds 254 characters.');
  }
  return ok({ kind: 'email', normalized });
}

function normalizePhone(raw: string): Result<NormalizedIdentifier, IdentifierError> {
  const nfkc = raw.normalize('NFKC').trim();
  if (nfkc.length === 0) return idErr('phone', 'empty', 'Phone number is empty.');
  const compact = nfkc.replace(/[\s-]+/gu, '');
  if (!/^\+?\d+$/u.test(compact)) {
    return idErr('phone', 'invalid_format', 'Phone number contains invalid characters.');
  }
  if (compact.startsWith('+')) {
    const digits = compact.slice(1);
    if (digits.startsWith('91')) {
      const subscriber = digits.slice(2);
      if (/^[6-9]\d{9}$/u.test(subscriber)) return ok({ kind: 'phone', normalized: `+91${subscriber}` });
      return idErr('phone', 'invalid_format', 'Indian phone number must have 10 digits starting with 6-9.');
    }
    if (/^[1-9]\d{7,14}$/u.test(digits)) {
      return ok({ kind: 'phone', normalized: `+${digits}` });
    }
    return idErr('phone', 'invalid_format', 'International E.164 phone must have 8 to 15 digits.');
  }
  if (/^[6-9]\d{9}$/u.test(compact)) return ok({ kind: 'phone', normalized: `+91${compact}` });
  if (/^91[6-9]\d{9}$/u.test(compact)) return ok({ kind: 'phone', normalized: `+${compact}` });
  if (/^0091[6-9]\d{9}$/u.test(compact)) {
    return ok({ kind: 'phone', normalized: `+${compact.slice(2)}` });
  }
  return idErr('phone', 'invalid_format', 'Phone number is not a valid Indian or E.164 number.');
}

function normalizeDomainOrUrl(
  kind: 'domain' | 'url',
  raw: string,
): Result<NormalizedIdentifier, IdentifierError> {
  const nfkc = raw.normalize('NFKC').trim();
  if (nfkc.length === 0) return idErr(kind, 'empty', `${kind} is empty.`);
  if (/\s/u.test(nfkc) || nfkc.includes('..')) {
    return idErr(kind, 'invalid_format', `${kind} is malformed.`);
  }
  if (kind === 'url' && !/^https?:\/\//iu.test(nfkc)) {
    return idErr(kind, 'invalid_format', 'URL must start with http:// or https://.');
  }
  if (kind === 'domain' && /^[a-z][a-z0-9+.-]*:\/\//iu.test(nfkc)) {
    return idErr(kind, 'invalid_format', 'Domain must not include a URL scheme.');
  }
  const parsed = parseHost(nfkc);
  if (!parsed.ok || parsed.value.hasUserInfo) {
    return idErr(kind, 'invalid_format', `${kind} could not be parsed.`);
  }
  const { hostname, isIp, registrableDomain } = parsed.value;
  if (isIp || hostname === 'localhost' || hostname.endsWith('.localhost') || !registrableDomain) {
    return idErr(kind, 'unsupported_host', 'IP hosts and localhost are not accepted.');
  }
  return ok({ kind, normalized: registrableDomain });
}

function normalizeCompanyName(raw: string): Result<NormalizedIdentifier, IdentifierError> {
  const nfkc = raw.normalize('NFKC').toLowerCase();
  const collapsed = nfkc.replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (collapsed.length === 0) return idErr('company_name', 'empty', 'Company name is empty.');
  const words = collapsed.split(' ');
  while (words.length > 0 && LEGAL_SUFFIXES.has(words[words.length - 1] ?? '')) {
    words.pop();
  }
  const normalized = words.join(' ');
  if (normalized.length === 0) {
    return idErr('company_name', 'empty', 'Company name has no distinguishing words.');
  }
  return ok({ kind: 'company_name', normalized });
}

function normalizeCin(raw: string): Result<NormalizedIdentifier, IdentifierError> {
  const normalized = raw.normalize('NFKC').trim().toUpperCase();
  if (normalized.length === 0) return idErr('cin', 'empty', 'CIN is empty.');
  if (!CIN_REGEX.test(normalized)) {
    return idErr('cin', 'invalid_format', 'CIN must be a 21-character corporate identifier.');
  }
  return ok({ kind: 'cin', normalized });
}

function normalizeGstin(raw: string): Result<NormalizedIdentifier, IdentifierError> {
  const normalized = raw.normalize('NFKC').trim().toUpperCase();
  if (normalized.length === 0) return idErr('gstin', 'empty', 'GSTIN is empty.');
  if (!GSTIN_REGEX.test(normalized)) {
    return idErr('gstin', 'invalid_format', 'GSTIN must match the 15-character format.');
  }
  if (!validGstinChecksum(normalized)) {
    return idErr('gstin', 'invalid_checksum', 'GSTIN checksum character is invalid.');
  }
  return ok({ kind: 'gstin', normalized });
}

/**
 * Normalizes an entity identifier (`email`, `phone`, `domain`, `url`, `company_name`, `cin`, `gstin`).
 * PAN and Aadhaar are never identifiers; they are only redacted by `redactSensitive`.
 */
export function normalizeIdentifier(
  kind: EntityIdentifierKind,
  raw: string,
): Result<NormalizedIdentifier, IdentifierError> {
  switch (kind) {
    case 'email':
      return normalizeEmail(raw);
    case 'phone':
      return normalizePhone(raw);
    case 'domain':
    case 'url':
      return normalizeDomainOrUrl(kind, raw);
    case 'company_name':
      return normalizeCompanyName(raw);
    case 'cin':
      return normalizeCin(raw);
    case 'gstin':
      return normalizeGstin(raw);
  }
}

/** Masks an email so at most the first 2 characters of the local part remain visible. */
export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const value = normalized.ok ? normalized.value.normalized : email.trim().toLowerCase();
  const at = value.indexOf('@');
  if (at <= 0 || at === value.length - 1) return '***';
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const visible = local.length <= 2 ? 0 : local.length === 3 ? 1 : 2;
  return `${local.slice(0, visible)}***@${domain}`;
}

/** Masks a phone number so at most the first 2 characters and the last 2 digits remain visible. */
export function maskPhone(phone: string): string {
  const normalized = normalizePhone(phone);
  const clean = normalized.ok
    ? normalized.value.normalized
    : phone.trim().replace(/[\s-]+/gu, '');
  const digits = clean.replace(/\D/gu, '');
  if (clean.length <= 4 || digits.length <= 4) return '****';
  const prefix = clean.slice(0, 2);
  const suffix = digits.slice(-2);
  const stars = '*'.repeat(Math.max(4, clean.length - 4));
  return `${prefix}${stars}${suffix}`;
}

/** Returns the canonical public registrable domain for display. */
export function displayDomain(input: string): Result<string, IdentifierError> {
  const res = normalizeDomainOrUrl('domain', input);
  return res.ok ? ok(res.value.normalized) : res;
}

/** The address inside `Name <address>`, or the whole string, lowercased. */
export function emailAddress(raw: string): string {
  const open = raw.lastIndexOf('<');
  const close = raw.lastIndexOf('>');
  const inner = open !== -1 && close > open ? raw.slice(open + 1, close) : raw;
  return inner.trim().toLowerCase();
}

const digitsOf = (s: string): string => s.replace(/\D/gu, '');

function domainOf(input: string): string | null {
  const parsed = parseHost(input);
  if (!parsed.ok) return null;
  return parsed.value.registrableDomain ?? (parsed.value.isIp ? parsed.value.hostname : null);
}

/**
 * Collects the identifiers named in a letter and its extracted fields. The candidate's own
 * email address is left out, because it appears in every letter sent to them.
 */
export function extractIdentifiers(normalizedText: string, fields: OfferFields): Identifier[] {
  const seen = new Map<string, Identifier>();
  const own = fields.candidateEmail === undefined ? null : emailAddress(fields.candidateEmail);
  const add = (kind: IdentifierKind, value: string | null, field: string, quote: string): void => {
    if (value === null || value.length === 0 || seen.size >= MAX_IDENTIFIERS) return;
    if (kind === 'email' && value === own) return;
    const key = `${kind}:${value}`;
    if (!seen.has(key)) seen.set(key, { kind, value, field, quote: normalizeText(quote).text });
  };

  if (fields.senderEmail !== undefined) {
    add('email', emailAddress(fields.senderEmail), 'senderEmail', emailAddress(fields.senderEmail));
  }
  for (const phone of fields.phones ?? []) {
    const digits = digitsOf(phone);
    if (digits.length >= 8) add('phone', digits, 'phones', phone);
  }
  for (const url of fields.urls ?? []) add('domain', domainOf(url), 'urls', url);
  if (fields.companyWebsite !== undefined) {
    add('domain', domainOf(fields.companyWebsite), 'companyWebsite', fields.companyWebsite);
  }
  for (const payment of fields.paymentInstructions ?? []) {
    add('payment', normalizeText(payment).text, 'paymentInstructions', payment);
  }
  if (fields.registrationNumber !== undefined) {
    add(
      'registration',
      normalizeText(fields.registrationNumber).text,
      'registrationNumber',
      fields.registrationNumber,
    );
  }

  const tokens = normalizedText.split(' ');
  const cores = tokens.map((token) => splitPunct(token).core);
  for (let i = 0; i < cores.length; i++) {
    const core = cores[i] ?? '';
    if (core.length === 0 || core.length > MAX_TOKEN) continue;
    const date = dateLength(cores, i);
    if (date > 0) {
      i += date - 1;
      continue;
    }
    const phone = phoneLength(cores, i);
    if (phone > 0) {
      const written = tokens.slice(i, i + phone).join(' ');
      add('phone', digitsOf(written), 'text', written);
      i += phone - 1;
    } else if (isEmail(core)) {
      add('email', core, 'text', core);
    } else if (isUrl(core)) {
      add('domain', domainOf(core), 'text', core);
    }
  }
  return [...seen.values()];
}

/** Keyed hash of an identifier, safe to store and to compare with a blacklist. */
export function identifierHash(pepper: string, kind: IdentifierKind, value: string): string {
  return keyedHash(pepper, `identifier:${kind}`, value);
}

/** Registrable domain of the sender's email address, or null. */
export function senderDomainOf(email: string | undefined): string | null {
  if (email === undefined) return null;
  const parsed = parseEmailHost(email);
  return parsed.ok ? parsed.value.registrableDomain : null;
}
