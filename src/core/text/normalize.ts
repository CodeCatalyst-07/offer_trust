import { sha256Hex } from '../hash.js';
import { truncate } from './truncate.js';

export interface NormalizedText {
  /** NFKC, lowercase, single spaces, no hidden characters, at most 50,000 characters. */
  readonly text: string;
  /** True when zero-width characters were present in the input (and removed). */
  readonly hadZeroWidth: boolean;
  /** True when bidirectional control characters were present (and removed). */
  readonly hadBidi: boolean;
  /** Offsets in `text` where hidden characters used to be. At most 20. */
  readonly controlSites: readonly number[];
  /** True when the input (or its normalized form) was cut at the length limit. */
  readonly truncated: boolean;
}

const MAX_SITES = 20;
const MAX_PASSES = 4;

const isZeroWidth = (c: number): boolean =>
  (c >= 0x200b && c <= 0x200d) || c === 0x2060 || c === 0xfeff || c === 0x180e || c === 0x00ad;

const isBidi = (c: number): boolean =>
  c === 0x200e ||
  c === 0x200f ||
  c === 0x061c ||
  (c >= 0x202a && c <= 0x202e) ||
  (c >= 0x2066 && c <= 0x2069);

const isSpace = (c: number): boolean =>
  (c >= 9 && c <= 13) ||
  c === 32 ||
  c === 0xa0 ||
  c === 0x1680 ||
  (c >= 0x2000 && c <= 0x200a) ||
  c === 0x2028 ||
  c === 0x2029 ||
  c === 0x202f ||
  c === 0x205f ||
  c === 0x3000;

interface Pass {
  text: string;
  zeroWidth: boolean;
  bidi: boolean;
  sites: number[];
  /** True when NFKC expanded the text past the limit and it was cut. */
  truncated: boolean;
}

/**
 * One normalization pass. Linear: a single scan with no backtracking. The length cap is applied
 * right after each NFKC step, because NFKC can expand a character about 18 times, and the
 * work that follows must not run on the expanded text.
 */
function pass(input: string, lower: boolean): Pass {
  const folded = truncate(input.normalize('NFKC'));
  const lowered = truncate((lower ? folded.text.toLowerCase() : folded.text).normalize('NFKC'));
  const s = lowered.text;
  let out = '';
  let pendingSpace = false;
  let zeroWidth = false;
  let bidi = false;
  const sites: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const hiddenZero = isZeroWidth(c);
    if (hiddenZero || isBidi(c)) {
      if (hiddenZero) zeroWidth = true;
      else bidi = true;
      if (sites.length < MAX_SITES) sites.push(out.length + (pendingSpace ? 1 : 0));
      continue;
    }
    if (isSpace(c)) {
      pendingSpace = out.length > 0;
      continue;
    }
    if (pendingSpace) {
      out += ' ';
      pendingSpace = false;
    }
    out += s.charAt(i);
  }
  return { text: out, zeroWidth, bidi, sites, truncated: folded.truncated || lowered.truncated };
}

/**
 * Normalizes letter text for comparison and matching: caps the length, applies NFKC,
 * lowercases, removes zero-width and bidirectional control characters (reporting that they
 * were there), and collapses whitespace. Idempotent: normalizing the result changes nothing.
 *
 * The cap applies to the raw input and again after NFKC, which can expand text.
 */
export function normalizeText(input: string): NormalizedText {
  return normalizeWith(input, true);
}

/**
 * The same pipeline as `normalizeText`, with lowercasing optional. `normalizeText` is the form
 * every hash is taken from and must not change. The case-preserving form (`lower = false`) is
 * what evidence quotes are cut from, so quotes read exactly as the letter wrote them.
 */
export function normalizeWith(input: string, lower: boolean): NormalizedText {
  const capped = truncate(input);
  const first = pass(capped.text, lower);
  let text = first.text;
  let truncated = capped.truncated || first.truncated;
  for (let i = 1; i < MAX_PASSES; i++) {
    const next = pass(text, lower);
    truncated ||= next.truncated;
    if (next.text === text) break;
    text = next.text;
  }
  return {
    text,
    hadZeroWidth: first.zeroWidth,
    hadBidi: first.bidi,
    controlSites: first.sites.filter((site) => site <= text.length),
    truncated,
  };
}

/**
 * SHA-256 of the normalized text. Two copies of a letter that differ only in spacing, case or
 * hidden characters get the same hash.
 */
export function canonicalTextHash(input: string): string {
  return sha256Hex(normalizeText(input).text);
}
