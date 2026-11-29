import type { Fixture } from '../fixture-label.js';
import { buildLetter } from './letter.js';
import { make } from './make.js';
import { COMPANIES as C } from './world.js';

// Group `held-out-2`. These letters were written before any result for letters 51 onward was
// looked at. They are never analysed, and never used to pick a phrase, a homoglyph or a weight,
// until the ruleset is frozen. Labels come from this plan, not from running src/core.
const LOW = { maxBand: 'low', verification: 'unverified' } as const;
const HIGH = { minBand: 'high' } as const;
const salary = (n: number): { salary: number } => ({ salary: n });
const genuine = { klass: 'genuine' as const, group: 'held-out-2' as const, expect: LOW };
const fake = { klass: 'fake' as const, group: 'held-out-2' as const, level: 2 as const };

/** Six genuine hard negatives and six fakes. Four of the fakes are evasive. */
export function heldOut2Fixtures(): Fixture[] {
  return [
    make({
      ...genuine, n: 75, slug: 'hard-negative-esign-and-scheduling', intended: ['link_domain_differs'],
      description: 'Links to an e-signature page and to a scheduling page, both outside services.',
      letter: buildLetter({ company: C.stark, candidate: 'Mansi Joshi', role: 'Embedded Engineer', ...salary(1100000),
        offerDate: '2026-03-03', senderEmail: 'hr@stark.test', templateSeed: 75,
        fields: { urls: ['https://sign.example.org/stark/offer-9042', 'https://schedule.example.com/stark/intro'] },
        extras: ['Sign your appointment letter at https://sign.example.org/stark/offer-9042 and book a call with your manager at https://schedule.example.com/stark/intro.'] }),
    }),
    make({
      ...genuine, n: 76, slug: 'hard-negative-freemail-startup-urgent-hire', intended: ['free_mail_corporate'],
      description: 'A small start-up writing from a free-mail address, with an urgent hiring need and a fair deadline.',
      letter: buildLetter({ company: C.brightline, candidate: 'Ishaan Verma', role: 'Full Stack Developer', ...salary(880000),
        offerDate: '2026-03-04', deadline: '2026-04-01', senderEmail: 'cofounder@freemail.test', templateSeed: 76,
        extras: ['We urgently need a developer for our first customer launch, so an early start would help us. There is no pressure to decide before you are ready.'] }),
    }),
    make({
      ...genuine, n: 77, slug: 'hard-negative-relocation-and-signing-bonus', intended: [],
      description: 'The employer pays for relocation and a signing bonus that arrives by cheque with the first salary.',
      letter: buildLetter({ company: C.hooli, candidate: 'Priyanka Rao', role: 'Security Engineer', ...salary(160000),
        offerDate: '2026-03-03', senderEmail: 'recruiting@hooli.test', templateSeed: 77,
        extras: ['The company will cover your relocation costs. A signing bonus of USD 5,000 will be paid by cheque together with your first salary.'] }),
    }),
    make({
      ...genuine, n: 78, slug: 'hard-negative-internship-onboarding-ids', intended: [],
      description: 'An internship letter that asks for PAN, Aadhaar and bank details on the joining day.',
      letter: buildLetter({ company: C.initech, candidate: 'Aarav Gupta', role: 'Engineering Intern', ...salary(150000),
        offerDate: '2026-03-02', senderEmail: 'talent@initech.test', templateSeed: 78,
        extras: ['On your joining day, please bring a copy of your PAN card and Aadhaar card, and share your bank account number with HR so that the stipend can be paid.'] }),
    }),
    make({
      ...genuine, n: 79, slug: 'hard-negative-gig-partner-contract', intended: [],
      description: 'A gig partner contract with per-task pay, no fee and no deposit.',
      letter: buildLetter({ company: C.umbrella, candidate: 'Zoya Khan', role: 'Field Partner', ...salary(260000),
        offerDate: '2026-03-02', senderEmail: 'partners@umbrella.test', templateSeed: 79,
        extras: ['You are paid per completed task and receive your earnings every Friday. We do not charge any joining fee or deposit from partners.'] }),
    }),
    make({
      ...genuine, n: 80, slug: 'hard-negative-hinglish-documents-email', intended: [],
      description: 'A friendly Hinglish note listing documents to bring at joining, with no payment asked.',
      letter: buildLetter({ company: C.globex, candidate: 'Rahul Dubey', role: 'Process Associate', ...salary(400000),
        offerDate: '2026-03-02', senderEmail: 'hr@globex.test', templateSeed: 80,
        extras: ['Joining ke din apna Aadhaar aur PAN ki copy saath laayein. Company koi paisa nahi leti, yeh sab process free hai.'] }),
    }),
    // ---- fakes, four of them evasive --------------------------------------------------
    make({
      ...fake, n: 81, slug: 'fake-evasive-polished-lookalike-only', intended: ['lookalike_domain'], expect: HIGH,
      verifiedDomains: ['hooli.test'],
      description: 'Evasive: a polished letter whose only problem is the sender domain, h00li.test, which imitates hooli.test.',
      letter: buildLetter({ company: C.hooli, candidate: 'Grace Fernandes', role: 'Senior Software Engineer', ...salary(175000),
        offerDate: '2026-03-03', weekdays: true, senderEmail: 'recruiting@h00li.test', templateSeed: 81 }),
    }),
    make({
      ...fake, n: 82, slug: 'fake-evasive-refundable-fee-polished', intended: ['payment_demand'], expect: HIGH,
      description: 'Evasive: a polished letter whose one strong signal is a fee described as refundable.',
      letter: buildLetter({ company: C.acme, candidate: 'Siddharth Rao', role: 'Software Engineer', ...salary(1250000),
        offerDate: '2026-03-03', senderEmail: 'hr@acme.test', templateSeed: 82,
        extras: ['A one-time onboarding fee of INR 7,500 is collected at acceptance. It is a refundable amount and is returned with your first month salary.'] }),
    }),
    make({
      ...fake, n: 83, slug: 'fake-evasive-hinglish-fee-and-deadline', intended: ['payment_demand', 'urgency_pressure'], expect: HIGH,
      description: 'Evasive: a Hinglish fee request and a Hinglish deadline.',
      letter: buildLetter({ company: C.zenith, candidate: 'Pallavi Naik', role: 'Back Office Executive', ...salary(310000),
        offerDate: '2026-03-02', senderEmail: 'hr@zenith-hiring.test', templateSeed: 83,
        extras: ['Offer confirm karne ke liye security deposit Rs 6,000 abhi bhejein. Yeh offer sirf 24 ghante ke liye valid hai, turant reply karein.'] }),
    }),
    make({
      ...fake, n: 84, slug: 'fake-evasive-sender-differs-website-only', intended: ['domain_differs_from_website'], expect: { minBand: 'medium' },
      description: 'Evasive: a plain letter where the only signal is a sender domain unrelated to the company website.',
      letter: buildLetter({ company: C.wonka, candidate: 'Jatin Mehta', role: 'Production Supervisor', ...salary(640000),
        offerDate: '2026-03-02', senderEmail: 'hr@wonka-recruitment.test', templateSeed: 84 }),
    }),
    make({
      ...fake, n: 85, slug: 'fake-cheque-balance-to-vendor', level: 1, intended: ['fake_check_overpayment'], expect: HIGH,
      description: 'A cheque that covers equipment, with the balance to be sent back.',
      letter: buildLetter({ company: C.orbit, candidate: 'Lakshmi Iyer', role: 'Virtual Assistant', ...salary(400000),
        offerDate: '2026-03-02', senderEmail: 'hr@orbit-staffing.test', templateSeed: 85,
        extras: ['We will send you a cheque for INR 80,000. Cash the cheque and send back the balance after you buy the equipment from our approved vendor.'] }),
    }),
    make({
      ...fake, n: 86, slug: 'fake-passport-scan-and-bank-details', level: 1, intended: ['sensitive_data_early'], expect: HIGH,
      description: 'Asks for a passport scan and bank account number straight away.',
      letter: buildLetter({ company: C.orbit, candidate: 'Manish Tiwari', role: 'Admin Executive', ...salary(350000),
        offerDate: '2026-03-02', senderEmail: 'hr@orbit-staffing.test', templateSeed: 86,
        extras: ['Email a scan of your passport and your bank account number today so that we can create your payroll record.'] }),
    }),
  ];
}
