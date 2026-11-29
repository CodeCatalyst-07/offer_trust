import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, createApiClient } from '../../src/web/lib/api';
import { describeAuthError } from '../../src/web/lib/auth-errors';
import { createLazyAuthClient, type AuthClient } from '../../src/web/lib/auth-client';
import { readFirebaseConfig } from '../../src/web/lib/firebase-config';
import { decideAccess, navigationFor, ROUTES } from '../../src/web/shell/routes';

describe('readFirebaseConfig', () => {
  const complete = {
    VITE_FIREBASE_API_KEY: 'public-api-key',
    VITE_FIREBASE_AUTH_DOMAIN: 'demo.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'demo',
    VITE_FIREBASE_APP_ID: '1:123:web:abc',
  };

  it('returns the public settings when all required values are present', () => {
    expect(readFirebaseConfig(complete)).toEqual({
      ok: true,
      value: {
        apiKey: 'public-api-key',
        authDomain: 'demo.firebaseapp.com',
        projectId: 'demo',
        appId: '1:123:web:abc',
      },
    });
  });

  it('includes the optional sender id when set and trims whitespace', () => {
    const result = readFirebaseConfig({
      ...complete,
      VITE_FIREBASE_API_KEY: '  public-api-key ',
      VITE_FIREBASE_MESSAGING_SENDER_ID: ' 123 ',
    });
    expect(result.ok && result.value.apiKey).toBe('public-api-key');
    expect(result.ok && result.value.messagingSenderId).toBe('123');
  });

  it('gives a friendly, actionable error that names every missing variable', () => {
    const result = readFirebaseConfig({ VITE_FIREBASE_AUTH_DOMAIN: 'demo.firebaseapp.com' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Sign-in is not set up yet');
      for (const name of [
        'VITE_FIREBASE_API_KEY',
        'VITE_FIREBASE_PROJECT_ID',
        'VITE_FIREBASE_APP_ID',
      ]) {
        expect(result.error).toContain(name);
      }
      expect(result.error).not.toContain('VITE_FIREBASE_AUTH_DOMAIN');
      expect(result.error).toContain('.env.local');
    }
  });

  it('treats blank and non-string values as missing', () => {
    const result = readFirebaseConfig({
      ...complete,
      VITE_FIREBASE_API_KEY: '   ',
      VITE_FIREBASE_APP_ID: 42,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('VITE_FIREBASE_API_KEY');
      expect(result.error).toContain('VITE_FIREBASE_APP_ID');
    }
  });
});

describe('createApiClient', () => {
  const schema = z.object({ ok: z.boolean() });

  function respond(body: unknown, init: ResponseInit = {}) {
    return vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, init)));
  }

  it('attaches the Bearer token and never sends cookies', async () => {
    const fetchFn = respond({ ok: true });
    const api = createApiClient({ getToken: () => Promise.resolve('tok.en.value'), fetchFn });
    expect(await api.request('/api/thing', schema)).toEqual({ ok: true });

    const [path, init] = fetchFn.mock.calls[0] ?? [];
    expect(path).toBe('/api/thing');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok.en.value');
    expect(init?.credentials).toBe('omit');
    expect(init?.method).toBe('GET');
  });

  it('omits Authorization when signed out', async () => {
    const fetchFn = respond({ ok: true });
    const api = createApiClient({ getToken: () => Promise.resolve(null), fetchFn });
    await api.request('/api/thing', schema);
    expect(
      (fetchFn.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization,
    ).toBeUndefined();
  });

  it('sends JSON bodies with a content type', async () => {
    const fetchFn = respond({ ok: true });
    const api = createApiClient({ getToken: () => Promise.resolve(null), fetchFn });
    await api.request('/api/thing', schema, { method: 'POST', body: { a: 1 } });
    const init = fetchFn.mock.calls[0]?.[1];
    expect(init?.body).toBe('{"a":1}');
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('turns the error envelope into an ApiError with the request id', async () => {
    const fetchFn = respond(
      {
        error: { code: 'token_expired', message: 'Your session has expired.', requestId: 'req-1' },
      },
      { status: 401 },
    );
    const api = createApiClient({ getToken: () => Promise.resolve('a.b.c'), fetchFn });
    await expect(api.request('/api/me', schema)).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'token_expired',
      message: 'Your session has expired.',
      requestId: 'req-1',
    });
  });

  it('handles an error response that is not our envelope', async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })),
    );
    const api = createApiClient({ getToken: () => Promise.resolve(null), fetchFn });
    const error = (await api.request('/api/me', schema).catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('unexpected_error');
    expect(error.message).not.toContain('Bad gateway');
  });

  it('reports network failures in plain language', async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch')));
    const api = createApiClient({ getToken: () => Promise.resolve(null), fetchFn });
    await expect(api.request('/api/me', schema)).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    });
  });

  it('rejects a success response that breaks the contract', async () => {
    const api = createApiClient({
      getToken: () => Promise.resolve(null),
      fetchFn: respond({ nope: 1 }),
    });
    await expect(api.request('/api/me', schema)).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('falls back to the global fetch when none is injected', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = respond({ ok: true });
    try {
      const api = createApiClient({ getToken: () => Promise.resolve(null) });
      expect(await api.request('/api/thing', schema)).toEqual({ ok: true });
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('describeAuthError', () => {
  it('gives identical wording for unknown accounts and wrong passwords', () => {
    const messages = [
      'auth/user-not-found',
      'auth/wrong-password',
      'auth/invalid-credential',
      'auth/invalid-login-credentials',
    ].map((code) => describeAuthError({ code }).message);
    expect(new Set(messages).size).toBe(1);
  });

  it.each([
    ['auth/invalid-email', 'email'],
    ['auth/email-already-in-use', 'email'],
    ['auth/weak-password', 'password'],
    ['auth/too-many-requests', undefined],
    ['auth/user-disabled', undefined],
    ['auth/network-request-failed', undefined],
    ['auth/operation-not-allowed', undefined],
    ['auth/unknown-thing', undefined],
  ])('maps %s to field %s with a non-empty message', (code, field) => {
    const problem = describeAuthError({ code, message: 'Firebase: Error (raw)' });
    expect(problem.field).toBe(field);
    expect(problem.message.length).toBeGreaterThan(10);
    expect(problem.message).not.toContain('Firebase');
  });

  it('copes with values that are not errors', () => {
    expect(describeAuthError(undefined).field).toBeUndefined();
    expect(describeAuthError('boom').message).toContain('Something went wrong');
    expect(describeAuthError(null).message).toContain('Something went wrong');
  });
});

describe('createLazyAuthClient', () => {
  function stubClient(): AuthClient {
    return {
      subscribe: vi.fn<AuthClient['subscribe']>((listener) => {
        listener(null);
        return vi.fn();
      }),
      signIn: vi.fn(() => Promise.resolve()),
      signUp: vi.fn(() => Promise.resolve()),
      signOut: vi.fn(() => Promise.resolve()),
      getIdToken: vi.fn(() => Promise.resolve('t')),
      refresh: vi.fn(() => Promise.resolve(null)),
    };
  }

  it('does not load the SDK until the client is used, and loads it once', async () => {
    const inner = stubClient();
    const load = vi.fn(() => Promise.resolve(inner));
    const client = createLazyAuthClient(load);
    expect(load).not.toHaveBeenCalled();

    await client.signIn('a@example.com', 'pw');
    await client.signOut();
    await client.signUp('a@example.com', 'pw');
    expect(await client.getIdToken()).toBe('t');
    expect(await client.refresh()).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    expect(inner.signIn).toHaveBeenCalledWith('a@example.com', 'pw');
  });

  it('starts loading on subscribe and forwards session updates', async () => {
    const inner = stubClient();
    const load = vi.fn(() => Promise.resolve(inner));
    const listener = vi.fn();
    createLazyAuthClient(load).subscribe(listener);
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(null);
    });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not subscribe if unsubscribed before the SDK arrives', async () => {
    const inner = stubClient();
    let resolve: (client: AuthClient) => void = () => undefined;
    const load = () =>
      new Promise<AuthClient>((r) => {
        resolve = r;
      });
    const unsubscribe = createLazyAuthClient(load).subscribe(vi.fn());
    unsubscribe();
    resolve(inner);
    await Promise.resolve();
    expect(inner.subscribe).not.toHaveBeenCalled();
  });

  it('unsubscribes from the loaded client', async () => {
    const stop = vi.fn();
    const inner = stubClient();
    inner.subscribe = vi.fn(() => stop);
    const unsubscribe = createLazyAuthClient(() => Promise.resolve(inner)).subscribe(vi.fn());
    await vi.waitFor(() => {
      expect(inner.subscribe).toHaveBeenCalled();
    });
    unsubscribe();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('behaves as signed out when the SDK chunk fails to load', async () => {
    const listener = vi.fn();
    createLazyAuthClient(() => Promise.reject(new Error('chunk failed'))).subscribe(listener);
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(null);
    });
  });
});

describe('route access rules', () => {
  it('allows public pages to everyone', () => {
    expect(decideAccess('public', null)).toBe('allowed');
    expect(decideAccess('public', 'candidate')).toBe('allowed');
  });

  it('asks signed-out visitors to sign in for protected pages', () => {
    expect(decideAccess('signed-in', null)).toBe('sign-in');
    expect(decideAccess(['moderator'], null)).toBe('sign-in');
  });

  it('allows any signed-in role to signed-in pages', () => {
    for (const role of ['candidate', 'hr', 'company', 'moderator'] as const) {
      expect(decideAccess('signed-in', role)).toBe('allowed');
    }
  });

  it('allows only the listed roles to role pages', () => {
    expect(decideAccess(ROUTES.company.access, 'hr')).toBe('allowed');
    expect(decideAccess(ROUTES.company.access, 'company')).toBe('allowed');
    expect(decideAccess(ROUTES.company.access, 'candidate')).toBe('denied');
    expect(decideAccess(ROUTES.moderation.access, 'moderator')).toBe('allowed');
    expect(decideAccess(ROUTES.moderation.access, 'hr')).toBe('denied');
  });

  it('never lists the sign-in page in the main navigation', () => {
    expect(navigationFor(null).map((r) => r.path)).not.toContain('/sign-in');
    expect(navigationFor('moderator').map((r) => r.path)).not.toContain('/sign-in');
  });

  it('gives every route a unique title and path', () => {
    const routes = Object.values(ROUTES);
    expect(new Set(routes.map((r) => r.title)).size).toBe(routes.length);
    expect(new Set(routes.map((r) => r.path)).size).toBe(routes.length);
  });
});
