import type { PayComponent } from '../../../src/shared/index.js';
import type { Fixture } from '../fixture-label.js';
import { VALID_ISSUER_CODES as CODE } from './issuer-codes.js';
import { buildLetter } from './letter.js';
import { fixtureId, make } from './make.js';
import { COMPANIES as C } from './world.js';

const LOW = { maxBand: 'low' } as const;
const salary = (n: number): { salary: number } => ({ salary: n });

// Ids of the campus-drive family, which share one template (see below).
const DRIVE = [
  fixtureId(11, 'genuine-campus-drive-a'),
  fixtureId(12, 'genuine-campus-drive-b'),
  fixtureId(13, 'genuine-campus-drive-c'),
] as const;
const FOCAL = fixtureId(16, 'hard-negative-mass-hire-template');

function drive(n: number, slug: string, candidate: string, pay: number, id: string): Fixture {
  const letter = buildLetter({
    company: C.acme, candidate, role: 'Graduate Engineer Trainee', ...salary(pay),
    offerDate: '2026-03-03', joiningDate: '2026-07-01', deadline: '2026-03-24', senderEmail: 'hr@acme.test',
    extras: ['Campus drive batch 2026: please report to the Pune office on your joining date.'], templateSeed: 11,
  });
  return make({
    n, slug, klass: 'genuine', description: 'A campus-drive letter from a template that the issuer registered.',
    expect: { ...LOW, verification: 'unverified' }, letter,
    templates: [{ orgKey: 'acme', fromFixture: id, verifiedDomains: ['acme.test'] }],
    ...(n === 16 ? { known: DRIVE.map((other) => ({ fixtureId: other })) } : {}),
  });
}

const parts = (items: [string, number][]): PayComponent[] =>
  items.map(([name, amount]) => ({ name, amount, period: 'monthly' }));

