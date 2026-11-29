import { parse } from 'tldts';
import { err, ok, type Result } from '../../shared/index.js';
import { toUnicodeHost } from './punycode.js';

export type HostError = 'empty' | 'too_long' | 'invalid';

export interface ParsedHost {
  /** ASCII hostname as a browser would see it (punycode for international names). */
  readonly hostname: string;
  /** The same hostname with punycode labels decoded, for visual comparison. */
  readonly unicodeHostname: string;
  /** Registrable domain, such as `acme.test`. Null for IP addresses and bare suffixes. */
  readonly registrableDomain: string | null;
  readonly publicSuffix: string | null;
  /** The registrable domain without its suffix, such as `acme`. */
  readonly label: string | null;
  readonly isIp: boolean;
  /** True if any label is punycode (`xn--`). */
  readonly isPunycode: boolean;
  /** True if the URL carried a user name or password before the host. */
  readonly hasUserInfo: boolean;
}

const MAX_INPUT = 2048;
const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//iu;

/**
 * Reads the host from a URL, a bare domain or an address like `www.acme.test/jobs`.
 * The platform URL parser finds the host and tldts only splits off the public suffix, so the
 * two cannot disagree about where the host ends. No network access.
 */
export function parseHost(input: string): Result<ParsedHost, HostError> {
  const trimmed = input.trim();
  if (trimmed.length === 0) return err('empty');
  if (trimmed.length > MAX_INPUT) return err('too_long');
  let url: URL;
  try {
    url = new URL(SCHEME.test(trimmed) ? trimmed : `http://${trimmed}`);
  } catch {
    return err('invalid');
  }
  const hostname = url.hostname.startsWith('[') ? url.hostname.slice(1, -1) : url.hostname;
  if (hostname.length === 0) return err('invalid');
  const parts = parse(hostname, { extractHostname: false });
  return ok({
    hostname,
    unicodeHostname: toUnicodeHost(hostname),
    registrableDomain: parts.domain,
    publicSuffix: parts.publicSuffix,
    label: parts.domainWithoutSuffix,
    isIp: parts.isIp === true,
    isPunycode: hostname.split('.').some((label) => label.startsWith('xn--')),
    hasUserInfo: url.username !== '' || url.password !== '',
  });
}

/**
 * Reads the host from an email address (the part after the last `@`). Accepts the display form
 * `Name <address>` as well as a bare address.
 */
export function parseEmailHost(email: string): Result<ParsedHost, HostError> {
  const open = email.lastIndexOf('<');
  const close = email.lastIndexOf('>');
  const address = open !== -1 && close > open ? email.slice(open + 1, close) : email;
  const at = address.lastIndexOf('@');
  if (at < 1 || at === address.length - 1) return err('invalid');
  return parseHost(address.slice(at + 1));
}

/** True when the registrable domain is in the set of known link shorteners. */
export function isShortener(host: ParsedHost, shorteners: ReadonlySet<string>): boolean {
  return host.registrableDomain !== null && shorteners.has(host.registrableDomain);
}
