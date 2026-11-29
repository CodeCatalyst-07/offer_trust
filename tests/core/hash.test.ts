import { describe, expect, it } from 'vitest';
import { hmacSha256Hex, sha256Hex } from '../../src/core/hash.js';

describe('sha256Hex', () => {
  it('matches the published vector for the empty string', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('matches the published vector for "abc"', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('hashes non-ASCII text as UTF-8', () => {
    expect(sha256Hex('नमस्ते')).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex('नमस्ते')).not.toBe(sha256Hex('namaste'));
  });
});

describe('hmacSha256Hex', () => {
  it('matches RFC 4231 test case 2', () => {
    expect(hmacSha256Hex('Jefe', 'what do ya want for nothing?')).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
  });

  it('depends on the key', () => {
    expect(hmacSha256Hex('a', 'm')).not.toBe(hmacSha256Hex('b', 'm'));
  });
});
