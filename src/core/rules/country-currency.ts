// Which currencies are normal for a country. A short list on purpose: a country that is not
// listed is never reported. Names are lowercase, as they appear in normalized text.

const TABLE: readonly (readonly [readonly string[], readonly string[]])[] = [
  [['india', 'bharat', 'in'], ['INR']],
  [['united states', 'united states of america', 'usa', 'us', 'u.s.'], ['USD']],
  [['united kingdom', 'uk', 'u.k.', 'england', 'scotland', 'wales'], ['GBP']],
  [['canada'], ['CAD']],
  [['australia'], ['AUD']],
  [['singapore'], ['SGD']],
  [['united arab emirates', 'uae', 'dubai', 'abu dhabi'], ['AED']],
  [['japan'], ['JPY']],
  [['switzerland'], ['CHF']],
  [
    [
      'germany',
      'france',
      'spain',
      'italy',
      'netherlands',
      'ireland',
      'portugal',
      'austria',
      'belgium',
      'finland',
    ],
    ['EUR'],
  ],
];

const BY_COUNTRY = new Map<string, readonly string[]>();
for (const [names, currencies] of TABLE) for (const name of names) BY_COUNTRY.set(name, currencies);

/** Currencies that fit the country, or null when the country is not in the table. */
export function expectedCurrencies(country: string): readonly string[] | null {
  return BY_COUNTRY.get(country.trim().toLowerCase()) ?? null;
}

const KNOWN = new Set(TABLE.flatMap(([, currencies]) => currencies));

/** True when the currency is one we know about, so a mismatch is meaningful. */
export const isKnownCurrency = (code: string): boolean => KNOWN.has(code.trim().toUpperCase());
