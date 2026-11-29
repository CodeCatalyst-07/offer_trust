import { describe, expect, it } from 'vitest';

describe('test network guard', () => {
  it('blocks real fetch calls during tests', async () => {
    await expect(fetch('https://example.com')).rejects.toThrow(/Real network fetch\(\) is disabled/u);
  });
});
