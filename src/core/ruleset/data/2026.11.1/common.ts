export const RULESET_VERSION = '2026.11.1';

/**
 * Free-mail providers. `freemail.test` is a reserved-domain stand-in so synthetic fixtures can
 * exercise the rule without naming a real provider.
 */
export const FREE_MAIL_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'ymail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'aol.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'mail.com',
  'gmx.com',
  'zoho.com',
  'rediffmail.com',
  'yandex.com',
  'freemail.test',
] as const;

/** URL shorteners. `short.test` is a reserved-domain stand-in for fixtures. */
export const SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rebrand.ly',
  'cutt.ly',
  'shorturl.at',
  'rb.gy',
  'tiny.cc',
  'short.test',
] as const;

export const SCORING = {
  llmFlagCap: 0.1,
  llmTotalCap: 0.25,
  mediumFrom: 0.25,
  highFrom: 0.55,
  criticalFrom: 0.8,
} as const;

export const THRESHOLDS = {
  urgentHours: 48,
  sumTolerance: 0.02,
  quoteContext: 40,
  maxEvidence: 3,
  benignWindow: 120,
  minTemplateChars: 200,
} as const;
