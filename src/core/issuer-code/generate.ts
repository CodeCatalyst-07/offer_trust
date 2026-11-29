import type { RandomSource } from '../limits.js';
import { ALPHABET, BASE, PAYLOAD_LENGTH, formatIssuerCode } from './alphabet.js';
import { checkIndex } from './checksum.js';

/** Bytes at or above this are discarded, so `byte % 31` is unbiased (248 = 31 * 8). */
const LIMIT = 248;
const MAX_ROUNDS = 64;

/**
 * Makes a new issuer code from injected randomness: 15 random characters and a check
 * character, printed as `XXXX-XXXX-XXXX-XXXX`. Uses rejection sampling to avoid modulo bias.
 */
export function generateIssuerCode(random: RandomSource): string {
  let payload = '';
  for (let round = 0; payload.length < PAYLOAD_LENGTH; round++) {
    if (round >= MAX_ROUNDS)
      throw new Error('generateIssuerCode: random source gave no usable bytes');
    for (const byte of random(32)) {
      if (byte >= LIMIT) continue;
      payload += ALPHABET.charAt(byte % BASE);
      if (payload.length === PAYLOAD_LENGTH) break;
    }
  }
  return formatIssuerCode(payload + ALPHABET.charAt(checkIndex(payload)));
}
