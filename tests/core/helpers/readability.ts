/** Rough syllable count: groups of vowels, minus a silent final "e". Good enough for a lint. */
function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/gu, '');
  if (w.length === 0) return 0;
  const groups = w.match(/[aeiouy]+/gu)?.length ?? 1;
  const silentE = w.endsWith('e') && !w.endsWith('le') && groups > 1 ? 1 : 0;
  return Math.max(1, groups - silentE);
}

/** Flesch-Kincaid grade level of a piece of English text. */
export function gradeLevel(text: string): number {
  const sentences = Math.max(
    1,
    text.split(/[.!?]+(?:\s|$)/u).filter((s) => s.trim().length > 0).length,
  );
  const words = text.split(/\s+/u).filter((w) => /[a-z]/iu.test(w));
  if (words.length === 0) return 0;
  const total = words.reduce((sum, w) => sum + syllables(w), 0);
  return 0.39 * (words.length / sentences) + 11.8 * (total / words.length) - 15.59;
}

/** Words that must never describe a person or a letter in user-facing wording. */
export const VERDICT_WORDS = [
  'fake',
  'forged',
  'forgery',
  'scam',
  'scammer',
  'fraud',
  'fraudulent',
  'criminal',
];

/** Returns the verdict words found in `text`. Whole words only. */
export function verdictWordsIn(text: string): string[] {
  const words: string[] = text.toLowerCase().match(/[a-z]+/gu) ?? [];
  return VERDICT_WORDS.filter((v) => words.includes(v));
}
