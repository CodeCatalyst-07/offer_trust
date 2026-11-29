import { describe, expect, it } from 'vitest';
import {
  analysisResultSchema,
  flagSchema,
  hardStopSchema,
  nextActionSchema,
  offerFieldsSchema,
  verificationResultSchema,
} from '../../src/shared/index.js';

const plain = {
  saw: 'We saw a fee.',
  matters: 'Real employers do not charge.',
  todo: 'Do not pay.',
};
const flag = {
  id: 'payment_demand',
  source: 'rule' as const,
  ruleset: '2026.11.1',
  weight: 0.6,
  severity: 'high' as const,
  evidence: [{ field: 'text', quote: 'pay a fee' }],
  plain,
};

describe('offerFieldsSchema', () => {
  it('accepts an empty object (every field is optional)', () => {
    expect(offerFieldsSchema.safeParse({}).success).toBe(true);
  });

  it('accepts a full record', () => {
    const parsed = offerFieldsSchema.safeParse({
      candidateName: 'Asha Rao',
      baseSalary: 1200000,
      currency: 'INR',
      payComponents: [{ name: 'Basic', amount: 50000, period: 'monthly' }],
      offerDate: '2026-03-02',
      phones: ['+91 90000 00000'],
      confidence: { baseSalary: 'low', candidateName: 'high' },
    });
    expect(parsed.success).toBe(true);
  });

  it.each([
    ['unknown keys', { surprise: 1 }],
    ['a non-ISO date', { offerDate: '02/03/2026' }],
    ['a negative amount', { baseSalary: -1 }],
    ['a non-finite amount', { baseSalary: Number.POSITIVE_INFINITY }],
    ['an unknown pay period', { payComponents: [{ name: 'x', amount: 1, period: 'sometimes' }] }],
    ['an unknown confidence field', { confidence: { nope: 'high' } }],
    ['an over-long string', { companyName: 'x'.repeat(2001) }],
  ])('rejects %s', (_label, value) => {
    expect(offerFieldsSchema.safeParse(value).success).toBe(false);
  });
});

describe('flagSchema', () => {
  it('accepts a valid flag', () => {
    expect(flagSchema.safeParse(flag).success).toBe(true);
  });

  it('requires at least one evidence quote', () => {
    expect(flagSchema.safeParse({ ...flag, evidence: [] }).success).toBe(false);
  });

  it('rejects a weight outside 0 to 1', () => {
    expect(flagSchema.safeParse({ ...flag, weight: 1.2 }).success).toBe(false);
  });

  it('rejects unknown keys', () => {
    expect(flagSchema.safeParse({ ...flag, extra: true }).success).toBe(false);
  });
});

describe('analysis schemas', () => {
  const verification = {
    status: 'unverified' as const,
    reasons: ['no_record' as const],
    diffs: [],
  };
  const action = { id: 'a', headline: 'Take care', steps: ['Check the website'] };

  it('accepts a complete result', () => {
    const result = {
      flags: [flag],
      score: 0.6,
      band: 'high',
      hardStops: [],
      verification,
      duplicates: [],
      action,
      rulesetVersion: '2026.11.1',
      truncated: false,
    };
    expect(analysisResultSchema.safeParse(result).success).toBe(true);
  });

  it('rejects an unknown band', () => {
    expect(
      analysisResultSchema.safeParse({
        flags: [],
        score: 0,
        band: 'severe',
        hardStops: [],
        verification,
        duplicates: [],
        action,
        rulesetVersion: 'x',
        truncated: false,
      }).success,
    ).toBe(false);
  });

  it('validates verification, hard stops and actions', () => {
    expect(verificationResultSchema.safeParse(verification).success).toBe(true);
    expect(verificationResultSchema.safeParse({ ...verification, status: 'forged' }).success).toBe(
      false,
    );
    expect(hardStopSchema.safeParse({ id: 'issuer_mismatch', flagIds: ['x'] }).success).toBe(true);
    expect(hardStopSchema.safeParse({ id: 'other', flagIds: ['x'] }).success).toBe(false);
    expect(nextActionSchema.safeParse({ id: 'a', headline: 'h', steps: [] }).success).toBe(false);
  });
});
