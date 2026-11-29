import type { EntityIdentifierKind } from '../shared/index.js';
import { err, ok, type Result } from '../shared/index.js';
import { hmacSha256Hex } from './hash.js';

export const KID_PATTERN = /^k[0-9]{1,4}$/u;
const MIN_SECRET_BYTES = 32;

export interface PepperSet {
  readonly activeKid: string;
  readonly keys: Readonly<Record<string, string>>;
}

export interface KeyedDigest {
  readonly kid: string;
  readonly digest: string;
}

export type PepperErrorKind =
  | 'invalid_kid'
  | 'missing_active_kid'
  | 'weak_secret'
  | 'pepper_retired';

export interface PepperError {
  readonly kind: PepperErrorKind;
  readonly kid?: string;
  readonly message: string;
}

function decodedByteLength(secret: string): number {
  const trimmed = secret.trim();
  if (trimmed.length === 0) return 0;
  if (/^[0-9a-f]+$/iu.test(trimmed) && trimmed.length % 2 === 0) {
    return trimmed.length / 2;
  }
  const normalized = trimmed.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  if (!/^[A-Za-z0-9+/]+={0,2}$/u.test(padded)) return 0;
  try {
    return atob(padded).length;
  } catch {
    return 0;
  }
}

/** Validates a versioned pepper set: `kid` format (`k0`..`k9999`), active key present, and >= 32-byte secrets. */
export function validatePepperSet(peppers: PepperSet): Result<PepperSet, PepperError> {
  if (!KID_PATTERN.test(peppers.activeKid)) {
    return err({
      kind: 'invalid_kid',
      kid: peppers.activeKid,
      message: `Invalid activeKid "${peppers.activeKid}": expected ^k[0-9]{1,4}$.`,
    });
  }
  const entries = Object.entries(peppers.keys);
  for (const [kid, secret] of entries) {
    if (!KID_PATTERN.test(kid)) {
      return err({
        kind: 'invalid_kid',
        kid,
        message: `Invalid pepper kid "${kid}": expected ^k[0-9]{1,4}$.`,
      });
    }
    if (decodedByteLength(secret) < MIN_SECRET_BYTES) {
      return err({
        kind: 'weak_secret',
        kid,
        message: `Pepper "${kid}" must decode to at least ${MIN_SECRET_BYTES} bytes.`,
      });
    }
  }
  if (!Object.hasOwn(peppers.keys, peppers.activeKid)) {
    return err({
      kind: 'missing_active_kid',
      kid: peppers.activeKid,
      message: `Active pepper kid "${peppers.activeKid}" is not present in keys.`,
    });
  }
  return ok(peppers);
}

/**
 * HMAC of `value` under `pepper`, separated by `namespace` so a hash made for one purpose
 * (an issuer code) can never equal a hash made for another (a phone number).
 * An empty pepper would make the hash guessable, so it is treated as a programming error.
 */
export function keyedHash(pepper: string, namespace: string, value: string): string {
  if (pepper.length === 0) throw new Error('keyedHash: pepper must not be empty');
  return hmacSha256Hex(pepper, `${namespace}:${value}`);
}

/** Keyed HMAC-SHA-256 of a normalized identifier using the active pepper kid (`ot:v1:<kind>:` separation). */
export function hashIdentifier(
  kind: EntityIdentifierKind,
  normalized: string,
  peppers: PepperSet,
): Result<KeyedDigest, PepperError> {
  const valid = validatePepperSet(peppers);
  if (!valid.ok) return valid;
  const secret = peppers.keys[peppers.activeKid] ?? '';
  return ok({
    kid: peppers.activeKid,
    digest: hmacSha256Hex(secret, `ot:v1:${kind}:${normalized}`),
  });
}

/** Computes lookup digests across every active/retained key in `peppers` so lookups survive rotation. */
export function lookupDigests(
  kind: EntityIdentifierKind,
  normalized: string,
  peppers: PepperSet,
): Result<readonly KeyedDigest[], PepperError> {
  const valid = validatePepperSet(peppers);
  if (!valid.ok) return valid;
  const digests = Object.keys(peppers.keys)
    .sort()
    .map((kid) => ({
      kid,
      digest: hmacSha256Hex(peppers.keys[kid] ?? '', `ot:v1:${kind}:${normalized}`),
    }));
  return ok(digests);
}

/** Computes a digest for a specific `kid`, returning `pepper_retired` if that kid is no longer present. */
export function hashIdentifierWithKid(
  kind: EntityIdentifierKind,
  normalized: string,
  kid: string,
  peppers: PepperSet,
): Result<KeyedDigest, PepperError> {
  const valid = validatePepperSet(peppers);
  if (!valid.ok) return valid;
  if (!KID_PATTERN.test(kid)) {
    return err({
      kind: 'invalid_kid',
      kid,
      message: `Invalid pepper kid "${kid}": expected ^k[0-9]{1,4}$.`,
    });
  }
  if (!Object.hasOwn(peppers.keys, kid)) {
    return err({
      kind: 'pepper_retired',
      kid,
      message: `Pepper kid "${kid}" has been retired or is unknown.`,
    });
  }
  return ok({
    kid,
    digest: hmacSha256Hex(peppers.keys[kid] ?? '', `ot:v1:${kind}:${normalized}`),
  });
}
