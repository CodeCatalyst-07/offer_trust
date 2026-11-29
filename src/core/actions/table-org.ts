import { ALL_BANDS, MILD, SERIOUS, type ActionRow } from './types.js';

/** What HR staff and company accounts should do next. Rows are checked from the top. */
export const ORG_ROWS: readonly ActionRow[] = [
  {
    id: 'hr-mismatch-own',
    when: { role: 'hr', verification: 'mismatch', band: ALL_BANDS, ownOrganisationLetter: true },
    headline: 'Your template may be cloned: open an impersonation notice',
    steps: [
      'Attach this letter to the notice.',
      'Check that your domains and templates are right.',
      'Ask candidates to reach you by your usual channels.',
    ],
  },
  {
    id: 'company-mismatch-own',
    when: {
      role: 'company',
      verification: 'mismatch',
      band: ALL_BANDS,
      ownOrganisationLetter: true,
    },
    headline: 'A letter in your name does not match your records: open an impersonation notice',
    steps: [
      'Attach this letter to the notice.',
      'Tell your legal team.',
      'Post on your website how people can check a letter.',
    ],
  },
  {
    id: 'org-mismatch-other',
    when: {
      role: ['hr', 'company'],
      verification: 'mismatch',
      band: ALL_BANDS,
      ownOrganisationLetter: false,
    },
    headline: "This letter does not match the issuer's records. Do not rely on it.",
    steps: ['Contact the issuer through its official website.', 'Report the letter for review.'],
  },
  {
    id: 'org-confirm-field',
    when: {
      role: ['hr', 'company'],
      verification: 'unverified',
      band: ALL_BANDS,
      needsConfirmation: true,
    },
    headline:
      'Confirm one detail first. We could not read part of the letter with confidence, so we have not compared it yet.',
    steps: [
      'Look at the letter and confirm the detail we show you, or correct it.',
      'We compare the letter with the issuer record again after you confirm.',
    ],
  },
  {
    id: 'org-unverified-own-mild',
    when: {
      role: ['hr', 'company'],
      verification: 'unverified',
      band: MILD,
      ownOrganisationLetter: true,
    },
    headline:
      'This letter says it is yours, but it is not registered. Register it so candidates can verify it.',
    steps: [
      'Add the letter and its issuer code to your records.',
      'Share the code with the candidate.',
    ],
  },
  {
    id: 'org-unverified-own-serious',
    when: {
      role: ['hr', 'company'],
      verification: 'unverified',
      band: SERIOUS,
      ownOrganisationLetter: true,
    },
    headline:
      'This letter says it is yours, but it is not registered and shows risk signals. Check whether it is really yours.',
    steps: [
      'Compare it with the letters you sent.',
      'If you did not send it, open an impersonation notice.',
    ],
  },
  {
    id: 'org-unverified-other-mild',
    when: {
      role: ['hr', 'company'],
      verification: 'unverified',
      band: MILD,
      ownOrganisationLetter: false,
    },
    headline:
      'No issuer record was found. Ask the issuer to confirm the letter before you rely on it.',
    steps: ['Contact the issuer through its official website.'],
  },
  {
    id: 'org-unverified-other-serious',
    when: {
      role: ['hr', 'company'],
      verification: 'unverified',
      band: SERIOUS,
      ownOrganisationLetter: false,
    },
    headline: 'Do not rely on this letter. Report it for review.',
    steps: [
      'Contact the issuer through its official website.',
      'Attach the letter to your report.',
    ],
  },
  {
    id: 'org-verified-mild',
    when: { role: ['hr', 'company'], verification: 'verified', band: MILD },
    headline: 'The letter is verified against the issuer record. No action is needed.',
    steps: ['Keep a record of the check.'],
  },
  {
    id: 'org-verified-serious',
    when: { role: ['hr', 'company'], verification: 'verified', band: SERIOUS },
    headline: 'The letter is verified, but some signals need a second look.',
    steps: [
      'Read the signals listed below.',
      'Correct the wording or the details if they are yours.',
    ],
  },
];
