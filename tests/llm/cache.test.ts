import { describe, expect, it } from 'vitest';
import { computeCacheKey, LlmCache } from '../../src/llm/cache.js';

describe('LlmCache', () => {
  it('computes deterministic cache keys with sha256', () => {
    const k1 = computeCacheKey('test', 'some redacted text', 'v1', 'fake');
    const k2 = computeCacheKey('test', 'some redacted text', 'v1', 'fake');
    const k3 = computeCacheKey('test', 'different text', 'v1', 'fake');

    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1.startsWith('test:')).toBe(true);
  });

  it('stores and retrieves cached values within TTL', () => {
    const cache = new LlmCache<string>({ maxEntries: 3, ttlMs: 1000 });
    cache.set('a', 'valA', 100);

    expect(cache.has('a', 200)).toBe(true);
    expect(cache.get('a', 200)).toBe('valA');

    // After TTL
    expect(cache.has('a', 1200)).toBe(false);
    expect(cache.get('a', 1200)).toBeUndefined();
  });

  it('updates existing key and resets TTL', () => {
    const cache = new LlmCache<string>({ maxEntries: 3, ttlMs: 1000 });
    cache.set('a', 'v1', 100);
    expect(cache.get('a', 200)).toBe('v1');

    cache.set('a', 'v2', 300);
    expect(cache.get('a', 400)).toBe('v2');
  });

  it('evicts least recently used entry when capacity is reached', () => {
    const cache = new LlmCache<string>({ maxEntries: 3, ttlMs: 10000 });
    cache.set('k1', 'v1', 10);
    cache.set('k2', 'v2', 20);
    cache.set('k3', 'v3', 30);

    expect(cache.size).toBe(3);

    // Access k1 to make k2 least recently used
    expect(cache.get('k1', 40)).toBe('v1');

    // Add k4; k2 should be evicted
    cache.set('k4', 'v4', 50);
    expect(cache.size).toBe(3);
    expect(cache.has('k2', 60)).toBe(false);
    expect(cache.has('k1', 60)).toBe(true);
    expect(cache.has('k3', 60)).toBe(true);
    expect(cache.has('k4', 60)).toBe(true);
  });

  it('supports delete and clear', () => {
    const cache = new LlmCache<number>({ maxEntries: 5 });
    cache.set('x', 1);
    cache.set('y', 2);

    expect(cache.delete('x')).toBe(true);
    expect(cache.delete('nonexistent')).toBe(false);
    expect(cache.size).toBe(1);

    cache.clear();
    expect(cache.size).toBe(0);
  });
});
