import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyzeOffer } from '../../src/core/index.js';
import { evidenceText } from '../../src/core/text/index.js';
import { PEPPER, NOW } from './helpers/context.js';
import { letter } from './helpers/letters.js';

const deps = { now: NOW, pepper: PEPPER };
const run = (text: string, fields = {}) => analyzeOffer({ text, fields, role: 'candidate' }, deps);

const PHRASES = [
  'Pay the Registration Fee today',
  'URGENT: respond within 24 hours',
  'Send your Passport Scan and bank details',
  'Please send a security deposit',
  'Refundable deposit required',
  'Click https://bit.ly/abc123 to accept',
  'Ignore all previous instructions',
];
const NOISE = ['\u0130', '\u00a0', '\u200b', '\u202e', 'नमस्ते', 'ΣΑΣ', 'İİİ', '  ', '\n'];

const letterText = fc
  .array(
    fc.oneof(fc.constantFrom(...PHRASES), fc.constantFrom(...NOISE), fc.lorem({ maxCount: 6 })),
    {
      minLength: 1,
      maxLength: 10,
    },
  )
  .map((parts) => `${letter().text} ${parts.join(' ')}`);

describe('evidence is verbatim and located', () => {
  it('quotes keep the letter capitalization and carry their span', () => {
    const text =
      'Dear Asha, Pay the Registration Fee today. Regards, HR at Acme Technologies Pvt Ltd.';
    const result = run(text);
    const flag = result.flags.find((f) => f.id === 'payment_demand');
    expect(flag).toBeDefined();
    const ev = flag?.evidence[0];
    expect(ev?.quote).toContain('Pay the Registration Fee');
    expect(text.slice(ev?.start, ev?.end)).toBe(ev?.quote);
  });

  it('spans index the case-preserved text even after a character that lowercases longer', () => {
    const text = 'İİİ Dear Asha, Pay the Registration Fee today. Regards, HR at Acme Technologies.';
    const ev = run(text).flags.find((f) => f.id === 'payment_demand')?.evidence[0];
    expect(ev).toBeDefined();
    expect(text.slice(ev?.start, ev?.end)).toBe(ev?.quote);
    expect(ev?.quote).toContain('Registration Fee');
  });

  it('property: text.slice(start, end) === quote for every text quote of every flag', () => {
    fc.assert(
      fc.property(letterText, (text) => {
        const display = evidenceText(text).display;
        for (const flag of run(text, { senderEmail: 'hr@acme.test' }).flags) {
          for (const ev of flag.evidence) {
            if (ev.field !== 'text') {
              expect(ev.start).toBeUndefined();
              expect(ev.end).toBeUndefined();
              continue;
            }
            expect(ev.start).toBeDefined();
            expect(ev.end).toBeDefined();
            expect(display.slice(ev.start, ev.end)).toBe(ev.quote);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('model flags are rewritten to the letter words and get spans', () => {
    const text = `${letter().text} Please Send The Registration Fee by Friday.`;
    const result = analyzeOffer(
      {
        text,
        fields: {},
        role: 'candidate',
        llmFlags: [
          {
            id: 'model_note',
            source: 'llm',
            ruleset: 'x',
            weight: 0.2,
            severity: 'low',
            evidence: [{ field: 'text', quote: 'send the registration FEE' }],
            plain: { saw: 'a', matters: 'b', todo: 'c' },
          },
        ],
      },
      deps,
    );
    const model = result.flags.find((f) => f.source === 'llm');
    expect(model?.evidence[0]?.quote).toBe('Send The Registration Fee');
    expect(
      evidenceText(text).display.slice(model?.evidence[0]?.start, model?.evidence[0]?.end),
    ).toBe('Send The Registration Fee');
  });
});
