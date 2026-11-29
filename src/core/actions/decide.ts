import { err, ok, type NextAction, type Result } from '../../shared/index.js';
import { CANDIDATE_ROWS } from './table-candidate.js';
import { MODERATOR_ROWS } from './table-moderator.js';
import { ORG_ROWS } from './table-org.js';
import type { ActionContext, ActionRow, ActionWhen, Condition } from './types.js';

/** Every row, in the order they are checked. There is no catch-all row. */
export const ACTION_ROWS: readonly ActionRow[] = [
  ...CANDIDATE_ROWS,
  ...ORG_ROWS,
  ...MODERATOR_ROWS,
];

const includes = <T>(condition: Condition<T> | undefined, value: T): boolean =>
  condition === undefined ||
  (Array.isArray(condition) ? (condition as readonly T[]).includes(value) : condition === value);

/** True when the row's condition covers the context. */
export function rowMatches(when: ActionWhen, ctx: ActionContext): boolean {
  return (
    includes(when.role, ctx.role) &&
    includes(when.verification, ctx.verification) &&
    includes(when.band, ctx.band) &&
    includes(when.paymentDemanded, ctx.paymentDemanded) &&
    includes(when.ownOrganisationLetter, ctx.ownOrganisationLetter) &&
    includes(when.claimsLackEvidence, ctx.claimsLackEvidence) &&
    includes(when.needsConfirmation, ctx.needsConfirmation) &&
    includes(when.tooShort, ctx.tooShort)
  );
}

/** The row that applies to the context, or undefined. */
export function findRow(ctx: ActionContext): ActionRow | undefined {
  return ACTION_ROWS.find((row) => rowMatches(row.when, ctx));
}

/**
 * The next best action for a person, from a table. A combination with no row is an error,
 * and a test lists every combination to make sure that never happens.
 */
export function decideAction(ctx: ActionContext): Result<NextAction, string> {
  const row = findRow(ctx);
  if (!row) return err(`No action defined for ${JSON.stringify(ctx)}`);
  return ok({ id: row.id, headline: row.headline, steps: [...row.steps] });
}
