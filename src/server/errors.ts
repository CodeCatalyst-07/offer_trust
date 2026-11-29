import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from './types.js';

/**
 * An expected, client-facing failure. `message` is written for people and must be safe to
 * show: it never contains stack traces, provider text or personal data.
 */
export class HttpError extends Error {
  override readonly name = 'HttpError';

  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
  }
}

export interface ErrorEnvelope {
  error: { code: string; message: string; requestId: string };
}

/** The single error response shape used by every failure path. */
export function errorResponse(
  c: Context<AppEnv>,
  status: ContentfulStatusCode,
  code: string,
  message: string,
  headers: Readonly<Record<string, string>> = {},
): Response {
  const body: ErrorEnvelope = {
    error: { code, message, requestId: c.get('requestId') },
  };
  return c.json(body, status, { ...headers });
}
