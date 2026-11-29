import type { OfferFields } from '../shared/index.js';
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

/** Things a letter can name that could be reported: addresses, numbers and sites. */
export type IdentifierKind = 'email' | 'phone' | 'domain' | 'payment' | 'registration';

export interface Identifier {
  readonly kind: IdentifierKind;
  /** Canonical form: lowercase email, digits of a phone number, registrable domain. */
  readonly value: string;
  /** Where it was found: `text`, or the name of a field. */
  readonly field: string;
  /** The words as written there, for use as evidence. */
  readonly quote: string;
}

const MAX_IDENTIFIERS = 100;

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
