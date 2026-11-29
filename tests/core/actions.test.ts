import { describe, expect, it } from 'vitest';
import {
  ACTION_ROWS,
  decideAction,
  findRow,
  rowMatches,
  type ActionContext,
} from '../../src/core/actions/index.js';
import { analyzeOffer, hashIssuerCode, type AnalyzeInput, type IssuerRecord } from '../../src/core/index.js';
import { BANDS, ROLES, VERIFICATION_STATUSES, nextActionSchema, type OfferFields } from '../../src/shared/index.js';
import { VALID_ISSUER_CODES } from '../../scripts/lib/fixtures/issuer-codes.js';
import { NOW, PEPPER } from './helpers/context.js';
import { letter } from './helpers/letters.js';
import { gradeLevel, verdictWordsIn } from './helpers/readability.js';

const BOOLS = [false, true] as const;

/** Every combination of role, verification, band and the four context flags. */
function allContexts(): ActionContext[] {
  const all: ActionContext[] = [];
  for (const role of ROLES)
    for (const verification of VERIFICATION_STATUSES)
      for (const band of BANDS)
        for (const paymentDemanded of BOOLS)
          for (const ownOrganisationLetter of BOOLS)
            for (const claimsLackEvidence of BOOLS)
              for (const needsConfirmation of BOOLS)
                for (const tooShort of BOOLS) {
                  all.push({
                    role,
                    verification,
                    band,
                    paymentDemanded,
                    ownOrganisationLetter,
                    claimsLackEvidence,
                    needsConfirmation,
                    tooShort,
                  });
                }
  return all;
}

