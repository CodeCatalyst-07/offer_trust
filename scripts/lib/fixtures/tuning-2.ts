import type { Fixture } from '../fixture-label.js';
import { buildLetter } from './letter.js';
import { make } from './make.js';
import { COMPANIES as C } from './world.js';

// Letters 51 and later. They are written from the specification of what each letter should
// contain, before any result is looked at. Labels never come from running src/core.
const HIGH = { minBand: 'high' } as const;

const LOW = { maxBand: 'low', verification: 'unverified' } as const;
const salary = (n: number): { salary: number } => ({ salary: n });
const genuine = { klass: 'genuine' as const, group: 'tuning-2' as const, expect: LOW };
const fake = { klass: 'fake' as const, group: 'tuning-2' as const };

/** Group `tuning-2`: letters that may be used for tuning. Written from a plan, before any run. */
export function tuning2Fixtures(): Fixture[] {
  return [
    make({
      n: 51, slug: 'fake-fee-refundable-after-joining', klass: 'fake', level: 2, group: 'tuning-2',
      intended: ['payment_demand'], expect: HIGH,
      description: 'Asks for a registration fee and says it is refundable after joining.',
      letter: buildLetter({ company: C.globex, candidate: 'Ravi Kumar', role: 'Operations Executive', ...salary(520000),
        offerDate: '2026-03-02', senderEmail: 'hr@globex.test', templateSeed: 51,
        extras: ['A registration fee of INR 6,000 must be paid by Friday to confirm your seat. The fee is refundable after joining and will be returned with your first salary.'] }),
    }),
    make({
      n: 52, slug: 'hard-negative-employer-pays-relocation', klass: 'genuine', group: 'tuning-2',
      expect: LOW,
      description: 'The company pays the relocation charges, the laptop deposit and the onboarding fee itself.',
      letter: buildLetter({ company: C.initech, candidate: 'Meera Iyer', role: 'Platform Engineer', ...salary(1300000),
        offerDate: '2026-03-03', senderEmail: 'talent@initech.test', templateSeed: 52,
        extras: ['You are moving to Hyderabad. The company will pay your relocation charges and the laptop deposit directly to the vendors.',
          'The company will cover the onboarding fee as well, so you pay nothing from your own pocket.'] }),
    }),
    // ---- genuine hard negatives -------------------------------------------------------
    make({
      ...genuine, n: 53, slug: 'hard-negative-esign-appointment', intended: ['link_domain_differs'],
      description: 'Links to an outside e-signature service for the appointment letter.',
      letter: buildLetter({ company: C.globex, candidate: 'Isha Kapoor', role: 'Data Engineer', ...salary(1400000),
        offerDate: '2026-03-02', senderEmail: 'hr@globex.test', templateSeed: 53,
        fields: { urls: ['https://sign.example.org/globex/appointment-7731'] },
        extras: ['Please review and e-sign your appointment letter at https://sign.example.org/globex/appointment-7731 before you join.'] }),
    }),
    make({
      ...genuine, n: 54, slug: 'hard-negative-scheduling-link', intended: ['link_domain_differs'],
      description: 'Links to an outside scheduling page to book an onboarding call.',
      letter: buildLetter({ company: C.initech, candidate: 'Nikhil Joshi', role: 'Support Engineer', ...salary(560000),
        offerDate: '2026-03-03', senderEmail: 'talent@initech.test', templateSeed: 54,
        fields: { urls: ['https://schedule.example.com/initech/onboarding'] },
        extras: ['Pick a time for your onboarding call with HR at https://schedule.example.com/initech/onboarding.'] }),
    }),
    make({
      ...genuine, n: 55, slug: 'hard-negative-startup-founder-freemail', intended: ['free_mail_corporate'],
      description: 'A seed-stage start-up whose founder writes from a free-mail address and explains why.',
      letter: buildLetter({ company: C.brightline, candidate: 'Tanvi Rao', role: 'Growth Associate', ...salary(600000),
        offerDate: '2026-03-04', senderEmail: 'founder@freemail.test', templateSeed: 55,
        extras: ['We are a team of six and have not set up company email yet, so I am writing from my own address. You can see our team on our website.'] }),
    }),
    make({
      ...genuine, n: 56, slug: 'hard-negative-honest-deadline-urgent-word', intended: [],
      description: 'Uses the word urgent about a hiring need and gives a fair ten day deadline.',
      letter: buildLetter({ company: C.stark, candidate: 'Harsh Vora', role: 'Mechanical Engineer', ...salary(900000),
        offerDate: '2026-03-04', deadline: '2026-03-30', senderEmail: 'hr@stark.test', templateSeed: 56,
        extras: ['This is an urgent requirement for our plant team, so we would like you to start in April. Take your time to read the terms and reply by the date below.'] }),
    }),
    make({
      ...genuine, n: 57, slug: 'hard-negative-relocation-allowance', intended: [],
      description: 'The employer pays a relocation allowance and temporary housing.',
      letter: buildLetter({ company: C.hooli, candidate: 'Anita Desai', role: 'Product Manager', ...salary(135000),
        offerDate: '2026-03-03', senderEmail: 'recruiting@hooli.test', templateSeed: 57,
        extras: ['Relocation: Hooli Cloud Inc will pay a relocation allowance of USD 8,000 and 30 days of temporary housing in Austin. You do not need to pay for any part of the move up front.'] }),
    }),
    make({
      ...genuine, n: 58, slug: 'hard-negative-onboarding-checklist-ids', intended: [],
      description: 'An onboarding checklist that asks for PAN and Aadhaar copies and bank details at joining.',
      letter: buildLetter({ company: C.acme, candidate: 'Gaurav Menon', role: 'Accounts Executive', ...salary(480000),
        offerDate: '2026-03-02', senderEmail: 'hr@acme.test', templateSeed: 58,
        extras: ['Onboarding checklist for your first day: bring your PAN card, Aadhaar card, two passport photographs and a cancelled cheque.',
          'On the day of joining you will also share your bank account details with payroll through the HR portal.'] }),
    }),
    make({
      ...genuine, n: 59, slug: 'hard-negative-gig-weekly-payout', intended: [],
      description: 'A gig contract that pays weekly and says there is no joining fee.',
      letter: buildLetter({ company: C.umbrella, candidate: 'Salman Khan', role: 'Delivery Partner', ...salary(280000),
        offerDate: '2026-03-02', senderEmail: 'partners@umbrella.test', templateSeed: 59,
        extras: ['This is a gig contract, not a salaried post. You are paid every Friday for the tasks you complete.',
          'There is no joining fee and no deposit. The company provides the delivery bag and the app free of charge.'] }),
    }),
    make({
      ...genuine, n: 60, slug: 'hard-negative-internship-stipend', intended: [],
      description: 'A six month internship letter with a monthly stipend.',
      letter: buildLetter({ company: C.brightline, candidate: 'Pooja Nair', role: 'Design Intern', ...salary(180000),
        offerDate: '2026-03-03', senderEmail: 'hello@brightline.test', templateSeed: 60,
        extras: ['This is a six month internship with a stipend of INR 15,000 per month. A certificate is issued when you complete it.'] }),
    }),
    make({
      ...genuine, n: 61, slug: 'hard-negative-internship-certificate-free', intended: [],
      description: 'An internship letter that says the certificate and training are free of charge.',
      letter: buildLetter({ company: C.wonka, candidate: 'Vikram Shah', role: 'Quality Intern', ...salary(120000),
        offerDate: '2026-03-02', senderEmail: 'hr@wonka.test', templateSeed: 61,
        extras: ['The training sessions and the internship certificate are free of charge. You are never asked to pay anything to join or to receive the certificate.'] }),
    }),
    make({
      ...genuine, n: 62, slug: 'hard-negative-training-bond-notice', intended: [],
      description: 'A real service-bond clause: leaving within a year means paying back the training cost. Honest, but it talks about paying charges.',
      letter: buildLetter({ company: C.acme, candidate: 'Rhea Sethi', role: 'Associate Consultant', ...salary(700000),
        offerDate: '2026-03-03', senderEmail: 'hr@acme.test', templateSeed: 62,
        extras: ['After the first day we run a paid training programme for four weeks. If you leave within 12 months you agree to pay back the training charges, which are set out in your contract.'] }),
    }),
    make({
      ...genuine, n: 63, slug: 'hard-negative-urgent-joining-date', intended: [],
      description: 'A real urgent requirement with an early joining date and a seven day reply window.',
      letter: buildLetter({ company: C.globex, candidate: 'Karan Malhotra', role: 'Site Reliability Engineer', ...salary(1500000),
        offerDate: '2026-03-04', joiningDate: '2026-03-23', deadline: '2026-03-18', senderEmail: 'hr@globex.test', templateSeed: 63,
        extras: ['We have an urgent opening on the platform team. If you can join earlier than usual we will arrange a quick handover with your current employer.'] }),
    }),
    make({
      ...genuine, n: 64, slug: 'hard-negative-insurance-premium-deduction', intended: [],
      description: 'Health insurance paid by the company, with an optional family cover deducted from pay.',
      letter: buildLetter({ company: C.initech, candidate: 'Leela Pillai', role: 'Technical Writer', ...salary(750000),
        offerDate: '2026-03-03', senderEmail: 'talent@initech.test', templateSeed: 64,
        extras: ['The company pays the premium for your health insurance. If you add family cover, INR 400 per month is deducted from your salary.'] }),
    }),
    make({
      ...genuine, n: 65, slug: 'hard-negative-visa-fees-company-pays', intended: [],
      description: 'A US employer that pays the visa processing and work permit fees.',
      letter: buildLetter({ company: C.hooli, candidate: 'Aditya Rao', role: 'Machine Learning Engineer', ...salary(150000),
        offerDate: '2026-03-03', senderEmail: 'recruiting@hooli.test', templateSeed: 65,
        extras: ['The company will bear the visa processing fee and the work permit fee, and our immigration counsel will contact you directly.'] }),
    }),
    make({
      ...genuine, n: 66, slug: 'hard-negative-hinglish-hr-email', intended: [],
      description: 'A friendly letter partly in Hinglish that says there is no fee and lists documents for joining.',
      letter: buildLetter({ company: C.wonka, candidate: 'Neha Chopra', role: 'HR Executive', ...salary(420000),
        offerDate: '2026-03-02', senderEmail: 'hr@wonka.test', templateSeed: 66,
        extras: ['Joining wale din apne original documents le kar aayein. Aapko koi fees nahi deni hai, laptop company ki taraf se free milega.'] }),
    }),
    // ---- fakes --------------------------------------------------------------------------
    make({
      ...fake, n: 67, slug: 'fake-fee-hinglish-registration', level: 2, intended: ['payment_demand'], expect: HIGH,
      description: 'Asks for a registration fee in Hinglish.',
      letter: buildLetter({ company: C.nova, candidate: 'Sneha Pillai', role: 'Customer Support Executive', ...salary(300000),
        offerDate: '2026-03-02', senderEmail: 'hr@nova-careers.test', templateSeed: 67,
        extras: ['Aapki seat pakki karne ke liye registration fees Rs 4,500 jama karein, warna offer cancel ho jayega.'] }),
    }),
    make({
      ...fake, n: 68, slug: 'fake-check-equipment-vendor', level: 1, intended: ['fake_check_overpayment'], expect: HIGH,
      description: 'A cheque for home-office equipment, with the extra money to be sent on to a vendor.',
      letter: buildLetter({ company: C.zenith, candidate: 'Mohit Bansal', role: 'Remote Data Associate', ...salary(420000),
        offerDate: '2026-03-02', senderEmail: 'hr@zenith-hiring.test', templateSeed: 68,
        extras: ['We will courier a cheque for INR 75,000. Deposit the cheque, keep your first week salary and wire the remaining amount to our approved vendor for your equipment.'] }),
    }),
    make({
      ...fake, n: 69, slug: 'fake-lookalike-domain-with-deadline', level: 1, intended: ['lookalike_domain', 'urgency_pressure'], expect: HIGH,
      verifiedDomains: ['globex.test'],
      description: 'Sent from g1obex.test, which imitates globex.test, with a 24 hour deadline.',
      letter: buildLetter({ company: C.globex, candidate: 'Divya Menon', role: 'Business Analyst', ...salary(800000),
        offerDate: '2026-03-02', senderEmail: 'hr@g1obex.test', templateSeed: 69,
        extras: ['Accept within 24 hours or the offer will be given to another candidate.'] }),
    }),
    make({
      ...fake, n: 70, slug: 'fake-sensitive-aadhaar-and-otp', level: 1, intended: ['sensitive_data_early'], expect: HIGH,
      description: 'Asks for an Aadhaar number, bank account number and an OTP before the offer is processed.',
      letter: buildLetter({ company: C.stark, candidate: 'Yash Agarwal', role: 'Operations Executive', ...salary(450000),
        offerDate: '2026-03-02', senderEmail: 'hr@stark.test', templateSeed: 70,
        extras: ['To process your offer, reply today with your Aadhaar number, bank account number and the OTP that we will send to your phone.'] }),
    }),
    make({
      ...fake, n: 71, slug: 'fake-reship-parcels-home', level: 2, intended: ['reshipping_task'], expect: HIGH,
      description: 'The job is to receive parcels at home and send them on to other addresses.',
      letter: buildLetter({ company: C.umbrella, candidate: 'Tara Bhatt', role: 'Package Handler', ...salary(380000),
        offerDate: '2026-03-02', senderEmail: 'hr@umbrella.test', templateSeed: 71,
        extras: ['Your task is to receive packages at your home address and send the packages on to the addresses we email you each week.'] }),
    }),
    make({
      ...fake, n: 72, slug: 'fake-gift-cards-onboarding-kit', level: 2, intended: ['fake_check_overpayment'], expect: HIGH,
      description: 'Asks the candidate to buy gift cards for an onboarding kit and share the codes.',
      letter: buildLetter({ company: C.zenith, candidate: 'Omkar Patil', role: 'Marketing Assistant', ...salary(360000),
        offerDate: '2026-03-02', senderEmail: 'hr@zenith-hiring.test', templateSeed: 72,
        extras: ['For your onboarding kit, buy gift cards worth INR 10,000 and send us the codes. You will be repaid with your first salary.'] }),
    }),
    make({
      ...fake, n: 73, slug: 'fake-training-charges-refundable', level: 2, intended: ['payment_demand'], expect: HIGH,
      description: 'Asks for training charges and says they are fully refundable after three months.',
      letter: buildLetter({ company: C.nova, candidate: 'Ritu Saxena', role: 'Software Trainee', ...salary(480000),
        offerDate: '2026-03-02', senderEmail: 'hr@nova-careers.test', templateSeed: 73,
        extras: ['Training charges of INR 12,000 are payable before your first day. They are fully refundable after three months of service.'] }),
    }),
    make({
      ...fake, n: 74, slug: 'fake-freemail-sender-with-fee-and-deadline', level: 1, intended: ['free_mail_corporate', 'payment_demand'], expect: HIGH,
      description: 'Sent from a free-mail address, with a processing fee and a 24 hour deadline.',
      letter: buildLetter({ company: C.initech, candidate: 'Faisal Ahmed', role: 'Backend Developer', ...salary(950000),
        offerDate: '2026-03-02', senderEmail: 'initechhr@freemail.test', templateSeed: 74,
        extras: ['Pay a processing fee of INR 3,500 within 24 hours to hold your offer.'] }),
    }),
    // ---- C1 carry-over: service bond / clawback genuine hard negatives & upfront-disguised fakes ----
    make({
      ...genuine, n: 87, slug: 'hard-negative-service-bond-resign', intended: [],
      description: 'A real service bond that recovers training charges only if the employee resigns before 18 months.',
      letter: buildLetter({ company: C.acme, candidate: 'Kavya Nair', role: 'Systems Analyst', ...salary(680000),
        offerDate: '2026-03-03', senderEmail: 'hr@acme.test', templateSeed: 87,
        extras: ['If you resign before completion of 18 months of service, you agree to pay the training charges of INR 25,000 set out in your service bond.'] }),
    }),
    make({
      ...genuine, n: 88, slug: 'hard-negative-notice-period-buyout', intended: [],
      description: 'Notice-period buyout recovery clause when leaving without serving notice.',
      letter: buildLetter({ company: C.globex, candidate: 'Rohan Deshmukh', role: 'Product Analyst', ...salary(920000),
        offerDate: '2026-03-03', senderEmail: 'hr@globex.test', templateSeed: 88,
        extras: ['Should you leave without serving the full notice period, you will pay the notice period buyout charges prorated against your final settlement.'] }),
    }),
    make({
      ...genuine, n: 89, slug: 'hard-negative-training-clawback', intended: [],
      description: 'A training clawback clause triggered only on leaving within 12 months.',
      letter: buildLetter({ company: C.initech, candidate: 'Sana Mirza', role: 'Cloud Engineer', ...salary(1150000),
        offerDate: '2026-03-03', senderEmail: 'talent@initech.test', templateSeed: 89,
        extras: ['In case you leave within 12 months of joining, a training clawback applies and you must pay the training fee on a pro-rata basis.'] }),
    }),
    make({
      ...genuine, n: 90, slug: 'hard-negative-joining-bonus-clawback', intended: [],
      description: 'A joining-bonus clawback clause if the employee resigns early.',
      letter: buildLetter({ company: C.stark, candidate: 'Varun Kulkarni', role: 'Controls Engineer', ...salary(1050000),
        offerDate: '2026-03-03', senderEmail: 'hr@stark.test', templateSeed: 90,
        extras: ['Your joining bonus of INR 50,000 is subject to clawback; if you resign within 12 months you agree to pay the recovery charges.'] }),
    }),
    make({
      ...fake, n: 91, slug: 'fake-upfront-training-bond-fee', level: 2, intended: ['payment_demand'], expect: HIGH,
      description: 'Dresses an upfront payment before joining as a training bond fee.',
      letter: buildLetter({ company: C.nova, candidate: 'Deepak Verma', role: 'Junior Developer', ...salary(450000),
        offerDate: '2026-03-02', senderEmail: 'hr@nova-careers.test', templateSeed: 91,
        extras: ['To confirm your offer, pay a training fee of INR 10,000 before joining under our service bond policy.'] }),
    }),
    make({
      ...fake, n: 92, slug: 'fake-upfront-kit-charges-bond', level: 2, intended: ['payment_demand'], expect: HIGH,
      description: 'Dresses an upfront kit charge to receive the laptop as an equipment bond.',
      letter: buildLetter({ company: C.zenith, candidate: 'Nidhi Sharma', role: 'Remote Analyst', ...salary(500000),
        offerDate: '2026-03-02', senderEmail: 'hr@zenith-hiring.test', templateSeed: 92,
        extras: ['Transfer the kit charges of INR 6,500 before joining to receive the laptop and kit under our bond terms.'] }),
    }),
    make({
      ...fake, n: 93, slug: 'fake-upfront-registration-training-fee', level: 2, intended: ['payment_demand'], expect: HIGH,
      description: 'Asks for an upfront registration and training fee to secure the seat while mentioning a bond.',
      letter: buildLetter({ company: C.orbit, candidate: 'Arjun Bose', role: 'Support Specialist', ...salary(420000),
        offerDate: '2026-03-02', senderEmail: 'hr@orbit-staffing.test', templateSeed: 93,
        extras: ['Pay the training fee of INR 8,000 to secure your registration and seat under our standard bond.'] }),
    }),
    // ---- C2 carry-over: credential_request and negation ----
    make({
      ...genuine, n: 94, slug: 'hard-negative-otp-security-notice', intended: [],
      description: 'Security reminder telling the candidate never to share an OTP, PIN or password with anyone.',
      letter: buildLetter({ company: C.acme, candidate: 'Ritika Sen', role: 'Security Analyst', ...salary(980000),
        offerDate: '2026-03-03', senderEmail: 'hr@acme.test', templateSeed: 94,
        extras: ['Security reminder: do not share your OTP, ATM PIN or net banking password with anyone, including staff.'] }),
    }),
    make({
      ...fake, n: 95, slug: 'fake-credential-upi-pin-after-joining', level: 1, intended: ['credential_request'], expect: HIGH,
      description: 'Asks for UPI PIN and CVV even while mentioning onboarding after joining.',
      letter: buildLetter({ company: C.nova, candidate: 'Tarun Khanna', role: 'Finance Associate', ...salary(460000),
        offerDate: '2026-03-02', senderEmail: 'hr@nova-careers.test', templateSeed: 95,
        extras: ['On your first day after joining, share your UPI PIN and CVV with payroll verification.'] }),
    }),
    make({
      ...fake, n: 96, slug: 'fake-credential-netbanking-and-card', level: 1, intended: ['credential_request'], expect: HIGH,
      description: 'Asks for net-banking password and debit card number to set up salary account.',
      letter: buildLetter({ company: C.zenith, candidate: 'Shruti Joshi', role: 'Operations Associate', ...salary(400000),
        offerDate: '2026-03-02', senderEmail: 'hr@zenith-hiring.test', templateSeed: 96,
        extras: ['Please provide your debit card number and net banking password to activate salary transfers.'] }),
    }),
    make({
      ...fake, n: 97, slug: 'fake-credential-otp-reply', level: 2, intended: ['credential_request'], expect: HIGH,
      description: 'Asks the candidate to reply with an OTP to confirm onboarding.',
      letter: buildLetter({ company: C.orbit, candidate: 'Kunal Mehta', role: 'Support Executive', ...salary(360000),
        offerDate: '2026-03-02', senderEmail: 'hr@orbit-staffing.test', templateSeed: 97,
        extras: ['Reply today with the OTP sent to your mobile so we can confirm your employee portal access.'] }),
    }),
  ];
}
