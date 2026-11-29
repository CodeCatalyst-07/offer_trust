import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  meResponseSchema,
  roleFromClaims,
  type MeResponse,
  type Role,
} from '../../shared/index.js';
import { createApiClient, type ApiClient } from '../lib/api';
import type { AuthClient, SessionSnapshot } from '../lib/auth-client';

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in';

export interface AuthContextValue {
  status: AuthStatus;
  session: SessionSnapshot | null;
  /** The role in the current token. Null when signed out. Only shapes the UI: the server decides access. */
  role: Role | null;
  /** Set when Firebase is not configured, with a message that says how to fix it. */
  configError: string | undefined;
  api: ApiClient;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Forces a token refresh, then asks the server what role it sees. */
  refresh: () => Promise<MeResponse>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  /** Null when Firebase is not configured. */
  client: AuthClient | null;
  configError?: string | undefined;
  children: ReactNode;
}

const NOT_CONFIGURED = 'Sign-in is not set up yet.';

export function AuthProvider({ client, configError, children }: AuthProviderProps) {
  const [session, setSession] = useState<SessionSnapshot | null>(null);
  const [status, setStatus] = useState<AuthStatus>(client ? 'loading' : 'signed-out');

  useEffect(() => {
    if (!client) return undefined;
    return client.subscribe((next) => {
      setSession(next);
      setStatus(next ? 'signed-in' : 'signed-out');
    });
  }, [client]);

  const api = useMemo(
    () =>
      createApiClient({ getToken: () => (client ? client.getIdToken() : Promise.resolve(null)) }),
    [client],
  );

  const requireClient = useCallback((): AuthClient => {
    if (!client) throw new Error(NOT_CONFIGURED);
    return client;
  }, [client]);

  const refresh = useCallback(async (): Promise<MeResponse> => {
    const fresh = await requireClient().refresh();
    setSession(fresh);
    setStatus(fresh ? 'signed-in' : 'signed-out');
    return api.request('/api/me', meResponseSchema);
  }, [api, requireClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      role: session ? roleFromClaims(session.claims) : null,
      configError,
      api,
      signIn: async (email, password) => requireClient().signIn(email, password),
      signUp: async (email, password) => requireClient().signUp(email, password),
      signOut: async () => requireClient().signOut(),
      refresh,
    }),
    [status, session, configError, api, requireClient, refresh],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