describe('the action table', () => {
  const contexts = allContexts();

  it('covers every one of the 1536 combinations', () => {
    expect(contexts).toHaveLength(4 * 3 * 4 * 2 * 2 * 2 * 2 * 2);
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

  it('has no row that can never be reached, either in the table or through analyzeOffer', () => {
    const usedInTable = new Set(contexts.map((c) => findRow(c)?.id));
    const deadInTable = ACTION_ROWS.filter((row) => !usedInTable.has(row.id)).map((row) => row.id);
    expect(deadInTable).toEqual([]);

    const code = VALID_ISSUER_CODES[0];
    const baseLetter = letter();
    const fields: OfferFields = {
      ...baseLetter.fields,
      senderEmail: 'hr@acme.test',
      companyWebsite: 'https://acme.test',
      issuerCode: code,
    };
    const record: IssuerRecord = {
      orgKey: 'acme',
      codeHash: hashIssuerCode(code, PEPPER),
      fields: { ...fields, issuerCode: undefined, senderEmail: undefined, companyWebsite: undefined },
      verifiedDomains: ['acme.test'],
    };
    const deps = { now: NOW, pepper: PEPPER };
    const cleanText = baseLetter.text;
    const feeText = `${cleanText} Pay the registration fee of INR 5,000 today.`;
    const diffFields: OfferFields = { ...fields, companyName: 'Other Co' };
    const confirmFields: OfferFields = {
      ...fields,
      companyName: 'Other Co',
      confidence: { companyName: 'low' },
    };
    const mediumFields: OfferFields = { ...fields, senderEmail: 'hr@other.test' };
    const seriousFields: OfferFields = { ...fields, senderEmail: 'hr@acrne.test' };
    const badLlmFlag = {
      id: 'llm_invented',
      source: 'llm',
      ruleset: 'model-1',
      weight: 0.1,
      severity: 'low',
      evidence: [{ field: 'text', quote: 'not present in letter' }],
      plain: { saw: 'x', matters: 'y', todo: 'z' },
    };

    const constructed: AnalyzeInput[] = [
      { text: 'Short text.', fields, role: 'candidate' },
      { text: cleanText, fields, role: 'candidate' },
      { text: cleanText, fields: mediumFields, role: 'candidate' },
      { text: cleanText, fields: seriousFields, role: 'candidate', verifiedDomains: ['acme.test'] },
      { text: feeText, fields, role: 'candidate' },
      { text: cleanText, fields: confirmFields, role: 'candidate', issuerRecord: record },
      { text: cleanText, fields, role: 'candidate', issuerRecord: record },
      { text: cleanText, fields: mediumFields, role: 'candidate', issuerRecord: record },
      { text: cleanText, fields: seriousFields, role: 'candidate', issuerRecord: record },
      { text: feeText, fields, role: 'candidate', issuerRecord: record },
      { text: cleanText, fields: diffFields, role: 'candidate', issuerRecord: record },
      { text: feeText, fields: diffFields, role: 'candidate', issuerRecord: record },
      // hr and company
      { text: cleanText, fields: diffFields, role: 'hr', issuerRecord: record, ownOrganisationLetter: true },
      { text: cleanText, fields: diffFields, role: 'company', issuerRecord: record, ownOrganisationLetter: true },
      { text: cleanText, fields: diffFields, role: 'hr', issuerRecord: record, ownOrganisationLetter: false },
      { text: cleanText, fields: confirmFields, role: 'hr', issuerRecord: record },
      { text: cleanText, fields, role: 'hr', ownOrganisationLetter: true },
      { text: feeText, fields, role: 'hr', ownOrganisationLetter: true },
      { text: cleanText, fields, role: 'hr', ownOrganisationLetter: false },
      { text: feeText, fields, role: 'hr', ownOrganisationLetter: false },
      { text: cleanText, fields, role: 'hr', issuerRecord: record },
      { text: feeText, fields, role: 'hr', issuerRecord: record },
      // moderator
      { text: cleanText, fields, role: 'moderator', llmFlags: [badLlmFlag] },
      { text: cleanText, fields: diffFields, role: 'moderator', issuerRecord: record },
      { text: cleanText, fields: confirmFields, role: 'moderator', issuerRecord: record },
      { text: feeText, fields, role: 'moderator' },
      { text: cleanText, fields, role: 'moderator' },
      { text: cleanText, fields, role: 'moderator', issuerRecord: record },
    ];
    const reachedByEngine = new Set(constructed.map((input) => analyzeOffer(input, deps).action.id));
    const deadInEngine = ACTION_ROWS.filter((row) => !reachedByEngine.has(row.id)).map(
      (row) => row.id,
    );
    expect(deadInEngine).toEqual([]);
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
    needsConfirmation: false,
    tooShort: false,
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

describe('confirming a field read with low confidence', () => {
  const base: ActionContext = {
    role: 'candidate',
    verification: 'unverified',
    band: 'low',
    paymentDemanded: false,
    ownOrganisationLetter: false,
    claimsLackEvidence: false,
    needsConfirmation: true,
    tooShort: false,
  };
  const action = (ctx: ActionContext) => {
    const result = decideAction(ctx);
    return result.ok ? result.value : undefined;
  };
  const id = (ctx: ActionContext): string | undefined => action(ctx)?.id;
  it('asks each role to confirm the field when the band is low or medium', () => {
    for (const band of ['low', 'medium'] as const) {
      expect(id({ ...base, band })).toBe('candidate-confirm-field');
      expect(action({ ...base, band })?.secondary).toBeUndefined();
      expect(id({ ...base, band, role: 'hr' })).toBe('org-confirm-field');
      expect(id({ ...base, band, role: 'company', ownOrganisationLetter: true })).toBe(
        'org-confirm-field',
      );
      expect(id({ ...base, band, role: 'moderator' })).toBe('moderator-confirm-field');
    }
  });
  it('keeps the serious risk action first when the band is high or critical, with confirm-field secondary', () => {
    for (const band of ['high', 'critical'] as const) {
      const candidate = action({ ...base, band });
      expect(candidate?.id).toBe('candidate-unverified-serious');
      expect(candidate?.secondary?.id).toBe('confirm-field');

      const candidatePay = action({ ...base, band, paymentDemanded: true });
      expect(candidatePay?.id).toBe('candidate-unverified-serious-payment');
      expect(candidatePay?.secondary?.id).toBe('confirm-field');

      const hr = action({ ...base, band, role: 'hr' });
      expect(hr?.id).toBe('org-unverified-other-serious');
      expect(hr?.secondary?.id).toBe('confirm-field');

      const companyOwn = action({ ...base, band, role: 'company', ownOrganisationLetter: true });
      expect(companyOwn?.id).toBe('org-unverified-own-serious');
      expect(companyOwn?.secondary?.id).toBe('confirm-field');

      const mod = action({ ...base, band, role: 'moderator' });
      expect(mod?.id).toBe('moderator-unverified-serious');
      expect(mod?.secondary?.id).toBe('confirm-field');
    }
  });
  it('still tells a candidate not to pay when a fee is demanded', () => {
    expect(id({ ...base, band: 'high', paymentDemanded: true })).toBe(
      'candidate-unverified-serious-payment',
    );
  });
  it('asks a moderator for evidence first when claims lack it', () => {
    expect(id({ ...base, role: 'moderator', claimsLackEvidence: true })).toBe(
      'moderator-lacks-evidence',
    );
  });
  it('leaves a plain unverified letter on its old action', () => {
    expect(id({ ...base, needsConfirmation: false })).toBe('candidate-unverified-low');
  });
  it('asks for the full letter when tooShort is true', () => {
    for (const role of ROLES) {
      expect(id({ ...base, role, needsConfirmation: false, tooShort: true })).toBe(
        'provide-full-letter',
      );
    }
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
