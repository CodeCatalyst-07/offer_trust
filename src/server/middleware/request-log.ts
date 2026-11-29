import { createMiddleware } from 'hono/factory';
import { routePath } from 'hono/route';
import type { Logger } from '../logger.js';
import type { AppEnv, Clock } from '../types.js';

/**
 * Logs one structured line per request with ids and counts only. It logs the route pattern
 * (for example `/api/me`), not the raw URL, so path or query values never reach the logs.
 */
export const requestLog = (logger: Logger, clock: Clock) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const started = clock().getTime();
    await next();
    logger.info('request', {
      requestId: c.get('requestId'),
      method: c.req.method,
      route: routePath(c),
      status: c.res.status,
      durationMs: clock().getTime() - started,
      uid: c.get('user')?.uid,
    });
  });
