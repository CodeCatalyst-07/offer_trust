import { err, ok, type Result } from '../../shared/index.js';

export type CanonicalErrorKind =
  | 'undefined_value'
  | 'non_finite_number'
  | 'unsupported_type';

export interface CanonicalError {
  readonly kind: CanonicalErrorKind;
  readonly message: string;
}

function encode(value: unknown): Result<string, CanonicalError> {
  if (value === undefined) {
    return err({ kind: 'undefined_value', message: 'canonicalJson does not allow undefined.' });
  }
  if (value === null || typeof value === 'boolean') {
    return ok(JSON.stringify(value));
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return err({
        kind: 'non_finite_number',
        message: 'canonicalJson allows finite numbers only.',
      });
    }
    return ok(JSON.stringify(Object.is(value, -0) ? 0 : value));
  }
  if (typeof value === 'string') {
    return ok(JSON.stringify(value.normalize('NFC')));
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) {
      const encoded = encode(item);
      if (!encoded.ok) return encoded;
      parts.push(encoded.value);
    }
    return ok(`[${parts.join(',')}]`);
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .map((k) => [k, k.normalize('NFC')] as const)
      .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    const parts: string[] = [];
    for (const [rawKey, nfcKey] of keys) {
      const encoded = encode(record[rawKey]);
      if (!encoded.ok) return encoded;
      parts.push(`${JSON.stringify(nfcKey)}:${encoded.value}`);
    }
    return ok(`{${parts.join(',')}}`);
  }
  return err({
    kind: 'unsupported_type',
    message: `Unsupported value type "${typeof value}" in canonicalJson.`,
  });
}

/**
 * Deterministic canonical JSON: sorted keys, NFC strings, no `undefined`, finite numbers only.
 */
export function canonicalJson(value: unknown): Result<string, CanonicalError> {
  return encode(value);
}
