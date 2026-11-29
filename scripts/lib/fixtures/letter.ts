import type { OfferFields, PayComponent } from '../../../src/shared/index.js';
import { Prng } from './prng.js';
import { SIGNATORIES, addDays, baseFields, longDate, money, type Company } from './world.js';

export interface LetterSpec {
  readonly company: Company;
  readonly candidate: string;
  readonly role: string;
  readonly salary: number;
  readonly components?: readonly PayComponent[];
  readonly total?: number;
  readonly offerDate: string;
  /** Days from the offer date to the joining date. */
  readonly joinAfterDays?: number;
  /** Joining date, when it must be set exactly (for example before the offer date). */
  readonly joiningDate?: string;
  readonly deadline?: string;
  /** Show weekdays in dates, correct unless `wrongWeekday` is set. */
  readonly weekdays?: boolean;
  readonly wrongWeekday?: boolean;
  readonly senderEmail?: string;
  readonly code?: string;
  readonly signatory?: number;
  /** Paragraphs added before the closing. */
  readonly extras?: readonly string[];
  /** Seed for the wording. Letters with the same template seed share their wording. */
  readonly templateSeed: number;
  /** Overrides for the extracted fields. */
  readonly fields?: OfferFields;
}

const OPENERS = [
  'is pleased to offer you the position of {role} at our {city} office.',
  'is delighted to extend an offer of employment to you for the role of {role} in {city}.',
  'is happy to confirm your selection as {role}, based in {city}.',
] as const;
const DUTIES = [
  'You will work with the product team on planning, building and reviewing features each quarter.',
  'You will join a small team and take part in daily stand-ups, design reviews and release planning.',
  'Your day-to-day work will cover analysis, documentation and support for the wider team.',
] as const;
const CONDITIONS = [
  'This offer is subject to verification of your educational certificates on your first day.',
  'This offer depends on satisfactory reference checks, which our HR team will arrange after you accept.',
  'The terms of your employment are set out in the appointment letter that you will sign at the office.',
] as const;

/** A plain offer letter, and the fields that someone reading it would extract. */
export function buildLetter(spec: LetterSpec): { text: string; fields: OfferFields } {
  const words = new Prng(spec.templateSeed);
  const { company } = spec;
  const joining = spec.joiningDate ?? addDays(spec.offerDate, spec.joinAfterDays ?? 30);
  // Far from the fixture clock (2026-03-10), so an ordinary deadline is never "imminent".
  const deadline = spec.deadline ?? '2026-03-24';
  const signatory = SIGNATORIES[spec.signatory ?? 0] ?? SIGNATORIES[0];
  const showDay = spec.weekdays === true;
  const joinText = showDay && spec.wrongWeekday === true ? wrongDay(joining) : longDate(joining, showDay);
  const pay = money(spec.salary, company.currency);

  const lines: string[] = [];
  if (spec.senderEmail) lines.push(`From: ${company.name} HR <${spec.senderEmail}>`);
  lines.push(`Date: ${longDate(spec.offerDate, showDay)}`, `Subject: Offer of employment, ${spec.role}`, '');
  lines.push(`Dear ${spec.candidate},`, '');
  lines.push(`${company.name} ${words.pick(OPENERS).replace('{role}', spec.role).replace('{city}', company.city)}`);
  lines.push(words.pick(DUTIES), '');
  lines.push(`Your annual base salary will be ${company.currency} ${pay}, paid monthly and subject to statutory deductions.`);
  for (const c of spec.components ?? []) {
    lines.push(`${c.name}: ${company.currency} ${money(c.amount, company.currency)} (${c.period}).`);
  }
  if (spec.total !== undefined) {
    lines.push(`Your total yearly compensation is ${company.currency} ${money(spec.total, company.currency)}.`);
  }
  lines.push(`Your date of joining will be ${joinText}, and working hours are nine to six, Monday to Friday.`);
  lines.push(words.pick(CONDITIONS));
  for (const extra of spec.extras ?? []) lines.push(extra);
  lines.push('', `Please confirm your acceptance by replying to this letter on or before ${longDate(deadline)}.`);
  if (spec.code) lines.push(`Offer reference code: ${spec.code}`);
  lines.push('', 'Yours sincerely,', `${signatory.name}, ${signatory.title}`);
  lines.push(`${company.name}, ${company.address}`, `Company registration number: ${company.registration}`);

  const fields: OfferFields = {
    ...baseFields(company, spec.candidate, spec.role),
    baseSalary: spec.salary,
    offerDate: spec.offerDate,
    joiningDate: joining,
    acceptanceDeadline: deadline,
    signatoryName: signatory.name,
    signatoryTitle: signatory.title,
    ...(spec.components ? { payComponents: [...spec.components] } : {}),
    ...(spec.total === undefined ? {} : { totalCompensation: spec.total }),
    ...(spec.senderEmail ? { senderEmail: spec.senderEmail } : {}),
    ...(spec.code ? { issuerCode: spec.code } : {}),
    ...spec.fields,
  };
  return { text: lines.join('\n'), fields: prune(fields) };
}

/** A weekday that does not match the date (the next day's name). */
function wrongDay(iso: string): string {
  const real = longDate(iso, true);
  const next = longDate(addDays(iso, 1), true).split(',')[0] ?? 'Monday';
  return `${next},${real.slice(real.indexOf(',') + 1)}`;
}

/** Removes undefined values so labels serialize cleanly. */
export function prune<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
