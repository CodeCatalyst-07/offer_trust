import type { Fixture } from '../fixture-label.js';
import { KIT_EXTRAS, KIT_FIELDS } from './fakes-a.js';
import { VALID_ISSUER_CODES as CODE } from './issuer-codes.js';
import { buildLetter } from './letter.js';
import { fixtureId, make } from './make.js';
import { COMPANIES as C } from './world.js';

const dup = { klass: 'duplicate' as const };
const kitFields = {
  phones: [...KIT_FIELDS.phones],
  paymentInstructions: [...KIT_FIELDS.paymentInstructions],
};

function byNumber(all: readonly Fixture[], n: number): Fixture {
  const found = all.find((f) => f.label.id.startsWith(`${String(n).padStart(3, '0')}-`));
  if (!found) throw new Error(`Fixture ${n} not found`);
  return found;
}

/** Six cases of copies, templates and reused contact details. They refer to fixtures built earlier. */
export function duplicateFixtures(earlier: readonly Fixture[]): Fixture[] {
  const plain = byNumber(earlier, 3); // an ordinary letter
  const portal = byNumber(earlier, 4);
  const real = byNumber(earlier, 1); // a verified letter whose template is registered
  const kitFirst = byNumber(earlier, 23);
  const withoutName = { ...plain.label.input.fields, candidateName: undefined };

  const kit = {
    extras: KIT_EXTRAS,
    templateSeed: 44,
    role: 'Data Entry Executive',
    fields: kitFields,
  };

  return [
    make({
      ...dup, n: 41, slug: 'dup-exact-copy', intended: ['duplicate_exact'], expect: { minBand: 'medium' },
      description: 'The same text as letter 3, submitted with no candidate name.',
      known: [{ fixtureId: plain.label.id }],
      letter: { text: plain.text, fields: withoutName },
    }),
    make({
      ...dup, n: 42, slug: 'dup-near-copy', intended: ['duplicate_near'], expect: { minBand: 'medium' },
      description: 'Letter 3 with one word changed ("ten to six"), submitted with no candidate name.',
      known: [{ fixtureId: plain.label.id }],
      letter: { text: plain.text.replace('nine to six', 'ten to six'), fields: withoutName },
    }),
    make({
      ...dup, n: 43, slug: 'dup-same-letter-other-candidate', intended: ['same_letter_other_candidate'],
      expect: { minBand: 'medium' }, receivedVia: 'portal',
      description: 'The wording of letter 4 sent to a different candidate, with no issuer record.',
      known: [{ fixtureId: portal.label.id }],
      letter: buildLetter({ company: C.umbrella, candidate: 'Rohan Gupta', role: 'Logistics Coordinator', salary: 560000,
        offerDate: '2026-02-26', templateSeed: 4 }),
    }),
    make({
      ...dup, n: 44, slug: 'dup-template-kit', intended: ['payment_demand', 'scam_kit_template', 'reused_contact'],
      expect: { minBand: 'critical' },
      description: 'The fee letter of fixture 23 under a third company name, with the same phone and account.',
      known: [{ fixtureId: kitFirst.label.id }, { fixtureId: fixtureId(45, 'dup-template-kit-sibling') }],
      letter: buildLetter({ company: C.orbit, candidate: 'Ravi Kumar', salary: 380000, offerDate: '2026-03-03',
        senderEmail: 'hr@orbit-staffing.test', ...kit }),
    }),
    make({
      ...dup, n: 45, slug: 'dup-template-kit-sibling', intended: ['payment_demand', 'reused_contact'], expect: HIGH,
      description: 'The same fee letter under a second company name, sharing its phone and account.',
      known: [{ fixtureId: kitFirst.label.id }],
      letter: buildLetter({ company: C.zenith, candidate: 'Priya Das', salary: 340000, offerDate: '2026-03-02',
        senderEmail: 'hr@zenith-hiring.test', ...kit }),
    }),
    make({
      ...dup, n: 46, slug: 'dup-template-impersonation', intended: ['issuer_impersonation', 'lookalike_domain'],
      expect: { minBand: 'critical', hardStop: true, verification: 'mismatch' }, verifiedDomains: ['acme.test'],
      description: "A copy of the registered Acme template, sent from acme-careers.test instead of acme.test.",
      templates: [{ orgKey: 'acme', fromFixture: real.label.id, verifiedDomains: ['acme.test'] }],
      letter: buildLetter({ company: C.acme, candidate: 'Kavya Menon', role: 'Software Engineer', salary: 1350000,
        offerDate: '2026-03-02', senderEmail: 'hr@acme-careers.test', code: CODE[7], templateSeed: 1 }),
    }),
  ];
}

const HIGH = { minBand: 'high' } as const;
