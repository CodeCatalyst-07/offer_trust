import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { createMiddleware } from 'hono/factory';
import { secureHeaders } from 'hono/secure-headers';
import { errorResponse } from '../errors.js';
import type { AppEnv } from '../types.js';

/** JSON API bodies in this product are small. Uploads are out of scope for this phase. */
export const MAX_BODY_BYTES = 64 * 1024;

/** Standard hardening headers plus a CSP that allows nothing, since the API serves only JSON. */
export const securityHeaders = () =>
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
    },
    referrerPolicy: 'no-referrer',
    xFrameOptions: 'DENY',
    permissionsPolicy: { camera: [], microphone: [], geolocation: [] },
  });

/** API responses carry per-user data and must never be cached by browsers or proxies. */
export const noStore = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

export const limitBody = () =>
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) =>
      errorResponse(
        c as Context<AppEnv>,
        413,
        'payload_too_large',
        `Request body must be ${String(MAX_BODY_BYTES / 1024)} KB or smaller.`,
      ),
  });

/**
 * CORS is off by default because web and API share one origin. When origins are configured,
 * only those exact origins are allowed, without credentials (tokens travel in a header).
 */
export const corsFor = (origins: readonly string[]) =>
  cors({
    origin: [...origins],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type'],
    exposeHeaders: ['X-Request-Id'],
    maxAge: 600,
    credentials: false,
  });