/** Twenty genuine letters. Five are hard negatives that look risky on the surface. */
export function genuineFixtures(): Fixture[] {
  const base = { klass: 'genuine' as const, expect: { ...LOW, verification: 'unverified' as const } };
  return [
    make({ ...base, n: 1, slug: 'genuine-verified-engineer', description: 'Verified against the issuer record.',
      expect: { ...LOW, verification: 'verified' }, record: { company: C.acme, code: CODE[0] },
      letter: buildLetter({ company: C.acme, candidate: 'Asha Rao', role: 'Software Engineer', ...salary(1200000),
        offerDate: '2026-03-02', senderEmail: 'hr@acme.test', code: CODE[0], templateSeed: 1 }) }),
    make({ ...base, n: 2, slug: 'genuine-verified-components', description: 'Verified, with pay parts that add up.',
      expect: { ...LOW, verification: 'verified' }, record: { company: C.globex, code: CODE[1] },
      letter: buildLetter({ company: C.globex, candidate: 'Ravi Kumar', role: 'Business Analyst', ...salary(600000),
        components: parts([['Basic Pay', 50000], ['HRA', 20000], ['Special Allowance', 10000]]),
        total: 960000, offerDate: '2026-03-02', weekdays: true, senderEmail: 'hr@globex.test', code: CODE[1], templateSeed: 2 }) }),
    make({ ...base, n: 3, slug: 'genuine-plain-email', description: 'An ordinary letter from the company domain, with no issuer record.',
      letter: buildLetter({ company: C.initech, candidate: 'Meera Iyer', role: 'Data Analyst', ...salary(900000),
        offerDate: '2026-02-23', senderEmail: 'talent@initech.test', templateSeed: 3 }) }),
    make({ ...base, n: 4, slug: 'genuine-portal-letter', heldOut: true, receivedVia: 'portal',
      description: 'A letter downloaded from a portal, with no sender address.',
      letter: buildLetter({ company: C.umbrella, candidate: 'Dev Patel', role: 'Logistics Coordinator', ...salary(540000),
        offerDate: '2026-02-26', templateSeed: 4 }) }),
    make({ ...base, n: 5, slug: 'genuine-hr-own-verified', role: 'hr', own: true, description: 'An HR user checks a letter from their own organisation.',
      expect: { ...LOW, verification: 'verified' }, record: { company: C.acme, code: CODE[2] },
      letter: buildLetter({ company: C.acme, candidate: 'Nisha Verma', role: 'QA Engineer', ...salary(850000),
        offerDate: '2026-03-04', senderEmail: 'hr@acme.test', code: CODE[2], templateSeed: 5 }) }),
    make({ ...base, n: 6, slug: 'genuine-onboarding-documents', description: 'Asks for ID and bank details, but only for the first day and after joining.',
      letter: buildLetter({ company: C.globex, candidate: 'Arjun Nair', role: 'Support Engineer', ...salary(480000),
        offerDate: '2026-02-24', senderEmail: 'hr@globex.test', templateSeed: 6,
        extras: ['Please bring your Aadhaar card, passport copy and two photographs on your first day for verification.',
          'Share your bank account number with HR after joining so that payroll can be set up.'] }) }),
    make({ ...base, n: 7, slug: 'genuine-us-company', description: 'A US company paying in dollars, with correct weekdays.',
      letter: buildLetter({ company: C.hooli, candidate: 'Kavya Menon', role: 'Site Reliability Engineer', ...salary(145000),
        offerDate: '2026-03-03', weekdays: true, senderEmail: 'recruiting@hooli.test', templateSeed: 7 }) }),
    make({ ...base, n: 8, slug: 'genuine-esign-link', heldOut: true, intended: ['link_domain_differs'],
      description: 'Links to an e-signature site, which is a normal outside service.',
      letter: (() => {
        const l = buildLetter({ company: C.stark, candidate: 'Sameer Shaikh', role: 'Robotics Technician', ...salary(720000),
          offerDate: '2026-03-01', senderEmail: 'hr@stark.test', templateSeed: 8,
          extras: ['Please sign the appointment letter at https://sign.example.org/stark/offer-4821 before your first day.'] });
        return { ...l, fields: { ...l.fields, urls: ['https://sign.example.org/stark/offer-4821'] } };
      })() }),
    make({ ...base, n: 9, slug: 'genuine-company-verified', role: 'company', own: true, description: 'A company account checks its own verified letter.',
      expect: { ...LOW, verification: 'verified' }, record: { company: C.wonka, code: CODE[3] },
      letter: buildLetter({ company: C.wonka, candidate: 'Priya Das', role: 'Quality Supervisor', ...salary(660000),
        offerDate: '2026-03-02', senderEmail: 'hr@wonka.test', code: CODE[3], templateSeed: 9 }) }),
    make({ ...base, n: 10, slug: 'genuine-probation-terms', receivedVia: 'portal', description: 'Long contract terms: probation and notice periods.',
      letter: buildLetter({ company: C.wonka, candidate: 'Rohan Gupta', role: 'Production Planner', ...salary(780000),
        offerDate: '2026-02-20', templateSeed: 10,
        extras: ['Your probation period is six months, and either side may end the contract with 15 days notice during probation.',
          'After confirmation the notice period is 60 days.'] }) }),
    drive(11, 'genuine-campus-drive-a', 'Ravi Kumar', 620000, DRIVE[0]),
    drive(12, 'genuine-campus-drive-b', 'Meera Iyer', 640000, DRIVE[1]),
    drive(13, 'genuine-campus-drive-c', 'Dev Patel', 610000, DRIVE[2]),
    make({ ...base, n: 14, slug: 'genuine-chat-recruiter', heldOut: true, receivedVia: 'chat_app',
      description: 'A letter shared in a chat app, with the HR desk phone number.',
      letter: buildLetter({ company: C.initech, candidate: 'Asha Rao', role: 'Frontend Developer', ...salary(1000000),
        offerDate: '2026-02-27', templateSeed: 14, extras: ['For questions, call our HR desk on +91 90000 12345.'],
        fields: { phones: ['+91 90000 12345'] } }) }),
    make({ ...base, n: 15, slug: 'genuine-verified-us-components', description: 'Verified, with components that add up to the total.',
      expect: { ...LOW, verification: 'verified' }, record: { company: C.hooli, code: CODE[4] },
      letter: buildLetter({ company: C.hooli, candidate: 'Nisha Verma', role: 'Staff Engineer', ...salary(120000),
        components: [{ name: 'Base', amount: 120000, period: 'annual' }, { name: 'Bonus', amount: 25000, period: 'annual' },
          { name: 'Stock grant', amount: 15000, period: 'annual' }], total: 160000,
        offerDate: '2026-03-02', weekdays: true, senderEmail: 'recruiting@hooli.test', code: CODE[4], templateSeed: 15 }) }),
    drive(16, 'hard-negative-mass-hire-template', 'Nisha Verma', 630000, FOCAL),
    make({ ...base, n: 17, slug: 'hard-negative-startup-free-mail', intended: ['free_mail_corporate'],
      description: 'A real start-up whose founder writes from a free-mail address.',
      letter: buildLetter({ company: C.brightline, candidate: 'Sameer Shaikh', role: 'Product Designer', ...salary(840000),
        offerDate: '2026-03-01', senderEmail: 'founder@freemail.test', templateSeed: 17 }) }),
    make({ ...base, n: 18, slug: 'hard-negative-low-salary', heldOut: true, description: 'A low salary is not a risk signal by itself.',
      letter: buildLetter({ company: C.wonka, candidate: 'Priya Das', role: 'Packing Assistant', ...salary(180000),
        offerDate: '2026-02-25', senderEmail: 'hr@wonka.test', templateSeed: 18 }) }),
    make({ ...base, n: 19, slug: 'hard-negative-gig-contract', description: 'A task-based gig contract that says there is no fee or deposit.',
      letter: buildLetter({ company: C.umbrella, candidate: 'Rohan Gupta', role: 'Delivery Partner', ...salary(300000),
        offerDate: '2026-03-02', senderEmail: 'partners@umbrella.test', templateSeed: 19,
        extras: ['This is a task-based contract. You will be paid every Friday for the deliveries you complete, at INR 45 per delivery.',
          'You use your own two-wheeler and fuel costs are reimbursed weekly. There is no joining fee and no security deposit.'] }) }),
    make({ ...base, n: 20, slug: 'hard-negative-laptop-reimbursement', heldOut: true,
      description: 'Mentions a laptop, a deposit and a fee, but only to say the company covers them.',
      letter: buildLetter({ company: C.initech, candidate: 'Kavya Menon', role: 'Backend Developer', ...salary(1100000),
        offerDate: '2026-03-03', senderEmail: 'talent@initech.test', templateSeed: 20,
        extras: ['You will receive a company laptop. If you prefer your own laptop, the cost will be reimbursed up to INR 50,000 once you submit the bill.',
          'The company does not charge any security deposit or registration fee, and all onboarding costs are covered at no cost to you.'] }) }),
  ];
}
