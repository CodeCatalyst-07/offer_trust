import { describe, expect, it } from 'vitest';
import {
  ACTION_ROWS,
  decideAction,
  findRow,
  rowMatches,
  type ActionContext,
} from '../../src/core/actions/index.js';
import { BANDS, ROLES, VERIFICATION_STATUSES, nextActionSchema } from '../../src/shared/index.js';
import { gradeLevel, verdictWordsIn } from './helpers/readability.js';

const BOOLS = [false, true] as const;

/** Every combination of role, verification, band and the three context flags. */
function allContexts(): ActionContext[] {
  const all: ActionContext[] = [];
  for (const role of ROLES)
    for (const verification of VERIFICATION_STATUSES)
      for (const band of BANDS)
        for (const paymentDemanded of BOOLS)
          for (const ownOrganisationLetter of BOOLS)
            for (const claimsLackEvidence of BOOLS) {
              all.push({
                role,
                verification,
                band,
                paymentDemanded,
                ownOrganisationLetter,
                claimsLackEvidence,
              });
            }
  return all;
}

describe('the action table', () => {
  const contexts = allContexts();

  it('covers every one of the 384 combinations', () => {
    expect(contexts).toHaveLength(4 * 3 * 4 * 2 * 2 * 2);
    const missing = contexts.filter((c) => !decideAction(c).ok);
    expect(missing, `no action for: ${JSON.stringify(missing.slice(0, 3))}`).toEqual([]);
  });

  it('returns a valid action for every combination', () => {
    for (const c of contexts) {
      const result = decideAction(c);
      expect(result.ok).toBe(true);
      if (result.ok)
        expect(nextActionSchema.safeParse(result.value).success, JSON.stringify(c)).toBe(true);
    }
  });

  it('has no row that can never be reached', () => {
    const used = new Set(contexts.map((c) => findRow(c)?.id));
    const dead = ACTION_ROWS.filter((row) => !used.has(row.id)).map((row) => row.id);
    expect(dead).toEqual([]);
  });

  it('has unique row ids and no catch-all row', () => {
    const ids = ACTION_ROWS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of ACTION_ROWS)
      expect(Object.keys(row.when).length, row.id).toBeGreaterThanOrEqual(2);
  });

  it('is deterministic', () => {
    for (const c of contexts.slice(0, 50)) expect(decideAction(c)).toEqual(decideAction(c));
  });

  it('reports a combination that has no row as an error', () => {
    const odd = { ...contexts[0]!, role: 'alien' } as unknown as ActionContext;
    expect(decideAction(odd)).toEqual({
      ok: false,
      error: expect.stringContaining('No action defined'),
    });
  });

  it('matches by list and by single value', () => {
    expect(
      rowMatches(
        { role: ['hr', 'company'], band: 'low' },
        { ...contexts[0]!, role: 'company', band: 'low' },
      ),
    ).toBe(true);
    expect(rowMatches({ role: 'hr' }, { ...contexts[0]!, role: 'company' })).toBe(false);
  });
});

describe('the required examples', () => {
  const base: ActionContext = {
    role: 'candidate',
    verification: 'unverified',
    band: 'high',
    paymentDemanded: true,
    ownOrganisationLetter: false,
    claimsLackEvidence: false,
  };

  it('tells a candidate to not pay, check the company and report it', () => {
    const result = decideAction(base);
    expect(result.ok && result.value.headline).toBe(
      'Do not pay. Check the company on its official website; report it',
    );
  });

  it('tells HR that its template may be cloned', () => {
    const result = decideAction({
      ...base,
      role: 'hr',
      verification: 'mismatch',
      band: 'critical',
      ownOrganisationLetter: true,
    });
    expect(result.ok && result.value.headline).toBe(
      'Your template may be cloned: open an impersonation notice',
    );
  });

  it('asks a moderator for evidence when claims lack it', () => {
    const result = decideAction({ ...base, role: 'moderator', claimsLackEvidence: true });
    expect(result.ok && result.value.id).toBe('moderator-lacks-evidence');
  });

  it('treats a company the same way for its own cloned letter', () => {
    const result = decideAction({
      ...base,
      role: 'company',
      verification: 'mismatch',
      band: 'critical',
      ownOrganisationLetter: true,
    });
    expect(result.ok && result.value.id).toBe('company-mismatch-own');
  });
});

describe('the wording', () => {
  it.each(ACTION_ROWS.map((r) => [r.id, r] as const))('%s is calm and plain', (_id, row) => {
    const all = [row.headline, ...row.steps];
    expect(verdictWordsIn(all.join(' '))).toEqual([]);
    for (const text of all) {
      expect(text).not.toMatch(/\b[A-Z]{4,}\b/u);
      expect(text).not.toContain('!');
      expect(text.length).toBeLessThanOrEqual(200);
    }
    expect(gradeLevel(all.join(' '))).toBeLessThanOrEqual(10);
  });
});
