import type { Context } from 'hono';
import type { z } from 'zod';
import { HttpError } from '../errors.js';
import type { AppEnv } from '../types.js';

/**
 * Parses and validates a JSON request body.
 * - Requires `Content-Type: application/json`.
 * - Rejects unknown fields (the schema is applied in strict mode).
 * - Error messages name schema fields only. They never echo submitted values or unknown keys.
 */
export async function parseJsonBody<S extends z.ZodObject>(
  c: Context<AppEnv>,
  schema: S,
): Promise<z.output<S>> {
  const contentType = c.req.header('content-type') ?? '';
  if (!/^application\/json(\s*;|$)/i.test(contentType)) {
    throw new HttpError(415, 'unsupported_media_type', 'Send the body as application/json.');
  }

  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, 'invalid_json', 'The request body is not valid JSON.');
  }

  const result = schema.strict().safeParse(raw);
  if (result.success) return result.data as z.output<S>;

  const fields = new Set<string>();
  let hasUnknownFields = false;
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') hasUnknownFields = true;
    else fields.add(issue.path.map(String).join('.') || 'body');
  }
  const parts: string[] = [];
  if (fields.size > 0) parts.push(`invalid or missing: ${[...fields].join(', ')}`);
  if (hasUnknownFields) parts.push('unrecognised fields are not allowed');
  throw new HttpError(
    400,
    'validation_failed',
    `The request body is invalid (${parts.join('; ')}).`,
  );
}
