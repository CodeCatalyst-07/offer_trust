// The only core file allowed to import a Node built-in (see eslint.architecture.js).
import { createHash, createHmac } from 'node:crypto';

/** Lowercase hex SHA-256 of a UTF-8 string. */
export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** Lowercase hex HMAC-SHA-256 of `message` under `key`, both UTF-8 strings. */
export function hmacSha256Hex(key: string, message: string): string {
  return createHmac('sha256', key).update(message, 'utf8').digest('hex');
}
