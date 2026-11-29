import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../types.js';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Assigns every request a fresh id and echoes it in the response header. A client-supplied id
 * is deliberately ignored: accepting it would let callers forge or inject values into logs.
 */
export const requestId = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    const id = crypto.randomUUID();
    c.set('requestId', id);
    c.header(REQUEST_ID_HEADER, id);
    await next();
  });
