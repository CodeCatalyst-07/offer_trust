import { describe, expect, it } from 'vitest';
import { MESSAGES, signInSchema, signUpSchema } from '../../src/shared/index.js';

function firstIssue(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return result.error?.issues[0];
}

describe('signInSchema', () => {
  it('accepts a valid email and any non-empty password, trimming the email', () => {
    const result = signInSchema.safeParse({ email: '  ada@example.com ', password: 'x' });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe('ada@example.com');
  });

  it('asks for the email when it is empty', () => {
    const issue = firstIssue(signInSchema.safeParse({ email: '   ', password: 'x' }));
    expect(issue).toMatchObject({ path: ['email'], message: MESSAGES.emailRequired });
  });

  it('explains the email format', () => {
    const issue = firstIssue(signInSchema.safeParse({ email: 'not-an-email', password: 'x' }));
    expect(issue).toMatchObject({ path: ['email'], message: MESSAGES.emailFormat });
  });

  it('asks for the password when it is empty', () => {
    const issue = firstIssue(signInSchema.safeParse({ email: 'ada@example.com', password: '' }));
    expect(issue).toMatchObject({ path: ['password'], message: MESSAGES.passwordRequired });
  });

  it('rejects unknown fields', () => {
    expect(
      signInSchema.safeParse({ email: 'ada@example.com', password: 'x', role: 'hr' }).success,
    ).toBe(false);
  });
});

describe('signUpSchema', () => {
  it('requires at least 8 characters', () => {
    const issue = firstIssue(
      signUpSchema.safeParse({ email: 'ada@example.com', password: 'short' }),
    );
    expect(issue).toMatchObject({ path: ['password'], message: MESSAGES.passwordLength });
  });

  it('reports a missing password as required, not as too short', () => {
    const result = signUpSchema.safeParse({ email: 'ada@example.com', password: '' });
    expect(result.error?.issues.map((i) => i.message)).toContain(MESSAGES.passwordRequired);
  });

  it('accepts a valid pair', () => {
    expect(
      signUpSchema.safeParse({ email: 'ada@example.com', password: 'long-enough-1' }).success,
    ).toBe(true);
  });
});
