/** Words per shingle. */
export const SHINGLE_SIZE = 5;

/** 32-bit FNV-1a over the UTF-16 code units of `s`. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Words are runs of letters, digits and combining marks. Linear: one pass, no backtracking. */
const WORD = /[\p{L}\p{N}\p{M}]+/gu;

/**
 * Hashes of the distinct word 5-shingles of `text`. Text with fewer than five words yields one
 * shingle made of all its words, and text with no words yields none.
 */
export function shingles(text: string): Uint32Array {
  const words = text.match(WORD) ?? [];
  if (words.length === 0) return new Uint32Array(0);
  const seen = new Set<number>();
  if (words.length < SHINGLE_SIZE) {
    seen.add(fnv1a(words.join(' ')));
  } else {
    for (let i = 0; i + SHINGLE_SIZE <= words.length; i++) {
      seen.add(fnv1a(words.slice(i, i + SHINGLE_SIZE).join(' ')));
    }
  }
  return Uint32Array.from(seen);
}
