/**
 * Which currencies are normal for a country. A short list on purpose: a country that is not
 * listed is never reported. Names are lowercase, as they appear in normalized text.
 */
export const COUNTRY_CURRENCIES = [
  { names: ['india', 'bharat', 'in'], currencies: ['INR'] },
  {
    names: ['united states', 'united states of america', 'usa', 'us', 'u.s.'],
    currencies: ['USD'],
  },
  {
    names: ['united kingdom', 'uk', 'u.k.', 'england', 'scotland', 'wales'],
    currencies: ['GBP'],
  },
  { names: ['canada'], currencies: ['CAD'] },
  { names: ['australia'], currencies: ['AUD'] },
  { names: ['singapore'], currencies: ['SGD'] },
  { names: ['united arab emirates', 'uae', 'dubai', 'abu dhabi'], currencies: ['AED'] },
  { names: ['japan'], currencies: ['JPY'] },
  { names: ['switzerland'], currencies: ['CHF'] },
  {
    names: [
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
    currencies: ['EUR'],
  },
] as const;
