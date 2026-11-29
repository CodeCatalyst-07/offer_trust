import { describe, expect, it } from 'vitest';
import { assertNever } from '../../src/shared/assert.js';

describe('assertNever', () => {
  it('throws with the context and the offending value', () => {
    expect(() => assertNever('x' as never, 'band')).toThrow('Unexpected band: "x"');
  });

  it('uses a default context', () => {
    expect(() => assertNever(1 as never)).toThrow('Unexpected value: 1');
  });
});
