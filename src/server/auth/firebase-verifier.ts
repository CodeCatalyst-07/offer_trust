import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { err, ok } from '../../shared/index.js';
import { decodeServiceAccount, type ServiceAccount } from '../../shared/service-account.js';
import type { FirebaseConfig } from '../config.js';
import type { TokenVerifier } from './token-verifier.js';

/** The slice of the Admin SDK's Auth that the verifier uses. Tests pass a stub. */
export interface IdTokenVerifier {
  verifyIdToken(idToken: string): Promise<{ uid: string } & Record<string, unknown>>;
}

/** Admin SDK error codes that mean "this token is not acceptable", as opposed to an outage. */
const REJECTED_CODES = new Set([
  'auth/argument-error',
  'auth/invalid-id-token',
  'auth/id-token-revoked',
  'auth/user-disabled',
  'auth/user-not-found',
]);
const EXPIRED_CODE = 'auth/id-token-expired';

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Adapts the Admin SDK to the TokenVerifier port.
 * - Expired token: `expired`. Rejected token (bad signature, wrong audience, malformed): `invalid`.
 * - Anything else (network failure, quota, SDK fault) is rethrown, so the central error handler
 *   returns 500 and the user is not told their sign-in is wrong during an outage.
 * - Provider error text is dropped here. It never reaches a response or a log.
 *
 * Revocation is not checked (`checkRevoked` is off) to avoid a network call per request.
 * See docs/SECURITY.md, known limitations.
 */
export function createFirebaseTokenVerifier(auth: IdTokenVerifier): TokenVerifier {
  return async (token) => {
    try {
      const decoded = await auth.verifyIdToken(token);
      return ok({ uid: decoded.uid, claims: decoded });
    } catch (error) {
      const code = errorCode(error);
      if (code === EXPIRED_CODE) return err('expired');
      if (code !== undefined && REJECTED_CODES.has(code)) return err('invalid');
      throw error;
    }
  };
}

/**
 * Decodes the service account and checks it belongs to the configured project, so a key from
 * the wrong project fails at startup instead of rejecting every user at runtime.
 */
export function resolveServiceAccount(firebase: FirebaseConfig): ServiceAccount {
  const decoded = decodeServiceAccount(firebase.serviceAccountB64);
  if (!decoded.ok) throw new Error(decoded.error);
  if (decoded.value.projectId !== firebase.projectId) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_B64 belongs to a different project than FIREBASE_PROJECT_ID.',
    );
  }
  return decoded.value;
}

const APP_NAME = 'offertrust-server';

/** Initialises (once per process) the Admin SDK and returns its Auth instance. */
export function initFirebaseAuth(firebase: FirebaseConfig): Auth {
  const account = resolveServiceAccount(firebase);
  const app =
    getApps().find((existing) => existing.name === APP_NAME) ??
    initializeApp(
      {
        credential: cert({
          projectId: account.projectId,
          clientEmail: account.clientEmail,
          privateKey: account.privateKey,
        }),
        projectId: account.projectId,
      },
      APP_NAME,
    );
  return getAuth(app);
}
