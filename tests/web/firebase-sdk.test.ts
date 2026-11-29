import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Firebase SDK is mocked: these tests check how we call it, not what it does.
const sdk = vi.hoisted(() => ({
  apps: [] as { name: string }[],
  initializeApp: vi.fn((_config: unknown, name: string) => {
    const app = { name };
    sdk.apps.push(app);
    return app;
  }),
  initializeAuth: vi.fn(),
  getAuth: vi.fn(),
  onIdTokenChanged: vi.fn(),
  getIdTokenResult: vi.fn(),
  signInWithEmailAndPassword: vi.fn(() => Promise.resolve()),
  createUserWithEmailAndPassword: vi.fn(() => Promise.resolve()),
  signOut: vi.fn(() => Promise.resolve()),
  indexedDBLocalPersistence: { type: 'INDEXED_DB' },
}));

vi.mock('firebase/app', () => ({
  getApps: () => sdk.apps,
  initializeApp: sdk.initializeApp,
}));
vi.mock('firebase/auth', () => ({
  initializeAuth: sdk.initializeAuth,
  getAuth: sdk.getAuth,
  indexedDBLocalPersistence: sdk.indexedDBLocalPersistence,
  onIdTokenChanged: sdk.onIdTokenChanged,
  getIdTokenResult: sdk.getIdTokenResult,
  signInWithEmailAndPassword: sdk.signInWithEmailAndPassword,
  createUserWithEmailAndPassword: sdk.createUserWithEmailAndPassword,
  signOut: sdk.signOut,
}));

import { createFirebaseAuthClient } from '../../src/web/lib/firebase-auth-client';
import { createFirebaseAuth } from '../../src/web/lib/firebase';

const config = { apiKey: 'k', authDomain: 'd.example', projectId: 'p', appId: 'a' };

beforeEach(() => {
  vi.clearAllMocks();
  sdk.apps.length = 0;
});

describe('createFirebaseAuth', () => {
  it('initialises Auth with IndexedDB persistence and no popup/redirect resolver', () => {
    sdk.initializeAuth.mockReturnValue({ kind: 'auth' });
    expect(createFirebaseAuth(config)).toEqual({ kind: 'auth' });

    expect(sdk.initializeApp).toHaveBeenCalledWith(config, 'offertrust-web');
    const [, options] = sdk.initializeAuth.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(options).toEqual({ persistence: sdk.indexedDBLocalPersistence });
    expect(options).not.toHaveProperty('popupRedirectResolver');
  });

  it('reuses an existing app', () => {
    sdk.apps.push({ name: 'offertrust-web' });
    sdk.initializeAuth.mockReturnValue({});
    createFirebaseAuth(config);
    expect(sdk.initializeApp).not.toHaveBeenCalled();
  });

  it('reuses the Auth instance after a hot reload', () => {
    sdk.initializeAuth.mockImplementation(() => {
      throw Object.assign(new Error('already'), { code: 'auth/already-initialized' });
    });
    sdk.getAuth.mockReturnValue({ kind: 'existing' });
    expect(createFirebaseAuth(config)).toEqual({ kind: 'existing' });
  });

  it('rethrows any other initialisation error', () => {
    sdk.initializeAuth.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => createFirebaseAuth(config)).toThrow('boom');
  });
});

describe('createFirebaseAuthClient', () => {
  const user = {
    uid: 'u1',
    email: 'ada@example.com',
    getIdToken: vi.fn(() => Promise.resolve('id-token')),
  };
  const auth = { currentUser: user as typeof user | null } as never;

  beforeEach(() => {
    (auth as { currentUser: typeof user | null }).currentUser = user;
  });

  it('maps token changes to session snapshots with claims', async () => {
    sdk.getIdTokenResult.mockResolvedValue({ claims: { role: 'hr' } });
    let callback: (u: unknown) => void = () => undefined;
    sdk.onIdTokenChanged.mockImplementation((_auth: unknown, cb: (u: unknown) => void) => {
      callback = cb;
      return () => undefined;
    });

    const listener = vi.fn();
    createFirebaseAuthClient(auth).subscribe(listener);
    callback(user);
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith({
        uid: 'u1',
        email: 'ada@example.com',
        claims: { role: 'hr' },
      });
    });
    expect(sdk.getIdTokenResult).toHaveBeenCalledWith(user, false);

    callback(null);
    expect(listener).toHaveBeenLastCalledWith(null);
  });

  it('reports signed out if the token result cannot be read', async () => {
    sdk.getIdTokenResult.mockRejectedValue(new Error('network'));
    let callback: (u: unknown) => void = () => undefined;
    sdk.onIdTokenChanged.mockImplementation((_auth: unknown, cb: (u: unknown) => void) => {
      callback = cb;
      return () => undefined;
    });
    const listener = vi.fn();
    createFirebaseAuthClient(auth).subscribe(listener);
    callback(user);
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(null);
    });
  });

  it('delegates sign in, sign up and sign out to the SDK', async () => {
    const client = createFirebaseAuthClient(auth);
    await client.signIn('a@example.com', 'pw');
    await client.signUp('b@example.com', 'pw2');
    await client.signOut();
    expect(sdk.signInWithEmailAndPassword).toHaveBeenCalledWith(auth, 'a@example.com', 'pw');
    expect(sdk.createUserWithEmailAndPassword).toHaveBeenCalledWith(auth, 'b@example.com', 'pw2');
    expect(sdk.signOut).toHaveBeenCalledWith(auth);
  });

  it('returns the current ID token, or null when signed out', async () => {
    const client = createFirebaseAuthClient(auth);
    expect(await client.getIdToken()).toBe('id-token');
    (auth as { currentUser: null }).currentUser = null;
    expect(await client.getIdToken()).toBeNull();
  });

  it('forces a token refresh on refresh(), and returns null when signed out', async () => {
    sdk.getIdTokenResult.mockResolvedValue({ claims: { role: 'moderator' } });
    const client = createFirebaseAuthClient(auth);
    expect(await client.refresh()).toEqual({
      uid: 'u1',
      email: 'ada@example.com',
      claims: { role: 'moderator' },
    });
    expect(sdk.getIdTokenResult).toHaveBeenCalledWith(user, true);

    (auth as { currentUser: null }).currentUser = null;
    expect(await client.refresh()).toBeNull();
  });
});
