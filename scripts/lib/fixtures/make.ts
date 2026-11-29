import type { OfferFields, Role } from '../../../src/shared/index.js';
import type { Fixture, FixtureInput, FixtureLabel, Group, Klass } from '../fixture-label.js';
import { prune } from './letter.js';
import type { Company } from './world.js';

type KnownBad = NonNullable<FixtureInput['knownBad']>;

export interface Spec {
  readonly n: number;
  readonly slug: string;
  readonly klass: Klass;
  readonly level?: 1 | 2;
  readonly heldOut?: boolean;
  /** Only for letters after the first fifty. */
  readonly group?: Group;
  readonly description: string;
  /** Signals the letter was written to contain. */
  readonly intended?: readonly string[];
  readonly expect?: FixtureLabel['expect'];
  readonly letter: { text: string; fields: OfferFields };
  readonly role?: Role;
  readonly receivedVia?: FixtureInput['receivedVia'];
  readonly own?: boolean;
  /** Registers this letter with the issuer under the given code. */
  readonly record?: { company: Company; code: string; overrides?: OfferFields };
  readonly templates?: NonNullable<FixtureInput['registeredTemplates']>;
  readonly known?: NonNullable<FixtureInput['knownFixtures']>;
  readonly knownBad?: KnownBad;
  readonly verifiedDomains?: readonly string[];
}

const pad = (n: number): string => String(n).padStart(3, '0');

/** The id of a fixture, as used in file names and in references from other fixtures. */
export const fixtureId = (n: number, slug: string): string => `${pad(n)}-${slug}`;

/** The fields an issuer registers for a letter: the ones that can be compared. */
function registeredFields(fields: OfferFields): OfferFields {
  const keys = [
    'candidateName',
    'companyName',
    'roleTitle',
    'currency',
    'baseSalary',
    'totalCompensation',
    'payComponents',
    'offerDate',
    'joiningDate',
    'acceptanceDeadline',
    'signatoryName',
  ] as const;
  const out: OfferFields = {};
  for (const key of keys) {
    const value = fields[key];
    if (value !== undefined) Object.assign(out, { [key]: value });
  }
  return out;
}

/** Builds a fixture (letter text and label) from a short specification. */
export function make(spec: Spec): Fixture {
  const input: FixtureInput = prune({
    role: spec.role ?? 'candidate',
    receivedVia: spec.receivedVia ?? 'email',
    fields: spec.letter.fields,
    ownOrganisationLetter: spec.own,
    issuerRecord: spec.record
      ? {
          orgKey: spec.record.company.key,
          code: spec.record.code,
          fields: { ...registeredFields(spec.letter.fields), ...spec.record.overrides },
          verifiedDomains: [spec.record.company.domain],
        }
      : undefined,
    registeredTemplates: spec.templates,
    knownFixtures: spec.known,
    knownBad: spec.knownBad,
    verifiedDomains: spec.verifiedDomains ? [...spec.verifiedDomains] : undefined,
  });
  const label: FixtureLabel = {
    id: fixtureId(spec.n, spec.slug),
    klass: spec.klass,
    level: spec.level ?? null,
    heldOut: spec.group ? spec.group.startsWith('held-out') : (spec.heldOut ?? false),
    ...(spec.group ? { group: spec.group } : {}),
    description: spec.description,
    intendedSignals: [...(spec.intended ?? [])],
    expect: spec.expect ?? {},
    input,
  };
  return { label, text: spec.letter.text };
}
