import { describe, expect, it, vi } from 'vitest';
import { grantRole, parseGrantRoleArgs, type ClaimsAdmin } from '../../scripts/lib/grant-role.js';

describe('parseGrantRoleArgs', () => {
  it.each(['candidate', 'hr', 'company', 'moderator'])('accepts the %s role', (role) => {
    expect(parseGrantRoleArgs(['ada@example.com', role])).toEqual({
      ok: true,
      value: { email: 'ada@example.com', role },
    });
  });

  it('trims the email', () => {
    const result = parseGrantRoleArgs(['  ada@example.com ', 'hr']);
    expect(result.ok && result.value.email).toBe('ada@example.com');
  });

  it.each([
    ['an unknown role', ['ada@example.com', 'admin']],
    ['a wrong-case role', ['ada@example.com', 'HR']],
    ['a missing role', ['ada@example.com']],
    ['a missing email', []],
    ['extra arguments', ['ada@example.com', 'hr', 'extra']],
    ['an invalid email', ['not-an-email', 'hr']],
    ['arguments in the wrong order', ['hr', 'ada@example.com']],
  ])('rejects %s with a usage message', (_label, argv) => {
    const result = parseGrantRoleArgs(argv);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('Usage: npm run grant-role');
  });

  it('lists the valid roles in the error', () => {
    const result = parseGrantRoleArgs(['ada@example.com', 'root']);
    expect(!result.ok && result.error).toContain('candidate, hr, company, moderator');
  });
});

describe('grantRole', () => {
  function fakeAuth(existing?: Record<string, unknown>) {
    const auth = {
      getUserByEmail: vi.fn(() => Promise.resolve({ uid: 'uid-42', customClaims: existing })),
      setCustomUserClaims: vi.fn(() => Promise.resolve()),
    } satisfies ClaimsAdmin;
    return auth;
  }

  it('sets the role claim and returns the uid and role', async () => {
    const auth = fakeAuth();
    const result = await grantRole(auth, { email: 'ada@example.com', role: 'moderator' });
    expect(result).toEqual({ ok: true, value: { uid: 'uid-42', role: 'moderator' } });
    expect(auth.getUserByEmail).toHaveBeenCalledWith('ada@example.com');
    expect(auth.setCustomUserClaims).toHaveBeenCalledWith('uid-42', { role: 'moderator' });
  });

  it('keeps other custom claims and replaces an older role', async () => {
    const auth = fakeAuth({ role: 'hr', betaUser: true });
    await grantRole(auth, { email: 'ada@example.com', role: 'company' });
    expect(auth.setCustomUserClaims).toHaveBeenCalledWith('uid-42', {
      role: 'company',
      betaUser: true,
    });
  });

  it('returns a clear message when the user does not exist, and sets nothing', async () => {
    const auth = fakeAuth();
    auth.getUserByEmail.mockRejectedValueOnce(
      Object.assign(new Error('raw'), { code: 'auth/user-not-found' }),
    );
    const result = await grantRole(auth, { email: 'nobody@example.com', role: 'hr' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('create an account first');
      expect(result.error).not.toContain('raw');
    }
    expect(auth.setCustomUserClaims).not.toHaveBeenCalled();
  });

  it('rethrows unexpected failures for the runner to report', async () => {
    const auth = fakeAuth();
    const failure = Object.assign(new Error('boom'), { code: 'auth/internal-error' });
    auth.getUserByEmail.mockRejectedValueOnce(failure);
    await expect(grantRole(auth, { email: 'ada@example.com', role: 'hr' })).rejects.toBe(failure);
  });
});
