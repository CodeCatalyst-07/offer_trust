import { z } from 'zod';
import { err, ok, type Result } from './result.js';

/** The fields of a Firebase service-account JSON that the Admin SDK needs. */
export interface ServiceAccount {
  readonly projectId: string;
  readonly clientEmail: string;
  readonly privateKey: string;
}

const serviceAccountJsonSchema = z.looseObject({
  project_id: z.string().min(1),
  client_email: z.string().min(1),
  private_key: z.string().includes('PRIVATE KEY'),
});

const ENV_NAME = 'FIREBASE_SERVICE_ACCOUNT_B64';

/**
 * Decodes the base64 service-account JSON held in an environment variable.
 * Pure: no I/O. Error messages name the variable and the missing field names only. They never
 * include any part of the decoded or encoded value.
 */
export function decodeServiceAccount(b64: string): Result<ServiceAccount, string> {
  const compact = b64.replace(/\s+/g, '');
  if (compact === '') return err(`${ENV_NAME} is empty.`);

  let json: string;
  try {
    const binary = atob(compact);
    json = new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    );
  } catch {
    return err(`${ENV_NAME} is not valid base64-encoded text.`);
  }

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return err(`${ENV_NAME} does not decode to valid JSON.`);
  }

  const parsed = serviceAccountJsonSchema.safeParse(data);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? 'root')))];
    return err(`${ENV_NAME} is missing or has invalid fields: ${fields.join(', ')}.`);
  }

  return ok({
    projectId: parsed.data.project_id,
    clientEmail: parsed.data.client_email,
    privateKey: parsed.data.private_key,
  });
}
