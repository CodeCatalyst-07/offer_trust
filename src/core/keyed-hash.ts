import { hmacSha256Hex } from './hash.js';

/**
 * HMAC of `value` under `pepper`, separated by `namespace` so a hash made for one purpose
 * (an issuer code) can never equal a hash made for another (a phone number).
 * An empty pepper would make the hash guessable, so it is treated as a programming error.
 */
export function keyedHash(pepper: string, namespace: string, value: string): string {
  if (pepper.length === 0) throw new Error('keyedHash: pepper must not be empty');
  return hmacSha256Hex(pepper, `${namespace}:${value}`);
}
