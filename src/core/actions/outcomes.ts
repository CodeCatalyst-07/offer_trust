import type { RiskBand, VerificationResult, VerificationStatus } from '../../shared/index.js';
import { BANDS } from '../../shared/index.js';
import { RULESET } from '../ruleset/index.js';
import { bandFor } from '../scoring/index.js';
import { decideAction } from './decide.js';

/** How the letter compared with the issuer's records. One entry for each way that can end. */
export const VERIFICATION_KINDS = [
  'matched',
  'needs_confirmation',
  'too_short',
  'no_record',
  'template_known_domain',
  'fields_differ',
  'code_problem',
  'impersonation',
] as const;
export type VerificationKind = (typeof VERIFICATION_KINDS)[number];

/** Hard stops, as `deriveHardStops` names them, and the two together. */
export const HARD_STOP_KINDS = [
  'none',
  'issuer_mismatch',
  'blacklist_with_payment',
  'both',
] as const;
export type HardStopKind = (typeof HARD_STOP_KINDS)[number];

export type Outcome = 'Verified' | 'Mismatch' | 'Unverified';

/** The verification result that `verifyOffer` gives for each kind. */
const RESULTS: Readonly<Record<VerificationKind, Pick<VerificationResult, 'status' | 'reasons'>>> =
  {
    matched: { status: 'verified', reasons: ['matched'] },
    needs_confirmation: { status: 'unverified', reasons: ['needs_confirmation'] },
    too_short: { status: 'unverified', reasons: ['too_short'] },
    no_record: { status: 'unverified', reasons: ['no_record'] },
    template_known_domain: { status: 'unverified', reasons: ['template_known_domain'] },
    fields_differ: { status: 'mismatch', reasons: ['fields_differ'] },
    code_problem: { status: 'mismatch', reasons: ['code_absent'] },
    impersonation: { status: 'mismatch', reasons: ['impersonation'] },
  };

const OUTCOME: Readonly<Record<VerificationStatus, Outcome>> = {
  verified: 'Verified',
  mismatch: 'Mismatch',
  unverified: 'Unverified',
};

export interface OutcomeRow {
  readonly verification: VerificationKind;
  readonly band: RiskBand;
  readonly hardStop: HardStopKind;
  /** False when the code can never produce this combination. */
  readonly reachable: boolean;
  readonly outcome: Outcome;
  /** The candidate's action when the letter does not demand a fee. Null when that cannot happen. */
  readonly actionWithoutFee: string | null;
  /** The candidate's action when the letter demands a fee. */
  readonly actionWithFee: string | null;
  /** Why the combination is unreachable, or something worth knowing about it. */
  readonly note: string;
}

const FEE_SIGNALS = ['payment_demand', 'fake_check_overpayment'];
const BAND_ORDER: readonly RiskBand[] = BANDS;

/**
 * The lowest band a letter that demands a fee can have. A fee flag has a weight, so the score is
 * at least that weight (risk only grows as flags are added). With today's weights this is `high`.
 */
function lowestBandWithFee(): RiskBand {
  const weights = RULESET.signals.filter((s) => FEE_SIGNALS.includes(s.id)).map((s) => s.weight);
  return bandFor(Math.min(...weights), [], RULESET.scoring);
}

const hasIssuerStop = (stop: HardStopKind): boolean =>
  stop === 'issuer_mismatch' || stop === 'both';
const hasBlacklistStop = (stop: HardStopKind): boolean =>
  stop === 'blacklist_with_payment' || stop === 'both';

/**
 * Whether the pipeline can end in this combination, and a note when something is worth knowing.
 *
 * - A hard stop makes the band critical (`bandFor`).
 * - The issuer hard stop comes from the issuer flags, which are raised only on a mismatch.
 *   A mismatch with no issuer stop happens only when the letter is too short to quote
 *   (under four characters), because a flag with no evidence is not made.
 * - The blacklist stop needs a payment demand, so a fee is always demanded when it is present.
 */
function judge(
  kind: VerificationKind,
  band: RiskBand,
  stop: HardStopKind,
): { reachable: boolean; note: string } {
  const mismatch = RESULTS[kind].status === 'mismatch';
  if (hasIssuerStop(stop) && !mismatch) {
    return { reachable: false, note: 'An issuer hard stop needs a mismatch.' };
  }
  if (stop !== 'none' && band !== 'critical') {
    return { reachable: false, note: 'A hard stop always gives the critical band.' };
  }
  if (mismatch && !hasIssuerStop(stop)) {
    return {
      reachable: false,
      note: 'A mismatch only happens when the letter reaches the minimum analyzable length, so an issuer hard stop always fires.',
    };
  }
  return { reachable: true, note: '' };
}

