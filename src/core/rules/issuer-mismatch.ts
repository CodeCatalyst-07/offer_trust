import type { Evidence, VerificationReason } from '../../shared/index.js';
import { leadingQuote, makeFlag } from '../flags.js';
import type { Rule, RuleContext } from './types.js';

const FIELD_LABELS: Readonly<Record<string, string>> = {
  candidateName: 'candidate name',
  companyName: 'company name',
  roleTitle: 'job title',
  currency: 'currency',
  baseSalary: 'base salary',
  totalCompensation: 'total pay',
  payComponents: 'pay parts',
  offerDate: 'offer date',
  joiningDate: 'joining date',
  acceptanceDeadline: 'acceptance deadline',
  signatoryName: 'signatory',
  registrationNumber: 'registration number',
};

const CODE_DETAIL: Readonly<Partial<Record<VerificationReason, string>>> = {
  code_absent: 'the code is missing',
  code_malformed: 'the code is not shaped like an issuer code',
  code_misread:
    'the code could not be read as a valid code, so it may be a typing or scanning error',
  code_not_matching: 'the code is not the one registered for this letter',
};

function detailOf(reasons: readonly VerificationReason[], fields: readonly string[]): string {
  const parts: string[] = [];
  for (const reason of reasons) {
    const text = CODE_DETAIL[reason];
    if (text !== undefined) parts.push(text);
  }
  if (fields.length > 0)
    parts.push(`different ${fields.map((f) => FIELD_LABELS[f] ?? f).join(', ')}`);
  return parts.join('; ');
}

function evidenceOf(ctx: RuleContext, names: readonly string[]): Evidence[] {
  const out: Evidence[] = [];
  for (const field of names) {
    const quote = ctx.source.values[field];
    if (quote !== undefined) out.push({ field, quote: quote.slice(0, 200) });
  }
  return out.length > 0 ? out : [{ field: 'text', quote: leadingQuote(ctx.text) }];
}

/** The letter does not agree with the issuer's record, or copies a registered template from a stranger. */
export const issuerMismatch: Rule = (ctx) => {
  const v = ctx.verification;
  if (v.status !== 'mismatch') return [];
  if (v.reasons.includes('impersonation')) {
    const flag = makeFlag(ctx.source, 'issuer_impersonation', evidenceOf(ctx, ['senderEmail']));
    return flag ? [flag] : [];
  }
  const names = v.diffs.filter((d) => d.needsConfirmation !== true).map((d) => d.field);
  const codeProblem = v.reasons.some((r) => r.startsWith('code_'));
  const evidence = evidenceOf(ctx, codeProblem ? ['issuerCode', ...names] : names);
  const flag = makeFlag(ctx.source, 'issuer_mismatch', evidence, {
    vars: { detail: detailOf(v.reasons, names) },
  });
  return flag ? [flag] : [];
};
