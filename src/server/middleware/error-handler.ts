import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { HttpError, errorResponse } from '../errors.js';
import type { Logger } from '../logger.js';
import type { AppEnv } from '../types.js';

const GENERIC_MESSAGE =
  'Something went wrong on our side. Quote the request id if you contact support.';

/**
 * The single place where failures become responses.
 * - Expected failures (HttpError) keep their curated message.
 * - Framework exceptions map to a generic client error.
 * - Everything else is a 500 with a generic message. Stack traces, error messages and provider
 *   text are never returned. Only the error class name and request id are logged.
 */
export const createErrorHandler =
  (logger: Logger): ErrorHandler<AppEnv> =>
  (error, c) => {
    if (error instanceof HttpError) {
      return errorResponse(c, error.status, error.code, error.message, error.headers);
    }
    if (error instanceof HTTPException && error.status >= 400 && error.status < 500) {
      return errorResponse(c, error.status, 'bad_request', 'The request could not be processed.');
    }
    logger.error('unhandled_error', {
      requestId: c.get('requestId'),
      errorName: error.name,
    });
    return errorResponse(c, 500, 'internal_error', GENERIC_MESSAGE);
  };

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  errorResponse(c, 404, 'not_found', 'No such resource.');
