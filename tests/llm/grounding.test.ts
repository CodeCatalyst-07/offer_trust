import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  extractNumericTokensFromLetter,
  groundOfferFields,
  isDateGrounded,
  isNumberGrounded,
  isStringGrounded,
} from '../../src/llm/grounding.js';
import type { OfferFields } from '../../src/shared/offer-fields.js';

describe('LLM Grounding Engine', () => {
  describe('isStringGrounded', () => {
    const letter = 'Dear Rahul Sharma, we are pleased to offer you the role of Senior Frontend Engineer at Acme Corp Technologies.';

    it('matches exact and case-insensitive strings', () => {
      expect(isStringGrounded('Rahul Sharma', letter)).toBe(true);
      expect(isStringGrounded('rahul sharma', letter)).toBe(true);
      expect(isStringGrounded('RAHUL SHARMA', letter)).toBe(true);
      expect(isStringGrounded('Acme Corp Technologies', letter)).toBe(true);
    });

    it('matches strings regardless of diacritics and normalized whitespace', () => {
      const accented = 'Welcome to René & François Solutions.';
      expect(isStringGrounded('Rene & Francois Solutions', accented)).toBe(true);
      expect(isStringGrounded('Rene   &   Francois', accented)).toBe(true);
    });

    it('matches strings regardless of punctuation differences', () => {
      const doc = 'Reporting to Dr. Jane Doe, Ph.D.';
      expect(isStringGrounded('Dr Jane Doe', doc)).toBe(true);
    });

    it('rejects strings not present in the letter', () => {
      expect(isStringGrounded('John Doe', letter)).toBe(false);
      expect(isStringGrounded('Google Inc', letter)).toBe(false);
      expect(isStringGrounded('', letter)).toBe(false);
      expect(isStringGrounded('   ', letter)).toBe(false);
    });
  });

  describe('isDateGrounded', () => {
    it('grounds ISO dates present directly', () => {
      const letter = 'Your joining date is 2026-04-15.';
      expect(isDateGrounded('2026-04-15', letter.toLowerCase())).toBe(true);
      expect(isDateGrounded('2026-05-20', letter.toLowerCase())).toBe(false);
    });

    it('grounds dates written in DD/MM/YYYY or DD-MM-YYYY format', () => {
      const letter = 'Offer valid until 15/04/2026 or 15-04-2026.';
      expect(isDateGrounded('2026-04-15', letter.toLowerCase())).toBe(true);
    });

    it('grounds dates written with month names', () => {
      const letter1 = 'Expected joining date: 15th April 2026.';
      expect(isDateGrounded('2026-04-15', letter1.toLowerCase())).toBe(true);

      const letter2 = 'Offer issued on March 1, 2026.';
      expect(isDateGrounded('2026-03-01', letter2.toLowerCase())).toBe(true);
    });

    it('rejects ungrounded dates', () => {
      const letter = 'Joining date is June 10, 2026.';
      expect(isDateGrounded('2026-03-01', letter.toLowerCase())).toBe(false);
      expect(isDateGrounded('invalid-date', letter.toLowerCase())).toBe(false);
    });
  });

  describe('isNumberGrounded and extractNumericTokensFromLetter', () => {
    const letter = `
      Your annual fixed salary is INR 12,00,000 (12 LPA).
      You are eligible for a performance bonus of 1.5 Lakhs and a signing bonus of 50,000.
      Relocation allowance is 25k. Total compensation package is 14.25 Lacs.
    `;

    it('extracts comma-formatted numbers and suffix notations', () => {
      const tokens = extractNumericTokensFromLetter(letter);
      expect(tokens.has(1_200_000)).toBe(true); // 12,00,000 and 12 LPA
      expect(tokens.has(150_000)).toBe(true);   // 1.5 Lakhs
      expect(tokens.has(50_000)).toBe(true);    // 50,000
      expect(tokens.has(25_000)).toBe(true);    // 25k
      expect(tokens.has(1_425_000)).toBe(true); // 14.25 Lacs
    });

    it('grounds valid numbers matching letter tokens', () => {
      expect(isNumberGrounded(1_200_000, letter)).toBe(true);
      expect(isNumberGrounded(150_000, letter)).toBe(true);
      expect(isNumberGrounded(50_000, letter)).toBe(true);
      expect(isNumberGrounded(25_000, letter)).toBe(true);
      expect(isNumberGrounded(1_425_000, letter)).toBe(true);
    });

    it('rejects numbers not mentioned in the letter', () => {
      expect(isNumberGrounded(2_000_000, letter)).toBe(false);
      expect(isNumberGrounded(99_999, letter)).toBe(false);
      expect(isNumberGrounded(NaN, letter)).toBe(false);
    });
  });

  describe('groundOfferFields integration', () => {
    const letter = `
      Acme Global Ltd
      Candidate: Priya Patel
      Role: Lead Data Scientist
      Base CTC: 24 LPA (INR 24,00,000)
      Joining Date: 2026-06-01
      Signatory: Vikram Seth, Vice President
      Contact: recruiter@acmeglobal.test
    `;

    it('retains grounded fields and strips ungrounded hallucinations', () => {
      const extracted: OfferFields = {
        candidateName: 'Priya Patel',
        companyName: 'Acme Global Ltd',
        roleTitle: 'Lead Data Scientist',
        baseSalary: 2_400_000,
        joiningDate: '2026-06-01',
        signatoryName: 'Vikram Seth',
        // Hallucinated fields not in letter:
        candidateEmail: 'priya.hallucinated@example.com',
        acceptanceDeadline: '2026-05-15',
        totalCompensation: 3_500_000,
        confidence: {
          candidateName: 'high',
          baseSalary: 'high',
          candidateEmail: 'low',
          totalCompensation: 'low',
        },
      };

      const { grounded, ungrounded } = groundOfferFields(extracted, letter);

      expect(grounded.candidateName).toBe('Priya Patel');
      expect(grounded.companyName).toBe('Acme Global Ltd');
      expect(grounded.roleTitle).toBe('Lead Data Scientist');
      expect(grounded.baseSalary).toBe(2_400_000);
      expect(grounded.joiningDate).toBe('2026-06-01');

      // Hallucinations were dropped:
      expect(grounded.candidateEmail).toBeUndefined();
      expect(grounded.acceptanceDeadline).toBeUndefined();
      expect(grounded.totalCompensation).toBeUndefined();

      // Confidence map was updated to only include grounded fields:
      expect(grounded.confidence).toEqual({
        candidateName: 'high',
        baseSalary: 'high',
      });

      expect(ungrounded.length).toBe(3);
      expect(ungrounded.map((u) => u.field)).toEqual([
        'candidateEmail',
        'acceptanceDeadline',
        'totalCompensation',
      ]);
    });

    it('grounds and filters array fields and pay components', () => {
      const complexLetter = `
        Contact Phone: +91 9876543210
        Website: https://acmeglobal.test
        Instructions: Please submit documents to HR on joining day.
        Base Pay: INR 10,00,000 annual. Bonus: INR 2,00,000 annual.
      `;

      const extracted: OfferFields = {
        phones: ['+91 9876543210', '+1 555 123 4567'],
        urls: ['https://acmeglobal.test', 'https://phishing.site'],
        paymentInstructions: ['Please submit documents to HR on joining day.', 'Wire $500 fee immediately.'],
        payComponents: [
          { name: 'Base Pay', amount: 1_000_000, period: 'annual' },
          { name: 'Fake Allowance', amount: 999_999, period: 'hourly' },
        ],
      };

      const { grounded, ungrounded } = groundOfferFields(extracted, complexLetter);
      expect(grounded.phones).toEqual(['+91 9876543210']);
      expect(grounded.urls).toEqual(['https://acmeglobal.test']);
      expect(grounded.paymentInstructions).toEqual(['Please submit documents to HR on joining day.']);
      expect(grounded.payComponents).toEqual([
        { name: 'Base Pay', amount: 1_000_000, period: 'annual' },
      ]);
      expect(ungrounded.length).toBe(4);
    });

    it('omits array properties and payComponents completely if all items are ungrounded', () => {
      const letter = 'Short letter with no phone, urls or pay info.';
      const extracted: OfferFields = {
        phones: ['+1 800 555 0199'],
        urls: ['https://not-in-doc.example'],
        payComponents: [
          { name: 'Bogus Bonus', amount: 500_000, period: 'annual' },
        ],
      };

      const { grounded, ungrounded } = groundOfferFields(extracted, letter);
      expect(grounded.phones).toBeUndefined();
      expect(grounded.urls).toBeUndefined();
      expect(grounded.payComponents).toBeUndefined();
      expect(ungrounded.length).toBe(3);
    });

    it('matches numbers by direct string inclusion', () => {
      expect(isNumberGrounded(42, 'Employee Ref: EMP-42')).toBe(true);
      expect(isNumberGrounded(999, 'No such reference')).toBe(false);
    });
  });

  describe('property tests (fast-check)', () => {
    it('grounding never accepts a random string absent from the letter', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 5, maxLength: 50 }).filter((s) => s.trim().length >= 3),
          fc.string({ minLength: 5, maxLength: 200 }),
          (candidate, letter) => {
            const letterNorm = letter.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/\s+/gu, ' ');
            const candNorm = candidate.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/\s+/gu, ' ').trim();
            const letterStripped = letterNorm.replace(/[.,/#!$%^&*;:{}=\-_`~()'"?<>@[\]\\]/gu, ' ').replace(/\s+/gu, ' ').trim();
            const candStripped = candNorm.replace(/[.,/#!$%^&*;:{}=\-_`~()'"?<>@[\]\\]/gu, ' ').replace(/\s+/gu, ' ').trim();

            if (!letterNorm.includes(candNorm) && (candStripped.length === 0 || !letterStripped.includes(candStripped))) {
              expect(isStringGrounded(candidate, letter)).toBe(false);
            }
          },
        ),
      );
    });

    it('grounding never accepts a random number absent from the letter', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 10_000, max: 10_000_000 }),
          fc.string({ minLength: 10, maxLength: 100 }),
          (num, letter) => {
            if (!letter.includes(String(num))) {
              expect(isNumberGrounded(num, letter)).toBe(false);
            }
          },
        ),
      );
    });
  });
});
