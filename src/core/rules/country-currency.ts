import type { Ruleset } from '../ruleset/index.js';

/** Currencies that fit the country, or null when the country is not in the ruleset's table. */
export function expectedCurrencies(ruleset: Ruleset, country: string): readonly string[] | null {
  const name = country.trim().toLowerCase();
  return ruleset.countryCurrencies.find((entry) => entry.names.includes(name))?.currencies ?? null;
}

/** True when the currency is one the ruleset knows about, so a mismatch is meaningful. */
export function isKnownCurrency(ruleset: Ruleset, code: string): boolean {
  const upper = code.trim().toUpperCase();
  return ruleset.countryCurrencies.some((entry) => entry.currencies.includes(upper));
}
