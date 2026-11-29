import { ROLES } from '../../shared/index.js';
import { ALL_BANDS, MILD, SERIOUS, type ActionRow } from './types.js';

const OFFICIAL =
  "Find the company's own website yourself. Do not use links or numbers from the letter.";

/** What a candidate should do next. Rows are checked from the top. */
export const CANDIDATE_ROWS: readonly ActionRow[] = [
  {
    id: 'provide-full-letter',
    when: { role: ROLES, verification: 'unverified', tooShort: true },
    headline: 'Provide the complete offer letter to verify it.',
    steps: [
      'This text is too short to verify against an issuer record.',
      'Paste or upload the full letter from greeting to signature and try again.',
    ],
  },
  {
    id: 'candidate-mismatch-payment',
    when: { role: 'candidate', verification: 'mismatch', band: ALL_BANDS, paymentDemanded: true },
    headline: "Do not pay. This letter does not match the company's records.",
    steps: [
      'Do not send money or personal details.',
      OFFICIAL,
      'Ask the company to confirm the letter, then report this one.',
    ],
  },
  {
    id: 'candidate-mismatch',
    when: { role: 'candidate', verification: 'mismatch', band: ALL_BANDS, paymentDemanded: false },
    headline: "Do not act on this letter yet. It does not match the company's records.",
    steps: [
      OFFICIAL,
      'Ask the company to confirm the letter and its code.',
      'Wait for its answer before you reply to the sender.',
    ],
  },
  {
    id: 'candidate-unverified-serious-payment',
    when: { role: 'candidate', verification: 'unverified', band: SERIOUS, paymentDemanded: true },
    headline: 'Do not pay. Check the company on its official website; report it',
    steps: [
      'Do not send money, even if you are told it will be paid back.',
      OFFICIAL,
      'Report the letter so others can be warned.',
    ],
  },
  {
    id: 'candidate-verified-serious-payment',
    when: { role: 'candidate', verification: 'verified', band: SERIOUS, paymentDemanded: true },
    headline: 'Do not pay yet. Ask the company to confirm the payment request in writing.',
    steps: [
      'The letter matches the company records, but employers rarely ask candidates to pay.',
      OFFICIAL,
      'Ask the company why a payment is needed.',
    ],
  },
  {
    id: 'candidate-mild-payment',
    when: {
      role: 'candidate',
      verification: ['unverified', 'verified'],
      band: MILD,
      paymentDemanded: true,
    },
    headline: 'Do not pay yet. Ask the company why a payment is needed.',
    steps: [OFFICIAL, 'Ask for the reason in writing before you send anything.'],
  },
  {
    id: 'candidate-confirm-field',
    when: {
      role: 'candidate',
      verification: 'unverified',
      band: ALL_BANDS,
      paymentDemanded: false,
      needsConfirmation: true,
    },
    headline: 'Check one detail first. We could not read part of the letter with confidence.',
    steps: [
      'Look at the letter and confirm the detail we show you, or correct it.',
      'We compare the letter with the issuer record again after you confirm.',
      OFFICIAL,
    ],
  },
  {
    id: 'candidate-unverified-serious',
    when: { role: 'candidate', verification: 'unverified', band: SERIOUS, paymentDemanded: false },
    headline: 'Be careful. Check the company before you reply.',
    steps: [
      OFFICIAL,
      'Do not share ID or bank details yet.',
      'Read the signals listed below and ask the company about each one.',
    ],
  },
  {
    id: 'candidate-verified-serious',
    when: { role: 'candidate', verification: 'verified', band: SERIOUS, paymentDemanded: false },
    headline: 'The letter matches the company records, but some signals need a second look.',
    steps: [
      'Read the signals listed below.',
      'Ask the company to explain anything that is not clear.',
    ],
  },
  {
    id: 'candidate-unverified-medium',
    when: { role: 'candidate', verification: 'unverified', band: 'medium', paymentDemanded: false },
    headline: 'Check a few things before you accept.',
    steps: [OFFICIAL, 'Read the signals listed below.', 'Ask the company to confirm the offer.'],
  },
  {
    id: 'candidate-verified-medium',
    when: { role: 'candidate', verification: 'verified', band: 'medium', paymentDemanded: false },
    headline: 'The letter is verified. Review the signals listed below.',
    steps: ['Ask the company about anything that is not clear.'],
  },
  {
    id: 'candidate-unverified-low',
    when: { role: 'candidate', verification: 'unverified', band: 'low', paymentDemanded: false },
    headline: 'We found no strong signals, but the letter is not verified.',
    steps: [OFFICIAL, 'Ask the company to confirm the offer before you share personal details.'],
  },
  {
    id: 'candidate-verified-low',
    when: { role: 'candidate', verification: 'verified', band: 'low', paymentDemanded: false },
    headline: 'The letter is verified and we found no strong signals.',
    steps: ['Keep a copy of the letter and its code.'],
  },
];
