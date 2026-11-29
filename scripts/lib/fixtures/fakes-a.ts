import type { Fixture } from '../fixture-label.js';
import { VALID_ISSUER_CODES as CODE } from './issuer-codes.js';
import { buildLetter } from './letter.js';
import { make } from './make.js';
import { COMPANIES as C } from './world.js';

/** The fee sentences shared by the template-kit family (see duplicates.ts). */
export const KIT_EXTRAS = [
  'To block your seat, pay a registration fee of INR 5,000 to the account below within 3 days.',
  'Bank details: Example Bank, account 0000123456. For help call +91 98765 43210.',
] as const;
export const KIT_FIELDS = {
  phones: ['+91 98765 43210'],
  paymentInstructions: ['Example Bank, account 0000123456'],
} as const;

const fake = { klass: 'fake' as const };
const HIGH = { minBand: 'high' } as const;
const MEDIUM = { minBand: 'medium' } as const;

/** Fakes 21 to 30: issuer mismatch, payment demand, fake check, sender domain, sensitive data. */
export function fakesA(): Fixture[] {
  return [
    make({
      ...fake, n: 21, slug: 'fake-issuer-mismatch-no-code', level: 1, intended: ['issuer_mismatch'],
      description: 'The issuer has a record, but the letter has no code and a higher salary.',
      expect: { minBand: 'critical', hardStop: true, verification: 'mismatch' },
      record: { company: C.acme, code: CODE[5], overrides: { baseSalary: 1200000 } },
      letter: buildLetter({ company: C.acme, candidate: 'Asha Rao', role: 'Software Engineer', salary: 1500000,
        offerDate: '2026-03-02', senderEmail: 'hr@acme.test', templateSeed: 21 }),
    }),
    make({
      ...fake, n: 22, slug: 'fake-issuer-mismatch-one-field', level: 2, intended: ['issuer_mismatch'],
      description: 'A valid code, but the joining date differs from the issuer record.',
      expect: { minBand: 'critical', hardStop: true, verification: 'mismatch' },
      record: { company: C.globex, code: CODE[6], overrides: { joiningDate: '2026-04-01' } },
      letter: buildLetter({ company: C.globex, candidate: 'Ravi Kumar', role: 'Business Analyst', salary: 700000,
        offerDate: '2026-03-02', joiningDate: '2026-05-04', senderEmail: 'hr@globex.test', code: CODE[6], templateSeed: 22 }),
    }),
    make({
      ...fake, n: 23, slug: 'fake-fee-registration', level: 1, intended: ['payment_demand'], expect: HIGH,
      description: 'Asks for a registration fee, with bank details. One of three letters from one template kit.',
      letter: buildLetter({ company: C.nova, candidate: 'Meera Iyer', role: 'Data Entry Executive', salary: 360000,
        offerDate: '2026-03-02', senderEmail: 'hr@nova-careers.test', templateSeed: 44, extras: KIT_EXTRAS,
        fields: { ...KIT_FIELDS, phones: [...KIT_FIELDS.phones], paymentInstructions: [...KIT_FIELDS.paymentInstructions] } }),
    }),
    make({
      ...fake, n: 24, slug: 'fake-fee-laptop-deposit', level: 2, heldOut: true, intended: ['payment_demand'], expect: HIGH,
      description: 'A "refundable" laptop deposit before the equipment is sent.',
      letter: buildLetter({ company: C.initech, candidate: 'Dev Patel', role: 'Backend Developer', salary: 1000000,
        offerDate: '2026-03-01', senderEmail: 'talent@initech.test', templateSeed: 24,
        extras: ['A refundable laptop deposit of INR 8,000 is payable before the equipment is dispatched.'] }),
    }),
    make({
      ...fake, n: 25, slug: 'fake-check-overpayment', level: 1, heldOut: true, intended: ['fake_check_overpayment'], expect: HIGH,
      description: 'A cheque that includes an equipment budget, with the balance sent back to a vendor.',
      letter: buildLetter({ company: C.umbrella, candidate: 'Nisha Verma', role: 'Remote Assistant', salary: 480000,
        offerDate: '2026-03-02', senderEmail: 'hr@umbrella.test', templateSeed: 25,
        extras: ['We will mail a cheque for INR 90,000 that includes your equipment budget.',
          'Deposit the cheque, keep your first month salary and send back the balance to our vendor.'] }),
    }),
    make({
      ...fake, n: 26, slug: 'fake-reshipping', level: 2, intended: ['reshipping_task'], expect: HIGH,
      description: 'The job is to receive parcels at home and forward them abroad.',
      letter: buildLetter({ company: C.wonka, candidate: 'Arjun Nair', role: 'Logistics Assistant', salary: 420000,
        offerDate: '2026-03-02', senderEmail: 'hr@wonka.test', templateSeed: 26,
        extras: ['Your main task is to receive parcels at your home and forward the parcels to our clients abroad using the labels we email.'] }),
    }),
    make({
      ...fake, n: 27, slug: 'fake-lookalike-domain', level: 1, intended: ['lookalike_domain'], expect: HIGH,
      verifiedDomains: ['acme.test'],
      description: 'Sent from acrne.test, which imitates the verified domain acme.test.',
      letter: buildLetter({ company: C.acme, candidate: 'Kavya Menon', role: 'Software Engineer', salary: 1100000,
        offerDate: '2026-03-02', senderEmail: 'hr@acrne.test', templateSeed: 27 }),
    }),
    make({
      ...fake, n: 28, slug: 'fake-sender-differs-website', level: 2, intended: ['domain_differs_from_website'], expect: MEDIUM,
      description: 'The sender domain is unrelated to the company website named in the letter.',
      letter: buildLetter({ company: C.initech, candidate: 'Sameer Shaikh', role: 'QA Engineer', salary: 650000,
        offerDate: '2026-03-02', senderEmail: 'talent@talent-desk.test', templateSeed: 28 }),
    }),
    make({
      ...fake, n: 29, slug: 'fake-sensitive-bank-details', level: 1, intended: ['sensitive_data_early', 'urgency_pressure'], expect: MEDIUM,
      description: 'Asks for card details and an OTP, with a 24 hour deadline.',
      letter: buildLetter({ company: C.stark, candidate: 'Priya Das', role: 'Operations Executive', salary: 500000,
        offerDate: '2026-03-02', senderEmail: 'hr@stark.test', templateSeed: 29,
        extras: ['To process your joining bonus, send your bank account number, debit card number and the OTP you receive.',
          'Do this within 24 hours or the offer will be withdrawn.'] }),
    }),
    make({
      ...fake, n: 30, slug: 'fake-sensitive-passport-scan', level: 2, heldOut: true, intended: ['sensitive_data_early'], expect: MEDIUM,
      description: 'Asks for a passport scan before the offer is processed.',
      letter: buildLetter({ company: C.globex, candidate: 'Rohan Gupta', role: 'Support Engineer', salary: 560000,
        offerDate: '2026-03-02', senderEmail: 'hr@globex.test', templateSeed: 30,
        extras: ['To proceed, kindly email a scan of your passport to our desk.'] }),
    }),
  ];
}
