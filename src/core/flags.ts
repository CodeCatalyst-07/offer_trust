import type { Evidence, Flag, OfferFields } from '../shared/index.js';
import { plainFor } from './ruleset/flag-catalog.js';
import { RULESET, type Ruleset } from './ruleset/index.js';
import { evidenceText, type EvidenceText } from './text/evidence-text.js';
import { findQuoteNormalized } from './text/quote.js';
import { normalizeText } from './text/normalize.js';

const MIN_FIELD_QUOTE = 2;

/** Where evidence quotes are checked: the letter text, or a named field of the letter. */
export interface EvidenceSource {
  /** Case-folded letter text. Quotes are looked up here. */
  readonly text: string;
  /** The same text with the letter's own capitalization, and the same length as `text`. */
  readonly display: string;
  /** Normalized values of named fields, such as `senderEmail`. */
  readonly values: Readonly<Record<string, string>>;
  /** The ruleset that supplies weights, severities and limits for flags made from this source. */
  readonly ruleset: Ruleset;
}

const describeItem = (item: unknown): string =>
  typeof item === 'string'
    ? item
    : typeof item === 'object' &&
        item !== null &&
        'name' in item &&
        'amount' in item &&
        'period' in item
      ? `${String(item.name)} ${String(item.amount)} ${String(item.period)}`
      : '';

/** Builds the sources that evidence is checked against. */
export function evidenceSource(
  letter: string | EvidenceText,
  fields: OfferFields,
  ruleset: Ruleset = RULESET,
): EvidenceSource {
  const body = typeof letter === 'string' ? evidenceText(letter) : letter;
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(fields)) {
    if (typeof value === 'string') values[name] = normalizeText(value).text;
    else if (typeof value === 'number') values[name] = String(value);
    else if (Array.isArray(value))
      values[name] = normalizeText(value.map(describeItem).join(' ')).text;
  }
  return { text: body.match, display: body.display, values, ruleset };
}

/**
 * Checks a piece of evidence against the place it claims to come from, and returns it in its
 * final form. A quote from the letter body is matched ignoring case, spacing and hidden
 * characters, then returned as the letter wrote it, with its `start` and `end`. A quote from a
 * named field must appear in that field and is returned as given. Returns null when the quote
 * is not there.
 */
export function resolveEvidence(source: EvidenceSource, evidence: Evidence): Evidence | null {
  const { field, quote, page } = evidence;
  const paged = page === undefined ? {} : { page };
  if (field === 'text') {
    const found = findQuoteNormalized(source.text, evidenceText(quote).match);
    if (found === null) return null;
    return {
      field,
      quote: source.display.slice(found.start, found.end),
      ...paged,
      start: found.start,
      end: found.end,
    };
  }
  // A named field is short and exact, so a short quote such as a currency code is fine.
  const normalized = normalizeText(quote).text;
  const value = source.values[field];
  return value !== undefined && normalized.length >= MIN_FIELD_QUOTE && value.includes(normalized)
    ? { field, quote, ...paged }
    : null;
}

/** True when the quote appears word for word in the place it claims to come from. */
export function evidenceHolds(source: EvidenceSource, evidence: Evidence): boolean {
  return resolveEvidence(source, evidence) !== null;
}

export interface FlagOptions {
  readonly vars?: Readonly<Record<string, string>>;
  readonly languages?: readonly string[];
}

/**
 * Makes a rule flag from a signal id, using the weight and severity in the ruleset and the
 * wording in the catalog. Evidence that does not appear in its source is dropped, and a flag
 * with no evidence left is not made at all. So every flag has a quote that really exists.
 */
export function makeFlag(
  source: EvidenceSource,
  signalId: string,
  evidence: readonly Evidence[],
  options: FlagOptions = {},
): Flag | null {
  const { ruleset } = source;
  const signal = ruleset.signals.find((s) => s.id === signalId);
  if (!signal) throw new Error(`Unknown signal ${signalId}`);
  const kept = evidence
    .map((e) => resolveEvidence(source, e))
    .filter((e): e is Evidence => e !== null)
    .slice(0, ruleset.thresholds.maxEvidence);
  if (kept.length === 0) return null;
  const flag: Flag = {
    id: signal.id,
    source: 'rule',
    ruleset: ruleset.version,
    weight: signal.weight,
    severity: signal.severity,
    evidence: kept,
    plain: plainFor(signal.id, options.vars),
  };
  const languages = options.languages;
  return languages && languages.length > 0
    ? { ...flag, languages: [...new Set(languages)].sort() }
    : flag;
}

/** The first words of the letter, cut at a word boundary. A fallback quote for letter-wide flags. */
export function leadingQuote(text: string, max = 80): string {
  if (text.length <= max) return text;
  const cut = text.lastIndexOf(' ', max);
  return text.slice(0, cut > 0 ? cut : max);
}
