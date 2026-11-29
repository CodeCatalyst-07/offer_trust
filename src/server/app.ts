import { Hono } from 'hono';
import type { TokenVerifier } from './auth/token-verifier.js';
import type { Config } from './config.js';
import { createJsonLogger, type Logger } from './logger.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestId } from './middleware/request-id.js';
import { requestLog } from './middleware/request-log.js';
import { corsFor, limitBody, noStore, securityHeaders } from './middleware/security.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';
import type { AppEnv, Clock } from './types.js';

/** Everything the app needs from the outside world. Tests pass fakes. */
export interface AppDeps {
  readonly verifyToken: TokenVerifier;
  readonly clock: Clock;
  readonly config: Config;
  /** Optional. Defaults to JSON lines on stdout/stderr. */
  readonly logger?: Logger;
}

/**
 * Builds the Hono app. It performs no I/O at construction time, so tests call
 * `app.request('/api/healthz')` directly without starting a server.
 */
export function createApp(deps: AppDeps) {
  const { verifyToken, clock, config } = deps;
  const logger = deps.logger ?? createJsonLogger(clock);

  const app = new Hono<AppEnv>();

  // Order matters: the request id exists before anything can fail, and the log line is
  // written last so it records the final status.
  app.use('*', requestId());
  app.use('*', requestLog(logger, clock));
  app.use('*', securityHeaders());
  app.use('/api/*', noStore());
  if (config.corsOrigins.length > 0) app.use('/api/*', corsFor(config.corsOrigins));
  app.use('/api/*', limitBody());

  app.route('/api/healthz', healthRoutes(clock));
  app.route('/api/me', meRoutes(verifyToken));

  app.onError(createErrorHandler(logger));
  app.notFound(notFoundHandler);

  return app;
}

export type App = ReturnType<typeof createApp>;
