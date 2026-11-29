import { err, ok, type Result } from '../../shared/index.js';
import { keyedHash } from '../keyed-hash.js';
import { CODE_LENGTH, indexOfChar } from './alphabet.js';
import { hasValidChecksum } from './checksum.js';

/**
 * Why a code was not accepted.
 * - `misread`: it looks like a code but a character is wrong (a typo, a bad scan, or a character
 *   that never appears in our codes). This does not mean anyone forged anything.
 * - `malformed`: it is not shaped like a code at all.
 */
export interface IssuerCodeError {
  readonly kind: 'misread' | 'malformed';
  readonly reason: 'length' | 'characters' | 'bad_character' | 'checksum';
  /** Zero-based position of the first bad character in the normalized code. */
  readonly position?: number;
}

const MAX_RAW = 64;
const DASHES = /[\u2010-\u2015\u2212\ufe58\ufe63\uff0d]/gu;

/**
 * Prepares typed or scanned text for checking. Folds case, spaces, hyphens and dashes of every
 * kind, dots and underscores. Maps O to 0 and I or L to 1, as people usually read them; those
 * characters are not in the alphabet, so the code then fails as `misread` at that position.
 */
export function normalizeIssuerCode(input: string): string {
  return input
    .slice(0, MAX_RAW)
    .normalize('NFKC')
    .replace(DASHES, '-')
    .toUpperCase()
    .replace(/[\s\-._]/gu, '')
    .replaceAll('O', '0')
    .replaceAll('I', '1')
    .replaceAll('L', '1');
}

/**
 * Checks the shape and checksum of an issuer code. Returns the compact normalized code on
 * success. A checksum failure is `misread`, never "forged": a typo and a made-up code look alike.
 */
export function validateIssuerCode(input: string): Result<string, IssuerCodeError> {
  const compact = normalizeIssuerCode(input);
  if (compact.length !== CODE_LENGTH) return err({ kind: 'malformed', reason: 'length' });
  for (let position = 0; position < compact.length; position++) {
    const ch = compact.charAt(position);
    if (indexOfChar(ch) !== -1) continue;
    const plausible = /^[0-9A-Z]$/.test(ch);
    return err(
      plausible
        ? { kind: 'misread', reason: 'bad_character', position }
        : { kind: 'malformed', reason: 'characters', position },
    );
  }
  if (!hasValidChecksum(compact)) return err({ kind: 'misread', reason: 'checksum' });
  return ok(compact);
}

/** Keyed hash of the normalized code, safe to store and compare. */
export function hashIssuerCode(code: string, pepper: string): string {
  return keyedHash(pepper, 'issuer-code', normalizeIssuerCode(code));
}
