import type { OfferFields } from '../../../src/shared/index.js';

// A small invented world. Only reserved domains are used: .test for companies, senders and
// look-alikes, and example.com / example.org for generic links.

export interface Company {
  readonly key: string;
  readonly name: string;
  readonly domain: string;
  readonly city: string;
  readonly country: string;
  readonly currency: string;
  readonly registration: string;
  readonly address: string;
}

export const COMPANIES = {
  acme: {
    key: 'acme',
    name: 'Acme Technologies Pvt Ltd',
    domain: 'acme.test',
    city: 'Pune',
    country: 'India',
    currency: 'INR',
    registration: 'U72900PN2015PTC000101',
    address: '4 Orchard Road, Pune 411001',
  },
  globex: {
    key: 'globex',
    name: 'Globex Systems Pvt Ltd',
    domain: 'globex.test',
    city: 'Bengaluru',
    country: 'India',
    currency: 'INR',
    registration: 'U72200KA2012PTC000202',
    address: '18 Lake View, Bengaluru 560001',
  },
  initech: {
    key: 'initech',
    name: 'Initech Software Ltd',
    domain: 'initech.test',
    city: 'Hyderabad',
    country: 'India',
    currency: 'INR',
    registration: 'U72900TG2010PLC000303',
    address: '77 Hill Street, Hyderabad 500001',
  },
  umbrella: {
    key: 'umbrella',
    name: 'Umbrella Logistics Pvt Ltd',
    domain: 'umbrella.test',
    city: 'Mumbai',
    country: 'India',
    currency: 'INR',
    registration: 'U63090MH2008PTC000404',
    address: '9 Harbour Lane, Mumbai 400001',
  },
  hooli: {
    key: 'hooli',
    name: 'Hooli Cloud Inc',
    domain: 'hooli.test',
    city: 'Austin',
    country: 'United States',
    currency: 'USD',
    registration: 'TX-0800001',
    address: '200 Congress Ave, Austin, TX 78701',
  },
  brightline: {
    key: 'brightline',
    name: 'Brightline Labs',
    domain: 'brightline.test',
    city: 'Chennai',
    country: 'India',
    currency: 'INR',
    registration: 'U72900TN2024PTC000505',
    address: '12 Garden Street, Chennai 600001',
  },
  wonka: {
    key: 'wonka',
    name: 'Wonka Foods Pvt Ltd',
    domain: 'wonka.test',
    city: 'Ahmedabad',
    country: 'India',
    currency: 'INR',
    registration: 'U15400GJ2005PTC000606',
    address: '3 Mill Road, Ahmedabad 380001',
  },
  stark: {
    key: 'stark',
    name: 'Stark Robotics Pvt Ltd',
    domain: 'stark.test',
    city: 'Gurugram',
    country: 'India',
    currency: 'INR',
    registration: 'U29200HR2018PTC000707',
    address: '51 Tower Block, Gurugram 122001',
  },
  // Look-alike "agencies" that reuse one letter, one office address and one phone number.
  nova: {
    key: 'nova',
    name: 'Nova Careers Pvt Ltd',
    domain: 'nova-careers.test',
    city: 'Noida',
    country: 'India',
    currency: 'INR',
    registration: 'U74900UP2025PTC000801',
    address: 'Sector 62, Noida 201301',
  },
  zenith: {
    key: 'zenith',
    name: 'Zenith Hiring Pvt Ltd',
    domain: 'zenith-hiring.test',
    city: 'Noida',
    country: 'India',
    currency: 'INR',
    registration: 'U74900UP2025PTC000802',
    address: 'Sector 62, Noida 201301',
  },
  orbit: {
    key: 'orbit',
    name: 'Orbit Staffing Pvt Ltd',
    domain: 'orbit-staffing.test',
    city: 'Noida',
    country: 'India',
    currency: 'INR',
    registration: 'AAB-0803',
    address: 'Sector 62, Noida 201301',
  },
} satisfies Record<string, Company>;

export const CANDIDATES = [
  'Asha Rao',
  'Ravi Kumar',
  'Meera Iyer',
  'Dev Patel',
  'Nisha Verma',
  'Arjun Nair',
  'Kavya Menon',
  'Sameer Shaikh',
  'Priya Das',
  'Rohan Gupta',
] as const;

export const SIGNATORIES = [
  { name: 'R. Menon', title: 'Head of Talent' },
  { name: 'S. Banerjee', title: 'HR Manager' },
  { name: 'T. Fernandes', title: 'Director, People' },
] as const;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December',
] as const;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** The weekday name of an ISO date. */
export function weekdayName(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)).getUTCDay()] ?? 'Sunday';
}

/** `2026-03-02` as `2 March 2026`, or `Monday, 2 March 2026` with the weekday. */
export function longDate(iso: string, weekday = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  const text = `${String(d)} ${MONTHS[(m ?? 1) - 1] ?? ''} ${String(y)}`;
  return weekday ? `${weekdayName(iso)}, ${text}` : text;
}

/** Adds days to an ISO date. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, (d ?? 1) + days));
  return t.toISOString().slice(0, 10);
}

/** Money in Indian digit grouping for INR (12,00,000) and western grouping otherwise. */
export function money(amount: number, currency: string): string {
  const digits = String(Math.round(amount));
  if (currency !== 'INR' || digits.length <= 3) return digits.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/gu, ',');
  return `${head},${digits.slice(-3)}`;
}

/** Fields that describe a company and a letter's dates, shared by every letter. */
export function baseFields(company: Company, candidate: string, role: string): OfferFields {
  return {
    candidateName: candidate,
    companyName: company.name,
    companyWebsite: `https://www.${company.domain}`,
    roleTitle: role,
    country: company.country,
    currency: company.currency,
    registeredAddress: company.address,
    registrationNumber: company.registration,
  };
}
