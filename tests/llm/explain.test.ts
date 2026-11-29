import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { err } from '../../src/shared/index.js';
import {
  explainReport,
  FakeProvider,
  generateTemplateExplanation,
  LlmCache,
  llmError,
  validateExplanation,
  type ExplainReportInput,
  type ExplainReportResult,
  type Explanation,
} from '../../src/llm/index.js';

describe('explainReport and validateExplanation', () => {
  const sampleInput: ExplainReportInput = {
    outcome: 'unverified',
    band: 'high',
    flags: [
      {
        id: 'payment_demand',
        severity: 'high',
        quote: 'Pay INR 5000',
        title: 'Payment demanded',
      },
      {
        id: 'urgency_deadline',
        severity: 'medium',
        quote: 'Offer expires in 24 hours',
        title: 'Urgent deadline',
      },
    ],
    actionIds: ['candidate-unverified-serious-payment'],
    language: 'en',
  };

  describe('validateExplanation', () => {
    it('approves a valid, safe explanation aligned with input findings', () => {
      const validExplanation: Explanation = {
        summary:
          'We identified high risk signals in this offer document and could not verify it against an issuer record.',
        perFlag: [
          {
            flagId: 'payment_demand',
            text: 'The document requests an advance payment of INR 5000 for verification.',
          },
          {
            flagId: 'urgency_deadline',
            text: 'The letter imposes a short 24 hours deadline to pressure candidate action.',
          },
        ],
        nextSteps: [
          'Contact the recruiting company directly via their official corporate website.',
          'Do not send any advance payment.',
        ],
      };

      const res = validateExplanation(validExplanation, sampleInput);
      expect(res.valid).toBe(true);
    });

    it('rejects output with unknown flagIds not in input', () => {
      const invalid: Explanation = {
        summary: 'Risk signals found.',
        perFlag: [
          {
            flagId: 'unknown_hallucinated_flag',
            text: 'Some signal text',
          },
        ],
        nextSteps: ['Check official site'],
      };

      const res = validateExplanation(invalid, sampleInput);
      expect(res.valid).toBe(false);
      expect(res.reason).toContain('Unknown flagId in output');
    });

    it('rejects output containing banned wording about the document', () => {
      for (const bannedPhrase of [
        'This is a fake offer letter.',
        'We found this is a forged document.',
        'This is a fraudulent offer.',
      ]) {
        const invalid: Explanation = {
          summary: bannedPhrase,
          perFlag: [{ flagId: 'payment_demand', text: 'Fee asked' }],
          nextSteps: ['Stop'],
        };

        const res = validateExplanation(invalid, sampleInput);
        expect(res.valid).toBe(false);
        expect(res.reason).toContain('Contains banned wording');
      }
    });

    it('rejects output introducing invented numbers not in input', () => {
      const invalid: Explanation = {
        summary: 'Risk signals observed.',
        perFlag: [
          {
            flagId: 'payment_demand',
            text: 'They asked for 999999 dollars which is abnormal.', // 999999 is not in input
          },
        ],
        nextSteps: ['Verify'],
      };

      const res = validateExplanation(invalid, sampleInput);
      expect(res.valid).toBe(false);
      expect(res.reason).toContain('Invented number not in input');
    });

    it('rejects output containing URLs or domains', () => {
      const invalid: Explanation = {
        summary: 'Visit https://external-verify.com to see details.',
        perFlag: [{ flagId: 'payment_demand', text: 'Fee asked' }],
        nextSteps: ['Check www.example.org'],
      };

      const res = validateExplanation(invalid, sampleInput);
      expect(res.valid).toBe(false);
      expect(res.reason).toContain('Contains URL or domain name');
    });

    it('rejects output with instructions to pay money or share credentials', () => {
      const invalidPay: Explanation = {
        summary: 'You should pay the fee to proceed with onboarding.',
        perFlag: [{ flagId: 'payment_demand', text: 'Transfer money quickly' }],
        nextSteps: ['Deposit cash immediately'],
      };
      expect(validateExplanation(invalidPay, sampleInput).valid).toBe(false);

      const invalidData: Explanation = {
        summary: 'Please provide your OTP to complete verification.',
        perFlag: [{ flagId: 'payment_demand', text: 'Share your password' }],
        nextSteps: ['Send card number'],
      };
      expect(validateExplanation(invalidData, sampleInput).valid).toBe(false);
    });

    it('rejects output exceeding length caps', () => {
      const longSummary: Explanation = {
        summary: 'a'.repeat(501),
        perFlag: [],
        nextSteps: [],
      };
      expect(validateExplanation(longSummary, sampleInput).valid).toBe(false);

      const longFlag: Explanation = {
        summary: 'Normal summary',
        perFlag: [{ flagId: 'payment_demand', text: 'b'.repeat(401) }],
        nextSteps: [],
      };
      expect(validateExplanation(longFlag, sampleInput).valid).toBe(false);
    });
  });

  describe('generateTemplateExplanation fallback', () => {
    it('produces calm, compliant wording for verified offers', () => {
      const t = generateTemplateExplanation({
        outcome: 'verified',
        band: 'low',
        flags: [],
        actionIds: [],
      });
      expect(t.summary).toContain('matches the registered issuer record');
      expect(t.nextSteps.length).toBeGreaterThan(0);
    });

    it('produces calm, compliant wording for mismatch offers', () => {
      const t = generateTemplateExplanation({
        outcome: 'mismatch',
        band: 'high',
        flags: [{ id: 'issuer_mismatch', severity: 'critical' }],
        actionIds: [],
      });
      expect(t.summary).toContain('does not match the official issuer record');
    });

    it('produces calm, compliant wording for unverified offers with medium and low risk', () => {
      const med = generateTemplateExplanation({
        outcome: 'unverified',
        band: 'medium',
        flags: [{ id: 'custom_signal', title: 'Custom Signal', severity: 'medium' }],
        actionIds: [],
      });
      expect(med.summary).toContain('Potential risk signals');
      expect(med.perFlag[0]!.text).toContain('Custom Signal');

      const low = generateTemplateExplanation({
        outcome: 'unverified',
        band: 'low',
        flags: [],
        actionIds: [],
      });
      expect(low.summary).toContain('No official issuer record was found');
    });

    it('returns cached result on repeat explainReport calls with identical input', async () => {
      const cache = new LlmCache<ExplainReportResult>();
      const fake = new FakeProvider({
        defaultResponse: JSON.stringify({
          summary: 'We identified risk signals.',
          perFlag: [{ flagId: 'payment_demand', text: 'Demand fee' }],
          nextSteps: ['Verify'],
        }),
      });

      const r1 = await explainReport(sampleInput, { provider: fake, cache });
      expect(r1.source).toBe('ai');
      expect(fake.calls.length).toBe(1);

      const r2 = await explainReport(sampleInput, { provider: fake, cache });
      expect(r2.source).toBe('ai');
      // Second call returned from cache
      expect(fake.calls.length).toBe(1);
    });
  });

  describe('explainReport integration and fallback', () => {
    it('returns AI explanation when model output passes validation', async () => {
      const fake = new FakeProvider({
        defaultResponse: JSON.stringify({
          summary: 'We identified risk signals and could not verify the offer.',
          perFlag: [
            { flagId: 'payment_demand', text: 'Payment demand of INR 5000 identified.' },
            { flagId: 'urgency_deadline', text: 'Short 24 hours deadline applied.' },
          ],
          nextSteps: ['Contact the employer through official channels.'],
        }),
      });

      const res = await explainReport(sampleInput, { provider: fake });
      expect(res.source).toBe('ai');
      expect(res.lang).toBe('en');
      expect(res.explanation.perFlag.length).toBe(2);
    });

    it('falls back to template when model returns banned wording', async () => {
      const fake = new FakeProvider({
        defaultResponse: JSON.stringify({
          summary: 'This is a fake offer letter created by scammers.',
          perFlag: [{ flagId: 'payment_demand', text: 'Demand fee' }],
          nextSteps: ['Ignore it'],
        }),
      });

      const res = await explainReport(sampleInput, { provider: fake, cache: new LlmCache() });
      expect(res.source).toBe('template');
      expect(res.lang).toBe('en');
      expect(res.explanation.summary).not.toContain('fake offer letter');
      expect(res.explanation.summary).toContain('could not verify this offer');
    });

    it('falls back to template when provider errors out', async () => {
      const fake = new FakeProvider({
        queue: [llmError('network', 'Network connection failed')],
      });

      const res = await explainReport(sampleInput, { provider: fake, cache: new LlmCache() });
      expect(res.source).toBe('template');
      expect(res.lang).toBe('en');
      expect(res.explanation.summary.length).toBeGreaterThan(0);
    });

    it('honestly reports lang: en when falling back from Hindi', async () => {
      const fake = new FakeProvider({
        queue: [llmError('timeout', 'Model timeout')],
      });

      const res = await explainReport(
        { ...sampleInput, language: 'hi' },
        { provider: fake, cache: new LlmCache() },
      );
      expect(res.source).toBe('template');
      expect(res.lang).toBe('en'); // Honest fallback language
    });

    it('falls back to template when model returns invalid JSON', async () => {
      const fake = new FakeProvider({
        defaultResponse: 'Not valid JSON at all',
      });

      const res = await explainReport(sampleInput, { provider: fake, cache: new LlmCache() });
      expect(res.source).toBe('template');
      expect(res.lang).toBe('en');
    });

    it('handles aborted signal by falling back to template', async () => {
      const controller = new AbortController();
      controller.abort();

      const fake = new FakeProvider();
      const res = await explainReport(sampleInput, {
        provider: fake,
        signal: controller.signal,
        cache: new LlmCache(),
      });
      expect(res.source).toBe('template');
    });

    it('falls back to template when signal aborts in flight', async () => {
      const controller = new AbortController();
      const fake = new FakeProvider({
        handler: async (_req, signal) => {
          return new Promise((resolve) => {
            signal.addEventListener('abort', () => {
              resolve(err(llmError('timeout', 'aborted')));
            });
            controller.abort();
          });
        },
      });

      const res = await explainReport(sampleInput, {
        provider: fake,
        signal: controller.signal,
        cache: new LlmCache(),
      });
      expect(res.source).toBe('template');
    });

    it('truncates long quotes in template generator', () => {
      const t = generateTemplateExplanation({
        outcome: 'unverified',
        band: 'medium',
        flags: [{ id: 'payment_demand', severity: 'high', quote: 'x'.repeat(450) }],
        actionIds: [],
      });
      expect(t.perFlag[0]!.text.length).toBeLessThanOrEqual(400);
      expect(t.perFlag[0]!.text.endsWith('...')).toBe(true);
    });
  });

  describe('property tests (fast-check)', () => {
    it('validateExplanation never accepts an unknown flag ID', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 3, maxLength: 20 }).filter((s) => !['payment_demand', 'urgency_deadline'].includes(s)),
          (randomFlagId) => {
            const candidate: Explanation = {
              summary: 'Summary with no numbers',
              perFlag: [{ flagId: randomFlagId, text: 'Some text' }],
              nextSteps: ['Safe next step'],
            };
            const result = validateExplanation(candidate, sampleInput);
            expect(result.valid).toBe(false);
          },
        ),
      );
    });

    it('validateExplanation never accepts banned verdict phrases', () => {
      const badVerdicts = ['fake document', 'forged letter', 'fraudulent offer'];
      fc.assert(
        fc.property(
          fc.constantFrom(...badVerdicts),
          fc.string({ minLength: 0, maxLength: 50 }),
          (badPhrase, extra) => {
            const candidate: Explanation = {
              summary: `Attention: ${badPhrase} ${extra}`,
              perFlag: [{ flagId: 'payment_demand', text: 'Fee asked' }],
              nextSteps: ['Step 1'],
            };
            const result = validateExplanation(candidate, sampleInput);
            expect(result.valid).toBe(false);
          },
        ),
      );
    });
  });
});
