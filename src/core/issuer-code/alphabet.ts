/**
 * Characters used in issuer codes. The digits 0 and 1 and the letters O, I and L are left out
 * because they are easy to confuse with each other when a code is read from paper or a scan.
 */
export const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export const BASE = ALPHABET.length; // 31

/** Characters before the check character. */
export const PAYLOAD_LENGTH = 15;
/** Total characters, without separators. */
export const CODE_LENGTH = PAYLOAD_LENGTH + 1;
/** Characters per group in the printed form. */
export const GROUP_SIZE = 4;

/** Index of `ch` in the alphabet, or -1. */
export const indexOfChar = (ch: string): number => ALPHABET.indexOf(ch);

/** Prints a compact code in groups, for example `ABCD-EFGH-JKMN-PQRS`. */
export function formatIssuerCode(compact: string): string {
  const groups: string[] = [];
  for (let i = 0; i < compact.length; i += GROUP_SIZE)
    groups.push(compact.slice(i, i + GROUP_SIZE));
  return groups.join('-');
}
