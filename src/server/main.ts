import { createFirebaseTokenVerifier, initFirebaseAuth } from './auth/firebase-verifier.js';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

/**
 * Production wiring: validated config, the Firebase Admin adapter and the system clock.
 * Shared by the Vercel entry (api/index.ts) and the local dev server (scripts/dev/server.ts).
 * Throws at startup when configuration is invalid, so a bad deploy fails fast and loudly.
 */
export function createProductionApp(env: Readonly<Record<string, string | undefined>>) {
  const config = loadConfig(env);
  if (!config.firebase) {
    throw new Error('Firebase credentials are required to start the server outside tests.');
  }
  const verifyToken = createFirebaseTokenVerifier(initFirebaseAuth(config.firebase));
  return createApp({ verifyToken, clock: () => new Date(), config });
}
