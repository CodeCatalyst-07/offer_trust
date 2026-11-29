import { expect } from 'vitest';

const N = 100_000;

/** Inputs that make backtracking or quadratic code blow up. Each is 100,000 characters. */
export const ADVERSARIAL: Readonly<Record<string, string>> = {
  repeatedA: 'a'.repeat(N),
  repeatedAThenBang: `${'a'.repeat(N - 1)}!`,
  spaces: ' '.repeat(N),
  digits: '9'.repeat(N),
  commaNumbers: '1,'.repeat(N / 2),
  atSigns: 'a@'.repeat(N / 2),
  openParens: '('.repeat(N),
  dotted: 'a.'.repeat(N / 2),
  urlLike: `http://${'a.'.repeat((N - 7) / 2)}`,
  slashes: '/'.repeat(N),
  zeroWidth: '\u200b'.repeat(N),
  bidi: '\u202e'.repeat(N),
  mixedWords: 'pay the fee now '.repeat(N / 16),
  devanagari: 'शुल्क जमा करें '.repeat(N / 15),
  hyphens: '-'.repeat(N),
  longWordWithDigits: 'ab12'.repeat(N / 4),
  moneyish: '₹1,00,000/- '.repeat(N / 12),
  nfkcExpanding: '\ufdfa'.repeat(N / 4),
};

/** Fastest of `runs` timings, in milliseconds. Best-of-N keeps CI noise from failing the test. */
export function bestOfMs(fn: () => unknown, runs = 3): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    fn();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

/** Asserts that `fn` finishes within `limitMs` on every adversarial input. */
export function expectFastOnAdversarial(fn: (input: string) => unknown, limitMs = 100): void {
  for (const [name, input] of Object.entries(ADVERSARIAL)) {
    const ms = bestOfMs(() => fn(input));
    expect(ms, `${name} took ${ms.toFixed(1)} ms`).toBeLessThan(limitMs);
  }
}
