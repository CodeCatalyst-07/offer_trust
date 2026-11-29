import type { FieldDiff, OfferFields, PayComponent } from '../../shared/index.js';
import { canonicalIsoDate } from '../dates.js';
import { normalizeText } from '../text/normalize.js';

type Value = string | number | null;

const nameKey = (value: string): string => normalizeText(value).text;
const currencyKey = (value: string): string => value.trim().toUpperCase();
const dateKey = (value: string): string => canonicalIsoDate(value) ?? value;

const describeComponent = (c: PayComponent): string => `${nameKey(c.name)}:${c.amount}:${c.period}`;
const componentsKey = (list: readonly PayComponent[]): string =>
  list.map(describeComponent).sort().join('; ');

interface Spec {
  readonly field: string;
  /** Returns the comparable form of the field, or null when the field is absent. */
  readonly read: (fields: OfferFields) => Value;
}

const text =
  (pick: (f: OfferFields) => string | undefined, key: (v: string) => string): Spec['read'] =>
  (f) => {
    const value = pick(f);
    return value === undefined || value.trim() === '' ? null : key(value);
  };
const num =
  (pick: (f: OfferFields) => number | undefined): Spec['read'] =>
  (f) =>
    pick(f) ?? null;

/** The fields that are compared, in the order differences are reported. */
const SPECS: readonly Spec[] = [
  { field: 'candidateName', read: text((f) => f.candidateName, nameKey) },
  { field: 'companyName', read: text((f) => f.companyName, nameKey) },
  { field: 'roleTitle', read: text((f) => f.roleTitle, nameKey) },
  { field: 'currency', read: text((f) => f.currency, currencyKey) },
  { field: 'baseSalary', read: num((f) => f.baseSalary) },
  { field: 'totalCompensation', read: num((f) => f.totalCompensation) },
  {
    field: 'payComponents',
    read: (f) => (f.payComponents === undefined ? null : componentsKey(f.payComponents)),
  },
  { field: 'offerDate', read: text((f) => f.offerDate, dateKey) },
  { field: 'joiningDate', read: text((f) => f.joiningDate, dateKey) },
  { field: 'acceptanceDeadline', read: text((f) => f.acceptanceDeadline, dateKey) },
  { field: 'signatoryName', read: text((f) => f.signatoryName, nameKey) },
  { field: 'registrationNumber', read: text((f) => f.registrationNumber, nameKey) },
];

/**
 * Compares a letter's fields with the issuer's record. Only fields that the record holds are
 * checked. Amounts and currency must match exactly, dates after normalization, and names
 * ignoring case and spacing. A field that the record has but the letter lacks is a difference.
 */
export function diffFields(presented: OfferFields, expected: OfferFields): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  for (const spec of SPECS) {
    const want = spec.read(expected);
    if (want === null) continue;
    const got = spec.read(presented);
    if (got !== want) diffs.push({ field: spec.field, presented: got, expected: want });
  }
  return diffs;
}
