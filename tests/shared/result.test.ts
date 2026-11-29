import { describe, expect, it } from 'vitest';
import { err, mapResult, ok, unwrapOr, type Result } from '../../src/shared/index.js';

describe('Result helpers', () => {
  it('creates ok and err values', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err('bad')).toEqual({ ok: false, error: 'bad' });
  });

  it('narrows on the ok flag', () => {
    const result: Result<number, string> = ok(2);
    if (result.ok) {
      expect(result.value).toBe(2);
    } else {
      expect.unreachable('expected ok');
    }
  });

  it('maps only successful values', () => {
    expect(mapResult(ok(2), (n) => n * 2)).toEqual(ok(4));
    const failure: Result<number, string> = err('bad');
    expect(mapResult(failure, (n) => n * 2)).toEqual(err('bad'));
  });

  it('unwraps with a fallback', () => {
    expect(unwrapOr(ok('x'), 'fallback')).toBe('x');
    expect(unwrapOr(err('bad') as Result<string, string>, 'fallback')).toBe('fallback');
  });
});
