import type { OfferFields } from '../../../src/shared/index.js';

export interface LetterParts {
  readonly candidate?: string;
  readonly company?: string;
  readonly salary?: string;
  readonly extra?: string;
}

/** A plausible offer letter, long enough to be matched as a template (over 200 characters). */
export function letter(parts: LetterParts = {}): { text: string; fields: OfferFields } {
  const candidate = parts.candidate ?? 'Asha Rao';
  const company = parts.company ?? 'Acme Technologies Pvt Ltd';
  const salary = parts.salary ?? '12,00,000';
  const text = [
    `Dear ${candidate},`,
    `${company} is pleased to offer you the position of Software Engineer.`,
    `Your annual salary will be INR ${salary} paid monthly, subject to statutory deductions.`,
    'Your joining date is 2026-04-01 and your working hours are nine to six, Monday to Friday.',
    'This offer is subject to verification of your educational certificates on the first day.',
    'Please confirm your acceptance by replying to this letter before 2026-03-16.',
    `Yours sincerely, R. Menon, Head of Talent, ${company}. ${parts.extra ?? ''}`,
  ].join(' ');
  return { text, fields: { candidateName: candidate, companyName: company } };
}
