import { z } from 'zod';
import type {
  TokenFailure,
  TokenVerifier,
  VerifiedUser,
} from '../../src/server/auth/token-verifier.js';
import { createApp } from '../../src/server/app.js';
import { loadConfig, type Config } from '../../src/server/config.js';
import type { Logger, LogFields } from '../../src/server/logger.js';
import { err, ok } from '../../src/shared/index.js';

export const FIXED_NOW = new Date('2030-01-02T03:04:05.000Z');

/** A syntactically valid JWT shape. The fake verifier decides whether it is accepted. */
export const VALID_TOKEN = 'aaaa.bbbb.cccc';
export const EXPIRED_TOKEN = 'expired.token.value';
export const BAD_TOKEN = 'bad.token.value';

export interface LogEntry {
  level: 'info' | 'error';
  event: string;
  fields: LogFields;
}

export function createMemoryLogger(): Logger & { entries: LogEntry[] } {
  const entries: LogEntry[] = [];
  return {
    entries,
    info: (event, fields = {}) => entries.push({ level: 'info', event, fields }),
    error: (event, fields = {}) => entries.push({ level: 'error', event, fields }),
  };
}

export function fakeVerifier(user: VerifiedUser = { uid: 'user-1', claims: {} }): TokenVerifier {
  return (token) => {
    if (token === VALID_TOKEN) return Promise.resolve(ok(user));
    const failure: TokenFailure = token === EXPIRED_TOKEN ? 'expired' : 'invalid';
    return Promise.resolve(err(failure));
  };
}

export function testConfig(env: Record<string, string> = {}): Config {
  return loadConfig({ NODE_ENV: 'test', ...env });
}

export function buildApp(options: { user?: VerifiedUser; config?: Config; logger?: Logger } = {}) {
  const logger = options.logger ?? createMemoryLogger();
  const app = createApp({
    verifyToken: fakeVerifier(options.user),
    clock: () => FIXED_NOW,
    config: options.config ?? testConfig(),
    logger,
  });
  return { app, logger };
}

export const bearer = (token: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
});

export const echoSchema = z.object({ name: z.string().min(1), count: z.number().int().optional() });

export interface ErrorBody {
  error: { code: string; message: string; requestId: string };
}
