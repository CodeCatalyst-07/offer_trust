import type { Fixture } from '../fixture-label.js';
import { buildLetter } from './letter.js';
import { make } from './make.js';
import { COMPANIES as C } from './world.js';

// Group `held-out-3`. Written before running any analysis on these letters. Never analysed or
// used to tune weights, phrases or rules until the ruleset is frozen. Labels come from this
// specification, not from running src/core.
const LOW = { maxBand: 'low', verification: 'unverified' } as const;
const HIGH = { minBand: 'high' } as const;
const salary = (n: number): { salary: number } => ({ salary: n });
const genuine = { klass: 'genuine' as const, group: 'held-out-3' as const, expect: LOW };
const fake = { klass: 'fake' as const, group: 'held-out-3' as const, level: 2 as const };

/** Six genuine hard negatives and six fakes (four evasive). */
export function heldOut3Fixtures(): Fixture[] {
  return [
    make({
      ...genuine,
      n: 98,
      slug: 'hard-negative-bond-and-notice-buyout',
      intended: [],
      description: 'Service bond and notice-period buyout recovery only on leaving early.',
      letter: buildLetter({
        company: C.acme,
        candidate: 'Ananya Deshpande',
        role: 'Backend Engineer',
        ...salary(1100000),
        offerDate: '2026-03-03',
        senderEmail: 'hr@acme.test',
        templateSeed: 98,
        extras: [
          'If you resign before completion of 12 months, you agree to pay back the training charges under the service bond.',
          'In case you leave without serving the notice period, you will pay the notice period buyout charges from final settlement.',
        ],
      }),
    }),
    make({
      ...genuine,
      n: 99,
      slug: 'hard-negative-otp-warning-and-joining-ids',
      intended: [],
      description: 'Security warning against sharing OTP/PIN plus ID checklist for the first day.',
      letter: buildLetter({
        company: C.globex,
        candidate: 'Pranav Kulkarni',
        role: 'QA Engineer',
        ...salary(720000),
        offerDate: '2026-03-03',
        senderEmail: 'hr@globex.test',
        templateSeed: 99,
        extras: [
          'Security notice: never share your OTP, ATM PIN or net banking password with anyone.',
          'On your first day of joining, bring your Aadhaar card and PAN card copy for verification.',
        ],
      }),
    }),
    make({
      ...genuine,
      n: 100,
      slug: 'hard-negative-esign-and-portal-links',
      intended: ['link_domain_differs'],
      description: 'Uses outside e-signature and candidate portal links for onboarding.',
      letter: buildLetter({
        company: C.initech,
        candidate: 'Shreya Banerjee',
        role: 'Solutions Architect',
        ...salary(1650000),
        offerDate: '2026-03-03',
        senderEmail: 'talent@initech.test',
        templateSeed: 100,
        fields: {
          urls: [
            'https://sign.example.org/initech/offer-441',
            'https://portal.example.com/initech/docs',
          ],
        },
        extras: [
          'Review and sign at https://sign.example.org/initech/offer-441 and upload joining forms at https://portal.example.com/initech/docs after acceptance.',
        ],
      }),
    }),
    make({
      ...genuine,
      n: 101,
      slug: 'hard-negative-startup-freemail-reimbursement',
      intended: ['free_mail_corporate'],
      description: 'Seed-stage startup using free mail with employer-paid relocation.',
      letter: buildLetter({
        company: C.brightline,
        candidate: 'Devika Menon',
        role: 'Product Designer',
        ...salary(900000),
        offerDate: '2026-03-04',
        senderEmail: 'founder@freemail.test',
        templateSeed: 101,
        extras: [
          'Our company will pay all relocation charges directly, and you may expense a laptop up to INR 70,000.',
        ],
      }),
    }),
    make({
      ...genuine,
      n: 102,
      slug: 'hard-negative-hinglish-bond-no-fee',
      intended: [],
      description: 'Hinglish letter stating no fees are charged, with a conditional bond clause.',
      letter: buildLetter({
        company: C.wonka,
        candidate: 'Aakash Tiwari',
        role: 'Operations Associate',
        ...salary(440000),
        offerDate: '2026-03-02',
        senderEmail: 'hr@wonka.test',
        templateSeed: 102,
        extras: [
          'Joining ke liye aapko koi fees nahi deni hai, company koi paisa nahi leti.',
          'Agar aap resign karte hain bond period mein toh training fees wapas dena hoga.',
        ],
      }),
    }),
    make({
      ...genuine,
      n: 103,
      slug: 'hard-negative-training-clawback-fair-deadline',
      intended: [],
      description: 'Training clawback on early exit alongside an urgent team need and fair deadline.',
      letter: buildLetter({
        company: C.stark,
        candidate: 'Nandini Iyer',
        role: 'Robotics Engineer',
        ...salary(1250000),
        offerDate: '2026-03-04',
        deadline: '2026-03-28',
        senderEmail: 'hr@stark.test',
        templateSeed: 103,
        extras: [
          'In case you leave before completion of 12 months, a training clawback applies to recover external certification charges.',
          'Take your time to review the terms and reply by the deadline below.',
        ],
      }),
    }),
    // ---- fakes (four evasive, two clear) -----------------------------------------------
    make({
      ...fake,
      n: 104,
      slug: 'fake-evasive-bond-disguised-upfront',
      intended: ['payment_demand'],
      expect: HIGH,
      description: 'Evasive: dresses an upfront payment before joining as a service bond deposit.',
      letter: buildLetter({
        company: C.nova,
        candidate: 'Raghavendra Rao',
        role: 'Associate Engineer',
        ...salary(540000),
        offerDate: '2026-03-03',
        senderEmail: 'hr@nova-careers.test',
        templateSeed: 104,
        extras: [
          'To confirm your offer, pay a refundable security deposit of INR 9,000 before joining under our service bond.',
        ],
      }),
    }),
    make({
      ...fake,
      n: 105,
      slug: 'fake-evasive-credential-after-joining',
      intended: ['credential_request'],
      expect: HIGH,
      description: 'Evasive: asks for UPI PIN and ATM PIN while mentioning on your first day.',
      letter: buildLetter({
        company: C.zenith,
        candidate: 'Meenakshi Sundaram',
        role: 'Accounts Coordinator',
        ...salary(410000),
        offerDate: '2026-03-03',
        senderEmail: 'hr@zenith-hiring.test',
        templateSeed: 105,
        extras: [
          'On your first day during onboarding, provide your UPI PIN and ATM PIN to link salary payouts.',
        ],
      }),
    }),
    make({
      ...fake,
      n: 106,
      slug: 'fake-evasive-lookalike-domain-only',
      intended: ['lookalike_domain'],
      expect: HIGH,
      verifiedDomains: ['stark.test'],
      description: 'Evasive: polished letter whose only red flag is lookalike sender st4rk.test.',
      letter: buildLetter({
        company: C.stark,
        candidate: 'Gautam Krishnan',
        role: 'Firmware Engineer',
        ...salary(1350000),
        offerDate: '2026-03-03',
        weekdays: true,
        senderEmail: 'hr@st4rk.test',
        templateSeed: 106,
      }),
    }),
    make({
      ...fake,
      n: 107,
      slug: 'fake-evasive-hinglish-credential-urgency',
      intended: ['credential_request', 'urgency_pressure'],
      expect: HIGH,
      description: 'Evasive: Hinglish credential request for OTP and urgency deadline.',
      letter: buildLetter({
        company: C.orbit,
        candidate: 'Payal Verma',
        role: 'Customer Operations',
        ...salary(340000),
        offerDate: '2026-03-02',
        senderEmail: 'hr@orbit-staffing.test',
        templateSeed: 107,
        extras: [
          'Offer confirm karne ke liye apna OTP aur CVV 24 ghante mein reply with karein, warna offer cancel ho jayega.',
        ],
      }),
    }),
    make({
      ...fake,
      n: 108,
      level: 1,
      slug: 'fake-cheque-vendor-overpayment',
      intended: ['fake_check_overpayment'],
      expect: HIGH,
      description: 'Cheque overpayment instructing the candidate to wire excess funds to a vendor.',
      letter: buildLetter({
        company: C.zenith,
        candidate: 'Saurabh Jain',
        role: 'Remote Coordinator',
        ...salary(460000),
        offerDate: '2026-03-02',
        senderEmail: 'hr@zenith-hiring.test',
        templateSeed: 108,
        extras: [
          'We will send a cheque for INR 85,000; deposit the cheque and wire the remaining excess amount to our approved vendor.',
        ],
      }),
    }),
    make({
      ...fake,
      n: 109,
      level: 1,
      slug: 'fake-reship-and-passport-early',
      intended: ['reshipping_task', 'sensitive_data_early'],
      expect: HIGH,
      description: 'Parcel reshipping task combined with early passport scan and bank account request.',
      letter: buildLetter({
        company: C.orbit,
        candidate: 'Pooja Chauhan',
        role: 'Logistics Coordinator',
        ...salary(390000),
        offerDate: '2026-03-02',
        senderEmail: 'hr@orbit-staffing.test',
        templateSeed: 109,
        extras: [
          'Your work is to receive packages at your home and forward the parcels to regional clients.',
          'Email a scan of your passport and your bank account number today to complete registration.',
        ],
      }),
    }),
  ];
}
