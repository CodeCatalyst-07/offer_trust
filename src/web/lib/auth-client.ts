/** What the UI needs to know about the signed-in person. */
export interface SessionSnapshot {
  readonly uid: string;
  readonly email: string | null;
  /** Decoded ID-token claims. Only `roleFromClaims` should interpret them. */
  readonly claims: Readonly<Record<string, unknown>>;
}

/**
 * The small surface of Firebase Auth that the app uses. Components depend on this interface,
 * so tests pass a fake and never touch Firebase.
 */
export interface AuthClient {
  /** Calls `listener` with the current session (or null) now and on every token change. */
  subscribe: (listener: (session: SessionSnapshot | null) => void) => () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** The current ID token, or null when signed out. */
  getIdToken: () => Promise<string | null>;
  /** Forces a token refresh, so a role granted by an admin shows up without signing out. */
  refresh: () => Promise<SessionSnapshot | null>;
}

/**
 * Wraps an AuthClient that is loaded on demand. The Firebase SDK is large, so the app shell paints
 * first and the SDK arrives in its own chunk. `subscribe` starts the load immediately so the
 * stored session is restored as early as possible.
 */
export function createLazyAuthClient(load: () => Promise<AuthClient>): AuthClient {
  let pending: Promise<AuthClient> | undefined;
  const client = (): Promise<AuthClient> => (pending ??= load());

  return {
    subscribe(listener) {
      let unsubscribe: (() => void) | undefined;
      let cancelled = false;
      client().then(
        (loaded) => {
          if (!cancelled) unsubscribe = loaded.subscribe(listener);
        },
        () => {
          // The SDK chunk failed to load. Behave as signed out instead of showing a blank page.
          if (!cancelled) listener(null);
        },
      );
      return () => {
        cancelled = true;
        unsubscribe?.();
      };
    },
    signIn: async (email, password) => (await client()).signIn(email, password),
    signUp: async (email, password) => (await client()).signUp(email, password),
    signOut: async () => (await client()).signOut(),
    getIdToken: async () => (await client()).getIdToken(),
    refresh: async () => (await client()).refresh(),
  };
}
