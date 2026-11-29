import { normalizeText } from './normalize.js';

/** Quotes shorter than this prove nothing, so they never count as evidence. */
export const MIN_QUOTE_CHARS = 4;
/** Longest quote accepted. Keeps the search cost bounded. */
export const MAX_QUOTE_CHARS = 500;

export interface QuoteMatch {
  /** Start offset in the normalized text. */
  readonly start: number;
  /** End offset (exclusive) in the normalized text. */
  readonly end: number;
}

/** Searches text that is already normalized for an already normalized quote. */
export function findQuoteNormalized(text: string, quote: string): QuoteMatch | null {
  if (quote.length < MIN_QUOTE_CHARS || quote.length > MAX_QUOTE_CHARS) return null;
  const start = text.indexOf(quote);
  return start === -1 ? null : { start, end: start + quote.length };
}

/**
 * Checks that `quote` appears verbatim in `text`, ignoring case, spacing and hidden characters.
 * Used to verify every piece of evidence, so a model cannot cite words the letter never said.
 */
export function findQuote(text: string, quote: string): QuoteMatch | null {
  return findQuoteNormalized(normalizeText(text).text, normalizeText(quote).text);
}
