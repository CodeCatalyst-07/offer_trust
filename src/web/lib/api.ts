import type { z } from 'zod';
import { errorEnvelopeSchema } from '../../shared/index.js';

/** A failed API call, with the stable error code and request id for support. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  /** Returns the current Firebase ID token, or null when signed out. */
  getToken: () => Promise<string | null>;
  /** Injectable for tests. Defaults to the global fetch. */
  fetchFn?: typeof fetch;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

export interface ApiClient {
  request<S extends z.ZodType>(
    path: string,
    schema: S,
    options?: RequestOptions,
  ): Promise<z.output<S>>;
}

/**
 * Calls the same-origin API. Attaches `Authorization: Bearer <ID token>` (no cookies), turns the
 * server's error envelope into an ApiError, and validates successful responses with a zod
 * schema so a contract change fails loudly instead of leaking `undefined` into the UI.
 */
export function createApiClient({ getToken, fetchFn }: ApiClientOptions): ApiClient {
  return {
    async request(path, schema, options = {}) {
      const headers: Record<string, string> = { Accept: 'application/json' };
      const token = await getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      if (options.body !== undefined) headers['Content-Type'] = 'application/json';

      let response: Response;
      try {
        response = await (fetchFn ?? fetch)(path, {
          method: options.method ?? 'GET',
          headers,
          credentials: 'omit',
          ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
        });
      } catch {
        throw new ApiError(
          0,
          'network_error',
          'Could not reach the server. Check your connection and try again.',
        );
      }

      const payload: unknown = await response.json().catch(() => undefined);

      if (!response.ok) {
        const envelope = errorEnvelopeSchema.safeParse(payload);
        if (envelope.success) {
          const { code, message, requestId } = envelope.data.error;
          throw new ApiError(response.status, code, message, requestId);
        }
        throw new ApiError(
          response.status,
          'unexpected_error',
          'The server returned an unexpected response.',
        );
      }

      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        throw new ApiError(
          response.status,
          'invalid_response',
          'The server returned an unexpected response.',
        );
      }
      return parsed.data;
    },
  };
}
