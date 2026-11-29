import { describe, expect, it } from 'vitest';
import {
  createFirebaseTokenVerifier,
  resolveServiceAccount,
} from '../../src/server/auth/firebase-verifier.js';

class FakeFirebaseError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

// The SDK can throw anything; tests rethrow non-Error values on purpose.
const verifierThrowing = (error: unknown) =>
  // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
  createFirebaseTokenVerifier({ verifyIdToken: () => Promise.reject(error) });

describe('createFirebaseTokenVerifier', () => {
  it('returns the uid and the decoded claims on success', async () => {
    const verify = createFirebaseTokenVerifier({
      verifyIdToken: () => Promise.resolve({ uid: 'u1', role: 'hr', aud: 'demo' }),
    });
    expect(await verify('t')).toEqual({
      ok: true,
      value: { uid: 'u1', claims: { uid: 'u1', role: 'hr', aud: 'demo' } },
    });
  });

  it('maps auth/id-token-expired to expired', async () => {
    const result = await verifierThrowing(
      new FakeFirebaseError('auth/id-token-expired', 'expired'),
    )('t');
    expect(result).toEqual({ ok: false, error: 'expired' });
  });

  it.each([
    'auth/argument-error',
    'auth/invalid-id-token',
    'auth/id-token-revoked',
    'auth/user-disabled',
    'auth/user-not-found',
  ])('maps %s to invalid', async (code) => {
    const result = await verifierThrowing(new FakeFirebaseError(code, 'detail'))('t');
    expect(result).toEqual({ ok: false, error: 'invalid' });
  });

  it('drops provider error text from the result', async () => {
    const result = await verifierThrowing(
      new FakeFirebaseError(
        'auth/argument-error',
        'Firebase ID token has invalid signature: SECRET',
      ),
    )('t');
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });

  it.each([
    ['an outage code', new FakeFirebaseError('auth/internal-error', 'upstream down')],
    ['a network error', new FakeFirebaseError('app/network-error', 'ECONNRESET')],
    ['a plain error', new Error('boom')],
    ['a non-error value', 'boom'],
  ])('rethrows %s so it becomes a 500, not a 401', async (_label, error) => {
    await expect(verifierThrowing(error)('t')).rejects.toBe(error);
  });
});

describe('resolveServiceAccount', () => {
  const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64');
  const account = (projectId: string) => ({
    project_id: projectId,
    client_email: 'svc@example.invalid',
    private_key: '-----BEGIN PRIVATE KEY-----\nSYNTHETIC\n-----END PRIVATE KEY-----\n',
  });

  it('returns the account when the project matches', () => {
    expect(
      resolveServiceAccount({ projectId: 'p1', serviceAccountB64: encode(account('p1')) }),
    ).toMatchObject({
      projectId: 'p1',
      clientEmail: 'svc@example.invalid',
    });
  });

  it('fails fast when the key belongs to a different project', () => {
    expect(() =>
      resolveServiceAccount({ projectId: 'p1', serviceAccountB64: encode(account('other')) }),
    ).toThrow('different project');
  });

  it('fails with a clear message when the value cannot be decoded', () => {
    expect(() => resolveServiceAccount({ projectId: 'p1', serviceAccountB64: '%%%' })).toThrow(
      'FIREBASE_SERVICE_ACCOUNT_B64',
    );
  });

  it('never includes key material in the mismatch error', () => {
    try {
      resolveServiceAccount({ projectId: 'p1', serviceAccountB64: encode(account('other')) });
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain('SYNTHETIC');
      expect((error as Error).message).not.toContain('other');
    }
  });
});
