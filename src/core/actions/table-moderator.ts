import { ALL_BANDS, MILD, SERIOUS, type ActionRow } from './types.js';

/** What a moderator should do next. Rows are checked from the top. */
export const MODERATOR_ROWS: readonly ActionRow[] = [
  {
    id: 'moderator-lacks-evidence',
    when: {
      role: 'moderator',
      verification: ['verified', 'mismatch', 'unverified'],
      band: ALL_BANDS,
      claimsLackEvidence: true,
    },
    headline: 'Some claims do not have evidence yet. Ask for the quote or document before you act.',
    steps: [
      'Ask the reporter for the exact words from the letter.',
      'Do not list any identifier until the evidence is checked.',
    ],
  },
  {
    id: 'moderator-mismatch',
    when: {
      role: 'moderator',
      verification: 'mismatch',
      band: ALL_BANDS,
      claimsLackEvidence: false,
    },
    headline: "The letter does not match the issuer's record. Review the differences.",
    steps: [
      'Compare each field that differs.',
      'Contact the issuer to confirm the record.',
      'List identifiers in the registry only after the evidence is reviewed.',
    ],
  },
  {
    id: 'moderator-confirm-field',
    when: {
      role: 'moderator',
      verification: 'unverified',
      band: ALL_BANDS,
      claimsLackEvidence: false,
      needsConfirmation: true,
    },
    headline:
      'A field that differs from the issuer record was read with low confidence. Ask for confirmation first.',
    steps: [
      'Ask the person who submitted the letter to confirm or correct the field.',
      'Do not treat the difference as a mismatch until it is confirmed.',
    ],
  },
  {
    id: 'moderator-unverified-serious',
    when: {
      role: 'moderator',
      verification: 'unverified',
      band: SERIOUS,
      claimsLackEvidence: false,
    },
    headline: 'The letter shows strong risk signals and has no issuer record. Review the evidence.',
    steps: [
      'Check that each quote appears in the letter.',
      'Decide whether the identifiers should go to the registry.',
    ],
  },
  {
    id: 'moderator-unverified-mild',
    when: { role: 'moderator', verification: 'unverified', band: MILD, claimsLackEvidence: false },
    headline: 'The letter shows few risk signals. No action is needed unless someone reports it.',
    steps: ['Keep the report open for more evidence.'],
  },
  {
    id: 'moderator-verified',
    when: {
      role: 'moderator',
      verification: 'verified',
      band: ALL_BANDS,
      claimsLackEvidence: false,
    },
    headline: 'The issuer verified this letter. Do not list its identifiers.',
    steps: ['If someone reported it, ask the issuer to explain the signals.'],
  },
];
