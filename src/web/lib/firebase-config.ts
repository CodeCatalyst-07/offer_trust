import { err, ok, type Result } from '../../shared/index.js';

/**
 * Firebase web configuration. These values are public by design: they identify the project and
 * are safe to ship to browsers. Access is enforced by Firebase Auth and by our server.
 *
 * This module has no Firebase imports on purpose, so the shell can read the settings and show a
 * friendly error immediately while the Firebase SDK loads in a separate chunk.
 */
export interface FirebaseWebConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly appId: string;
  readonly messagingSenderId?: string;
}

const REQUIRED = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

type EnvLike = Readonly<Record<string, unknown>>;

function textOf(env: EnvLike, name: string): string | undefined {
  const value = env[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** Reads VITE_FIREBASE_* values. Returns a message that says exactly what to fix when any is missing. */
export function readFirebaseConfig(env: EnvLike): Result<FirebaseWebConfig, string> {
  const missing = REQUIRED.filter((name) => textOf(env, name) === undefined);
  if (missing.length > 0) {
    return err(
      `Sign-in is not set up yet. Missing: ${missing.join(', ')}. ` +
        'Copy .env.example to .env.local, fill in the Firebase web app values, and restart the dev server.',
    );
  }

  const sender = textOf(env, 'VITE_FIREBASE_MESSAGING_SENDER_ID');
  return ok({
    apiKey: textOf(env, 'VITE_FIREBASE_API_KEY') ?? '',
    authDomain: textOf(env, 'VITE_FIREBASE_AUTH_DOMAIN') ?? '',
    projectId: textOf(env, 'VITE_FIREBASE_PROJECT_ID') ?? '',
    appId: textOf(env, 'VITE_FIREBASE_APP_ID') ?? '',
    ...(sender !== undefined && { messagingSenderId: sender }),
  });
}
