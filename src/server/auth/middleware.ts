import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { roleFromClaims, type Role } from '../../shared/index.js';
import { HttpError } from '../errors.js';
import type { AppEnv, AuthUser } from '../types.js';
import type { TokenVerifier } from './token-verifier.js';

const CHALLENGE = { 'WWW-Authenticate': 'Bearer' } as const;

/** Firebase ID tokens are well under 4 KB. Anything longer is rejected before verification. */
const MAX_TOKEN_LENGTH = 4096;

/** A JWT: three base64url segments separated by dots. */
const BEARER_PATTERN = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/**
 * Requires `Authorization: Bearer <Firebase ID token>`. Cookies are never read, so there is
 * no ambient credential for cross-site requests to ride on.
 *
 * Failure codes: unauthenticated (no header), invalid_authorization_header (wrong shape),
 * token_expired, invalid_token. All map to 401 with a generic message.
 */
export const authenticate = (verifyToken: TokenVerifier) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const header = c.req.header('authorization');
    if (header === undefined || header.trim() === '') {
      throw new HttpError(401, 'unauthenticated', 'Sign in to continue.', CHALLENGE);
    }

    const match = BEARER_PATTERN.exec(header);
    if (!match?.[1] || match[1].length > MAX_TOKEN_LENGTH) {
      throw new HttpError(
        401,
        'invalid_authorization_header',
        'Send the header as "Authorization: Bearer <ID token>".',
        CHALLENGE,
      );
    }

    const result = await verifyToken(match[1]);
    if (!result.ok) {
      if (result.error === 'expired') {
        throw new HttpError(
          401,
          'token_expired',
          'Your session has expired. Sign in again.',
          CHALLENGE,
        );
      }
      throw new HttpError(401, 'invalid_token', 'Your sign-in could not be verified.', CHALLENGE);
    }

    c.set('user', { uid: result.value.uid, role: roleFromClaims(result.value.claims) });
    await next();
  });

/**
 * The authenticated caller. Throws 401 if `authenticate` did not run first, so a route that
 * forgets it fails closed instead of treating the caller as anonymous-but-allowed.
 */
export function currentUser(c: Context<AppEnv>): AuthUser {
  const user = c.get('user');
  if (!user) throw new HttpError(401, 'unauthenticated', 'Sign in to continue.', CHALLENGE);
  return user;
}

/**
 * Allows only the listed roles. Must run after `authenticate`. The server is the authority
 * on access: client-side role checks only shape the interface.
 */
export const requireRole = (...allowed: readonly [Role, ...Role[]]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!allowed.includes(currentUser(c).role)) {
      throw new HttpError(403, 'forbidden', 'You do not have permission to do this.');
    }
    await next();
  });
