import {
  FREE_MAIL_DOMAINS,
  RULESET_VERSION,
  SCORING,
  SHORTENERS,
  THRESHOLDS,
  VERIFICATION,
} from './data/2026.11.6/common.js';
import { COUNTRY_CURRENCIES } from './data/2026.11.6/countries.js';
import { HOMOGLYPHS } from './data/2026.11.6/homoglyphs.js';
import { EN } from './data/2026.11.6/en.js';
import { HI } from './data/2026.11.6/hi.js';
import { SIGNALS } from './data/2026.11.6/signals.js';
import { LIST_NAMES, parseRuleset, type Ruleset } from './schema.js';

/** The raw, unvalidated data of the current ruleset. */
export function ruleSource(): unknown {
  const lists: Record<string, unknown> = {};
  for (const name of LIST_NAMES) lists[name] = { en: EN[name], hi: HI[name] };
  return {
    version: RULESET_VERSION,
    signals: SIGNALS,
    lists,
    freeMailDomains: FREE_MAIL_DOMAINS,
    shorteners: SHORTENERS,
    scoring: SCORING,
    thresholds: THRESHOLDS,
    verification: VERIFICATION,
    countryCurrencies: COUNTRY_CURRENCIES,
    homoglyphs: HOMOGLYPHS,
  };
}

function load(): Ruleset {
  const parsed = parseRuleset(ruleSource());
  if (!parsed.ok)
    throw new Error(`Invalid ruleset ${RULESET_VERSION}:\n${parsed.error.join('\n')}`);
  return parsed.value;
}

/** The validated current ruleset. Loading fails loudly if the data is invalid. */
export const RULESET: Ruleset = load();

export { RULESET_VERSION };
export * from './schema.js';
export { FLAG_CATALOG, PLACEHOLDERS, plainFor } from './flag-catalog.js';
export { renderRulesDoc } from './render-doc.js';
export { regexProblems } from './safe-regex.js';
