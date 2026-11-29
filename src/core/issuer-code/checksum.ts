import { BASE, CODE_LENGTH, indexOfChar } from './alphabet.js';

// Weighted mod-31 checksum. The weight of position i (from 0) is i + 1, so a full code
// satisfies: sum((i + 1) * value(i)) = 0 (mod 31).
//
// 31 is prime and the weights 1..16 are distinct and not divisible by 31, so:
//  - changing one character always changes the sum (a single error is always caught), and
//  - swapping two different characters at any two positions always changes the sum.
//
// (Luhn mod N was tried first. For odd N the doubling step maps two digits to the same value,
// which lets some single-character errors through. The tests found it.)

/** Modular inverse of the check character's weight (16 * 2 = 32 = 1 mod 31). */
const CHECK_WEIGHT_INVERSE = 2;

const weightedSum = (values: readonly number[]): number =>
  values.reduce((sum, value, i) => sum + (i + 1) * value, 0);

const toValues = (s: string): number[] => Array.from(s, indexOfChar);

/** Index of the check character for a payload made only of alphabet characters. */
export function checkIndex(payload: string): number {
  const sum = weightedSum(toValues(payload)) % BASE;
  return (((BASE - sum) % BASE) * CHECK_WEIGHT_INVERSE) % BASE;
}

/** True when a full code (payload plus check character) has a valid checksum. */
export function hasValidChecksum(compact: string): boolean {
  return compact.length === CODE_LENGTH && weightedSum(toValues(compact)) % BASE === 0;
}
