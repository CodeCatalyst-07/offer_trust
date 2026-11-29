import { sha256Hex } from '../core/hash.js';

export interface CacheOptions {
  readonly maxEntries?: number;
  readonly ttlMs?: number;
}

interface CacheEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

const DEFAULT_MAX_ENTRIES = 100;
const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes

export function computeCacheKey(
  prefix: string,
  redactedText: string,
  promptVersion: string,
  providerId: string,
): string {
  const digest = sha256Hex(`${redactedText}:${promptVersion}:${providerId}`);
  return `${prefix}:${digest}`;
}

export class LlmCache<T> {
  private readonly map = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(opts: CacheOptions = {}) {
    this.maxEntries = opts.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.ttlMs = opts.ttlMs ?? DEFAULT_TTL_MS;
  }

  get(key: string, now: number = Date.now()): T | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;

    if (now >= entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }

    // Refresh LRU order: delete and re-insert
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, now: number = Date.now()): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      // Evict oldest entry (first item in Map)
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }

    this.map.set(key, {
      value,
      expiresAt: now + this.ttlMs,
    });
  }

  has(key: string, now: number = Date.now()): boolean {
    return this.get(key, now) !== undefined;
  }

  delete(key: string): boolean {
    return this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}
