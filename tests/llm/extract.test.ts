import { describe, expect, it } from 'vitest';
import {
  extractFields,
  FakeProvider,
  LlmCache,
  type ExtractFieldsResult,
} from '../../src/llm/index.js';

describe('extractFields', () => {
  const sampleLetter = `
    Acme Software India Pvt Ltd
    Offer of Employment
    Dear Ananya Sharma,
    We are pleased to offer you the position of Software Engineer at Acme Software India.
    Annual CTC: INR 15,00,000 (15 LPA).
    Joining Date: 2026-07-01.
    Signatory: Rajesh Verma, Director of Engineering.
  `;

  it('extracts fields successfully with single attempt', async () => {
    const fake = new FakeProvider({
      defaultResponse: JSON.stringify({
        candidateName: 'Ananya Sharma',
        companyName: 'Acme Software India',
        roleTitle: 'Software Engineer',
        baseSalary: 1_500_000,
        joiningDate: '2026-07-01',
        signatoryName: 'Rajesh Verma',
        confidence: {
          candidateName: 'high',
          companyName: 'high',
          roleTitle: 'high',
          baseSalary: 'high',
        },
      }),
    });

    const res = await extractFields(sampleLetter, { provider: fake });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.attempts).toBe(1);
      expect(res.value.fields.candidateName).toBe('Ananya Sharma');
      expect(res.value.fields.baseSalary).toBe(1_500_000);
      expect(res.value.ungroundedFields.length).toBe(0);
    }

    // Verify delimiters in the prompt
    expect(fake.calls.length).toBe(1);
    expect(fake.calls[0]!.user).toContain('<<<LETTER>>>');
    expect(fake.calls[0]!.user).toContain('<<<END_LETTER>>>');
  });

  it('redacts sensitive numbers like Aadhaar and PAN before sending to LLM', async () => {
    const letterWithSensitive = `
      Acme Corp Offer Letter
      Candidate: Ananya Sharma
      PAN: ABCDE1234F
      Aadhaar: 3675 9834 6012
    `;

    const fake = new FakeProvider({
      defaultResponse: JSON.stringify({ candidateName: 'Ananya Sharma' }),
    });

    await extractFields(letterWithSensitive, { provider: fake });
    expect(fake.calls.length).toBe(1);
    const sentPrompt = fake.calls[0]!.user;

    // Sensitive numbers should not be present in raw form in the prompt sent to LLM
    expect(sentPrompt).not.toContain('ABCDE1234F');
    expect(sentPrompt).toContain('[REDACTED:pan]');
  });

  it('triggers repair retry when first response is malformed JSON', async () => {
    const fake = new FakeProvider({
      queue: [
        'Here is the JSON you requested:\n{ candidateName: Ananya Sharma, unquoted }',
        JSON.stringify({
          candidateName: 'Ananya Sharma',
          roleTitle: 'Software Engineer',
          confidence: { candidateName: 'high' },
        }),
      ],
    });

    const res = await extractFields(sampleLetter, { provider: fake, cache: new LlmCache() });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.attempts).toBe(2);
      expect(res.value.fields.candidateName).toBe('Ananya Sharma');
      expect(res.value.fields.roleTitle).toBe('Software Engineer');
    }
    expect(fake.calls.length).toBe(2);
    expect(fake.calls[1]!.user).toContain('Invalid output received');
  });

  it('returns invalid_output error when repair attempt also fails', async () => {
    const fake = new FakeProvider({
      queue: [
        'Invalid JSON response attempt 1',
        'Still invalid JSON response attempt 2',
      ],
    });

    const res = await extractFields(sampleLetter, { provider: fake, cache: new LlmCache() });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe('invalid_output');
    }
    expect(fake.calls.length).toBe(2);
  });

  it('uses cache on repeat calls with identical text', async () => {
    const cache = new LlmCache<ExtractFieldsResult>();
    const fake = new FakeProvider({
      defaultResponse: JSON.stringify({
        candidateName: 'Ananya Sharma',
      }),
    });

    const r1 = await extractFields(sampleLetter, { provider: fake, cache });
    expect(r1.ok).toBe(true);
    expect(fake.calls.length).toBe(1);

    const r2 = await extractFields(sampleLetter, { provider: fake, cache });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.value.fromCache).toBe(true);
    }
    // Provider was not called again
    expect(fake.calls.length).toBe(1);
  });

  it('handles provider error on first attempt', async () => {
    const fake = new FakeProvider({
      queue: [{ kind: 'rate_limited', message: 'Too many requests' }],
    });

    const res = await extractFields(sampleLetter, { provider: fake, cache: new LlmCache() });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('rate_limited');
  });

  it('handles provider error during repair attempt', async () => {
    const fake = new FakeProvider({
      queue: [
        'Invalid JSON',
        { kind: 'upstream', message: 'Model server failure' },
      ],
    });

    const res = await extractFields(sampleLetter, { provider: fake, cache: new LlmCache() });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('upstream');
  });

  it('handles aborted signal cleanly', async () => {
    const controller = new AbortController();
    controller.abort();

    const fake = new FakeProvider();
    const res = await extractFields(sampleLetter, {
      provider: fake,
      signal: controller.signal,
      cache: new LlmCache(),
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('timeout');
  });

  it('aborts when signal fires while in-flight', async () => {
    const controller = new AbortController();
    const fake = new FakeProvider({
      handler: async (_req, signal) => {
        return new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            resolve({
              ok: false,
              error: { kind: 'timeout', message: 'aborted' },
            });
          });
          controller.abort();
        });
      },
    });

    const res = await extractFields(sampleLetter, {
      provider: fake,
      signal: controller.signal,
      cache: new LlmCache(),
    });
    expect(res.ok).toBe(false);
  });
});
