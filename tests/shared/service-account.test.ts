import { describe, expect, it } from 'vitest';
import { decodeServiceAccount } from '../../src/shared/service-account.js';

const encode = (value: unknown): string =>
  Buffer.from(JSON.stringify(value), 'utf8').toString('base64');

// Synthetic placeholder values only.
const FAKE = {
  project_id: 'demo-project',
  client_email: 'svc@demo-project.iam.example.invalid',
  private_key: '-----BEGIN PRIVATE KEY-----\nSYNTHETIC\n-----END PRIVATE KEY-----\n',
  extra_field: 'ignored',
};

describe('decodeServiceAccount', () => {
  it('decodes a valid value and normalises the field names', () => {
    const result = decodeServiceAccount(encode(FAKE));
    expect(result).toEqual({
      ok: true,
      value: {
        projectId: 'demo-project',
        clientEmail: FAKE.client_email,
        privateKey: FAKE.private_key,
      },
    });
  });

  it('tolerates whitespace and line breaks in the base64', () => {
    const encoded = encode(FAKE);
    const wrapped = `${encoded.slice(0, 20)}\n  ${encoded.slice(20)}\n`;
    expect(decodeServiceAccount(wrapped).ok).toBe(true);
  });

  it('decodes non-ASCII text as UTF-8', () => {
    const result = decodeServiceAccount(encode({ ...FAKE, project_id: 'proyecto-ñ' }));
    expect(result.ok && result.value.projectId).toBe('proyecto-ñ');
  });

  it('rejects an empty value', () => {
    expect(decodeServiceAccount('  ')).toEqual({
      ok: false,
      error: expect.stringContaining('empty') as string,
    });
  });

  it('rejects invalid base64', () => {
    const result = decodeServiceAccount('%%% not base64 %%%');
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('base64') as string });
  });

  it('rejects base64 that is not JSON', () => {
    const result = decodeServiceAccount(Buffer.from('hello', 'utf8').toString('base64'));
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('JSON') as string });
  });

  it('names missing fields without echoing any value', () => {
    const secretLookingValue = 'SUPER-SECRET-VALUE-123';
    const result = decodeServiceAccount(
      encode({ project_id: 'p', private_key: secretLookingValue }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('client_email');
      expect(result.error).toContain('private_key');
      expect(result.error).not.toContain(secretLookingValue);
    }
  });

  it('never leaks the encoded input in errors', () => {
    const input = Buffer.from('not-json-SECRETMARKER', 'utf8').toString('base64');
    const result = decodeServiceAccount(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).not.toContain(input);
      expect(result.error).not.toContain('SECRETMARKER');
    }
  });
});
