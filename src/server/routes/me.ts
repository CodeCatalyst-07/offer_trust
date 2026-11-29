import { Hono } from 'hono';
import { authenticate, currentUser } from '../auth/middleware.js';
import type { TokenVerifier } from '../auth/token-verifier.js';
import type { AppEnv } from '../types.js';

/** GET /api/me: the caller's uid and role, as the server sees them. */
export const meRoutes = (verifyToken: TokenVerifier) =>
  new Hono<AppEnv>().get('/', authenticate(verifyToken), (c) => {
    const { uid, role } = currentUser(c);
    return c.json({ uid, role });
  });
