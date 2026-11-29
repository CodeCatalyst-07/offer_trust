import { normalizeWith, type NormalizedText } from './normalize.js';

/**
 * Letter text in two forms of equal length, so an offset into one is an offset into the other.
 *
 * - `display` keeps the letter's own capitalization. Evidence quotes are cut from it.
 * - `match` is `display` case-folded. Rules scan it, so they ignore capitalization.
 *
 * `normalizeText` is still the form that hashes, skeletons and similarity are taken from.
 */
export interface EvidenceText extends Omit<NormalizedText, 'text'> {
  readonly display: string;
  readonly match: string;
}

/**
 * Lowercases `display` without changing its length. A few characters lowercase to a longer
 * string (U+0130 `İ` becomes `i` plus a combining dot). Those are kept as they are, so every
 * offset in the result is also an offset in `display`.
 */
export function foldMatch(display: string): string {
  const whole = display.toLowerCase();
  // No code point lowercases to something shorter, so equal length means none grew either.
  if (whole.length === display.length) return whole;
  let out = '';
  for (const ch of display) {
    const lower = ch.toLowerCase();
    out += lower.length === ch.length ? lower : ch;
  }
  return out;
}

/** Normalizes letter text for quoting. Same cleanup as `normalizeText`, minus the lowercasing. */
export function evidenceText(input: string): EvidenceText {
  const { text, hadZeroWidth, hadBidi, controlSites, truncated } = normalizeWith(input, false);
  return { display: text, match: foldMatch(text), hadZeroWidth, hadBidi, controlSites, truncated };
}
