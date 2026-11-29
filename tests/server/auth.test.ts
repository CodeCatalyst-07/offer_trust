import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { authenticate, requireRole } from '../../src/server/auth/middleware.js';
import { createErrorHandler } from '../../src/server/middleware/error-handler.js';
import { requestId } from '../../src/server/middleware/request-id.js';
import type { AppEnv } from '../../src/server/types.js';
import {
  BAD_TOKEN,
  EXPIRED_TOKEN,
  VALID_TOKEN,
  bearer,
  buildApp,
  createMemoryLogger,
  fakeVerifier,
  type ErrorBody,
} from './helpers.js';

async function errorOf(res: Response): Promise<ErrorBody['error']> {
  return ((await res.json()) as ErrorBody).error;
}

describe('authentication middleware (via GET /api/me)', () => {
  it('returns 401 unauthenticated when the header is missing', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/me');
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('unauthenticated');
    expect(res.headers.get('www-authenticate')).toBe('Bearer');
  });

  it.each([
    ['a non-Bearer scheme', 'Basic dXNlcjpwYXNz'],
    ['an empty bearer value', 'Bearer '],
    ['a bearer value that is not a JWT', 'Bearer not-a-jwt'],
    ['a lower-case scheme', 'bearer aaaa.bbbb.cccc'],
    ['a token with illegal characters', 'Bearer aaaa.bb<script>.cccc'],
    ['extra segments after the token', 'Bearer aaaa.bbbb.cccc extra'],
    ['a token that is far too long', `Bearer ${'a'.repeat(5000)}.bbbb.cccc`],
  ])('returns 401 invalid_authorization_header for %s', async (_label, header) => {
    const { app } = buildApp();
    const res = await app.request('/api/me', { headers: { Authorization: header } });
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('invalid_authorization_header');
  });

  it('returns 401 invalid_token when the verifier rejects the token', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/me', { headers: bearer(BAD_TOKEN) });
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('invalid_token');
  });

  it('returns 401 token_expired for an expired token', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/me', { headers: bearer(EXPIRED_TOKEN) });
    expect(res.status).toBe(401);
    const error = await errorOf(res);
    expect(error.code).toBe('token_expired');
    expect(error.message).toMatch(/sign in again/i);
  });

  it('ignores cookies entirely', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/me', { headers: { Cookie: `session=${VALID_TOKEN}` } });
    expect(res.status).toBe(401);
  });

  it('does not call the verifier for a malformed header', async () => {
    let calls = 0;
    const app = new Hono<AppEnv>();
    app.use('*', requestId());
    app.get(
      '/protected',
      authenticate(() => {
        calls += 1;
        return Promise.reject(new Error('should not be called'));
      }),
      (c) => c.text('ok'),
    );
    app.onError(createErrorHandler(createMemoryLogger()));

    const res = await app.request('/protected', { headers: { Authorization: 'Bearer nope' } });
    expect(res.status).toBe(401);
    expect(calls).toBe(0);
  });

  it('lets a valid token through', async () => {
    const { app } = buildApp({ user: { uid: 'uid-123', claims: {} } });
    const res = await app.request('/api/me', { headers: bearer(VALID_TOKEN) });
    expect(res.status).toBe(200);
  });
});

describe('GET /api/me', () => {
  it('returns candidate when the token has no role claim', async () => {
    const { app } = buildApp({ user: { uid: 'uid-1', claims: { email_verified: true } } });
    const res = await app.request('/api/me', { headers: bearer(VALID_TOKEN) });
    expect(await res.json()).toEqual({ uid: 'uid-1', role: 'candidate' });
  });

  it.each(['candidate', 'hr', 'company', 'moderator'] as const)(
    'returns the %s role from claims',
    async (role) => {
      const { app } = buildApp({ user: { uid: 'uid-2', claims: { role } } });
      const res = await app.request('/api/me', { headers: bearer(VALID_TOKEN) });
      expect(await res.json()).toEqual({ uid: 'uid-2', role });
    },
  );

  it('treats an invalid role claim as candidate', async () => {
    const { app } = buildApp({ user: { uid: 'uid-3', claims: { role: 'admin' } } });
    const res = await app.request('/api/me', { headers: bearer(VALID_TOKEN) });
    expect(await res.json()).toEqual({ uid: 'uid-3', role: 'candidate' });
  });

  it('returns only uid and role, with no claims or personal data', async () => {
    const { app } = buildApp({
      user: { uid: 'uid-4', claims: { role: 'hr', email: 'ada@example.com', name: 'Ada' } },
    });
    const res = await app.request('/api/me', { headers: bearer(VALID_TOKEN) });
    expect(Object.keys((await res.json()) as object).sort()).toEqual(['role', 'uid']);
  });

  it('records the uid, not the token, in the request log', async () => {
    const logger = createMemoryLogger();
    const { app } = buildApp({ user: { uid: 'uid-5', claims: {} }, logger });
    await app.request('/api/me', { headers: bearer(VALID_TOKEN) });
    const line = logger.entries.find((e) => e.event === 'request');
    expect(line?.fields.uid).toBe('uid-5');
    expect(JSON.stringify(logger.entries)).not.toContain(VALID_TOKEN);
  });
});

describe('requireRole', () => {
  function appWithRoleGate(role: 'candidate' | 'hr' | 'company' | 'moderator') {
    const app = new Hono<AppEnv>();
    app.use('*', requestId());
    app.get(
      '/moderation',
      authenticate(fakeVerifier({ uid: 'u', claims: { role } })),
      requireRole('moderator'),
      (c) => c.json({ ok: true }),
    );
    app.get(
      '/either',
      authenticate(fakeVerifier({ uid: 'u', claims: { role } })),
      requireRole('hr', 'company'),
      (c) => c.json({ ok: true }),
    );
    app.get('/forgot-authenticate', requireRole('moderator'), (c) => c.json({ ok: true }));
    app.onError(createErrorHandler(createMemoryLogger()));
    return app;
  }

  it('returns 403 for a role that is not allowed', async () => {
    const res = await appWithRoleGate('candidate').request('/moderation', {
      headers: bearer(VALID_TOKEN),
    });
    expect(res.status).toBe(403);
    const error = await errorOf(res);
    expect(error.code).toBe('forbidden');
    expect(error.requestId).toBeTruthy();
  });

  it('returns 200 for an allowed role', async () => {
    const res = await appWithRoleGate('moderator').request('/moderation', {
      headers: bearer(VALID_TOKEN),
    });
    expect(res.status).toBe(200);
  });

  it('accepts any of several allowed roles and rejects others', async () => {
    expect(
      (await appWithRoleGate('hr').request('/either', { headers: bearer(VALID_TOKEN) })).status,
    ).toBe(200);
    expect(
      (await appWithRoleGate('company').request('/either', { headers: bearer(VALID_TOKEN) }))
        .status,
    ).toBe(200);
    expect(
      (await appWithRoleGate('moderator').request('/either', { headers: bearer(VALID_TOKEN) }))
        .status,
    ).toBe(403);
  });

  it('still returns 401 before 403 when there is no token', async () => {
    const res = await appWithRoleGate('moderator').request('/moderation');
    expect(res.status).toBe(401);
  });

  it('fails closed when a route forgets authenticate', async () => {
    const res = await appWithRoleGate('moderator').request('/forgot-authenticate', {
      headers: bearer(VALID_TOKEN),
    });
    expect(res.status).toBe(401);
  });
});
