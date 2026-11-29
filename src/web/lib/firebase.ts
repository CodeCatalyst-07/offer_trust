import { getApps, initializeApp } from 'firebase/app';
import { getAuth, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth';
import type { FirebaseWebConfig } from './firebase-config';

const APP_NAME = 'offertrust-web';

/**
 * Creates the Firebase Auth instance. Loaded lazily (dynamic import) so it ships in its own chunk.
 *
 * `initializeAuth` with IndexedDB persistence and no popup/redirect resolver is deliberate. The
 * default `getAuth()` registers a resolver that can load scripts and iframes from Google
 * domains, which the strict CSP (script-src 'self') would block. Email/password sign-in needs
 * only identitytoolkit.googleapis.com and securetoken.googleapis.com.
 */
export function createFirebaseAuth(config: FirebaseWebConfig): Auth {
  const app =
    getApps().find((existing) => existing.name === APP_NAME) ?? initializeApp(config, APP_NAME);
  try {
    return initializeAuth(app, { persistence: indexedDBLocalPersistence });
  } catch (error) {
    // Hot reload runs this twice for the same app. Reuse the Auth instance created the first time.
    if ((error as { code?: unknown }).code === 'auth/already-initialized') return getAuth(app);
    throw error;
  }
}
