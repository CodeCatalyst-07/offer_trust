import type { Result } from '../../shared/index.js';

/** What the server needs to know about a verified caller. */
export interface VerifiedUser {
  readonly uid: string;
  /** Decoded ID-token claims. Only `roleFromClaims` should interpret them. */
  readonly claims: Readonly<Record<string, unknown>>;
}

/**
 * Why verification failed. Provider error text is deliberately not carried: it must never
 * reach a response or a log.
 */
export type TokenFailure = 'invalid' | 'expired';

/**
 * Port for verifying a Firebase ID token. The app depends on this function type only.
 * Production wires the firebase-admin adapter. Tests pass a fake.
 */
export type TokenVerifier = (token: string) => Promise<Result<VerifiedUser, TokenFailure>>;
