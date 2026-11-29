import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi, type Mock } from 'vitest';
import type { Role } from '../../src/shared/index';
import { App } from '../../src/web/App';
import { AuthProvider } from '../../src/web/auth/AuthContext';
import type { AuthClient, SessionSnapshot } from '../../src/web/lib/auth-client';

export function sessionFor(role?: Role, email = 'ada@example.com'): SessionSnapshot {
  return { uid: 'uid-1', email, claims: role ? { role } : {} };
}

export interface FakeAuthClient extends AuthClient {
  signIn: Mock<AuthClient['signIn']>;
  signUp: Mock<AuthClient['signUp']>;
  signOut: Mock<AuthClient['signOut']>;
  getIdToken: Mock<AuthClient['getIdToken']>;
  refresh: Mock<AuthClient['refresh']>;
  /** Push a new session to subscribers, as Firebase does on sign-in, sign-out or token change. */
  emit: (session: SessionSnapshot | null) => void;
}

/** A controllable stand-in for Firebase Auth. It never touches the network. */
export function createFakeAuthClient(initial: SessionSnapshot | null = null): FakeAuthClient {
  let current = initial;
  const listeners = new Set<(session: SessionSnapshot | null) => void>();

  return {
    subscribe(listener) {
      listeners.add(listener);
      queueMicrotask(() => {
        listener(current);
      });
      return () => {
        listeners.delete(listener);
      };
    },
    signIn: vi.fn<AuthClient['signIn']>(() => Promise.resolve()),
    signUp: vi.fn<AuthClient['signUp']>(() => Promise.resolve()),
    signOut: vi.fn<AuthClient['signOut']>(() => Promise.resolve()),
    getIdToken: vi.fn<AuthClient['getIdToken']>(() => Promise.resolve('aaaa.bbbb.cccc')),
    refresh: vi.fn<AuthClient['refresh']>(() => Promise.resolve(current)),
    emit(session) {
      current = session;
      for (const listener of listeners) listener(session);
    },
  };
}

export function renderApp(
  path = '/',
  client: AuthClient | null = createFakeAuthClient(),
  configError?: string,
) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={client} configError={configError}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}
