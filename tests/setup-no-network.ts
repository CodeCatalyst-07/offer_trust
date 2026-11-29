import { afterEach, vi } from 'vitest';

const blockFetch: typeof fetch = () => {
  return Promise.reject(
    new Error('Real network fetch() is disabled during tests; inject a mocked fetch.'),
  );
};

vi.stubGlobal('fetch', blockFetch);

afterEach(() => {
  vi.stubGlobal('fetch', blockFetch);
});
