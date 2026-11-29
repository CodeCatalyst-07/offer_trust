import { Hono } from 'hono';
import type { AppEnv, Clock } from '../types.js';

/** GET /api/healthz: public liveness check. Reveals nothing about configuration. */
export const healthRoutes = (clock: Clock) =>
  new Hono<AppEnv>().get('/', (c) => c.json({ status: 'ok', time: clock().toISOString() }));
