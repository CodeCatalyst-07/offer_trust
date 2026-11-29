import type { z } from 'zod';

/**
 * Extracts the first balanced JSON object from a string, ignoring leading/trailing markdown
 * or commentary, while correctly handling quotes and escape sequences inside JSON strings.
 */
export function extractFirstJsonObject(raw: string): string | null {
  // Strip code fences if present at the boundaries
  let text = raw.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fenceMatch?.[1] !== undefined) {
    text = fenceMatch[1].trim();
  }

  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === undefined) break;

    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return null;
}

export type ParseJsonResult<T> =
  | { readonly ok: true; readonly value: T; readonly rawJson: string }
  | { readonly ok: false; readonly error: string; readonly rawJson?: string };

export function parseAndValidateJson<T>(
  raw: string,
  schema: z.ZodType<T>,
): ParseJsonResult<T> {
  const jsonSubstring = extractFirstJsonObject(raw);
  if (!jsonSubstring) {
    return { ok: false, error: 'No JSON object found in response' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonSubstring);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, rawJson: jsonSubstring, error: `Invalid JSON syntax: ${msg}` };
  }

  const validation = schema.safeParse(parsed);
  if (!validation.success) {
    return {
      ok: false,
      rawJson: jsonSubstring,
      error: `Schema validation failed: ${validation.error.message}`,
    };
  }

  return {
    ok: true,
    value: validation.data,
    rawJson: jsonSubstring,
  };
}