/** One row for every combination of verification result, risk band and hard-stop type. */
export function outcomeRows(): OutcomeRow[] {
  const rows: OutcomeRow[] = [];
  for (const verification of VERIFICATION_KINDS) {
    const { status, reasons } = RESULTS[verification];
    for (const band of BANDS) {
      for (const hardStop of HARD_STOP_KINDS) {
        const { reachable, note } = judge(verification, band, hardStop);
        const feeIsPossible = BAND_ORDER.indexOf(band) >= BAND_ORDER.indexOf(lowestBandWithFee());
        const action = (paymentDemanded: boolean): { id: string; secondary?: string } | null => {
          if (!reachable) return null;
          if (paymentDemanded && !feeIsPossible) return null;
          // The blacklist stop is only ever raised together with a payment demand.
          if (hasBlacklistStop(hardStop) && !paymentDemanded) return null;
          const result = decideAction({
            role: 'candidate',
            verification: status,
            band,
            paymentDemanded,
            ownOrganisationLetter: false,
            claimsLackEvidence: false,
            needsConfirmation: reasons.includes('needs_confirmation'),
            tooShort: verification === 'too_short',
          });
          if (!result.ok) return null;
          return result.value.secondary
            ? { id: result.value.id, secondary: result.value.secondary.id }
            : { id: result.value.id };
        };
        const withoutFee = action(false);
        const withFee = action(true);
        const secondaryIds = [
          ...new Set(
            [withoutFee?.secondary, withFee?.secondary].filter(
              (s): s is string => s !== undefined,
            ),
          ),
        ];
        const extraNotes = [
          note === '' && !feeIsPossible
            ? 'A fee demand alone already gives a higher band, so no action for a fee is listed.'
            : note,
          ...(secondaryIds.length > 0 ? [`Secondary action: ${secondaryIds.join(', ')}.`] : []),
        ].filter((n) => n !== '');
        rows.push({
          verification,
          band,
          hardStop,
          reachable,
          outcome: OUTCOME[status],
          actionWithoutFee: withoutFee?.id ?? null,
          actionWithFee: withFee?.id ?? null,
          note: extraNotes.join(' '),
        });
      }
    }
  }
  return rows;
}

const cell = (text: string | null): string => (text === null ? '-' : text.replaceAll('|', '\\|'));

/**
 * Renders docs/OUTCOMES.md from the code, so the document cannot drift from it.
 * `npm run docs:outcomes` writes it and a test fails if the file is stale.
 */
export function renderOutcomesDoc(): string {
  const rows = outcomeRows();
  const reachable = rows.filter((r) => r.reachable).length;
  const lines: string[] = [
    '# Outcomes',
    '',
    '<!-- Generated by `npm run docs:outcomes` from src/core/actions. Do not edit by hand. -->',
    '',
    'Every combination of verification result, risk band and hard-stop type, with the outcome and the',
    'next action that a candidate sees. Other roles get their own actions from the same tables in',
    '`src/core/actions`.',
    '',
    '- **Outcome** is the verification status: Verified, Mismatch or Unverified. It is not a verdict about',
    '  the letter or the people behind it. A mismatch means the letter does not match the issuer record.',
    '  Unverified means we could not verify it.',
    '- **Verification result** says why: `matched`, `needs_confirmation` (a field read with low',
    '  confidence differs, so the user is asked to confirm it), `too_short` (below the minimum',
    '  analyzable length), `no_record`, `template_known_domain`,',
    '  `fields_differ`, `code_problem` (the code is missing, malformed, misread or wrong) and',
    '  `impersonation` (a registered template sent from an unverified domain).',
    '- **Hard stop** is `issuer_mismatch`, `blacklist_with_payment` (a listed identifier together with a',
    '  payment demand), both, or none. Any hard stop gives the critical band.',
    '- **Action without a fee** and **action with a fee** differ because the action also depends on',
    '  whether the letter demands a payment. A dash means the combination cannot occur.',
    '- A fee demand alone gives at least the band set by the ruleset weights, so lower bands list no',
    '  action for a fee.',
    `- ${rows.length} combinations, ${reachable} of them reachable.`,
    '',
    '| Verification result | Band | Hard stop | Outcome | Action without a fee | Action with a fee | Note |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => {
      const outcome = r.reachable ? r.outcome : `${r.outcome} (not reachable)`;
      return `| \`${r.verification}\` | ${r.band} | ${r.hardStop} | ${outcome} | ${cell(r.actionWithoutFee)} | ${cell(r.actionWithFee)} | ${cell(r.note === '' ? null : r.note)} |`;
    }),
    '',
  ];
  return lines.join('\n');
}
