// Issuer codes for synthetic fixtures. The fixture generator may import only `shared`, so it
// cannot call core's checksum code. These were made with `generateIssuerCode` and a fixed
// seed; tests/core/issuer-code.test.ts proves that every one of them validates.
export const VALID_ISSUER_CODES = [
  'XHBH-6KRQ-KAR7-MPJV',
  '3WN4-8FFH-ARSF-8GUM',
  '97Q4-W4WK-5CN9-A5U7',
  'H48G-2BH9-X8TD-BA8W',
  'WC63-VUTX-8W3Q-9MAV',
  '93XR-5UW4-9J7P-KXBT',
  '4KTU-CJZA-R7MB-B5HZ',
  'GUV8-A8TZ-GHNF-3TCJ',
] as const;

/** The same code with a different final (check) character, so its checksum fails. */
export function withBadCheckCharacter(code: string): string {
  const last = code.slice(-1);
  return `${code.slice(0, -1)}${last === '2' ? '3' : '2'}`;
}
