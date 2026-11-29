import { describe, expect, it } from 'vitest';
import { parseJsonBody } from '../../src/server/middleware/validate.js';
import { MAX_BODY_BYTES } from '../../src/server/middleware/security.js';
import {
  FIXED_NOW,
  buildApp,
  createMemoryLogger,
  echoSchema,
  testConfig,
  type ErrorBody,
} from './helpers.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('GET /api/healthz', () => {
  it('is public and reports ok with the injected clock time', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/healthz');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', time: FIXED_NOW.toISOString() });
  });

  it('sets a request id header, never trusting a client-supplied id', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/healthz', {
      headers: { 'X-Request-Id': 'forged-id-from-client' },
    });
    const id = res.headers.get('x-request-id');
    expect(id).toMatch(UUID);
    expect(id).not.toContain('forged');
  });

  it('sets security headers and disables caching', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/healthz');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('error handling', () => {
  it('returns the error envelope with a request id for unknown routes', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/does-not-exist');
    const body = (await res.json()) as ErrorBody;
    expect(res.status).toBe(404);
    expect(body.error.code).toBe('not_found');
    expect(body.error.requestId).toBe(res.headers.get('x-request-id'));
    expect(Object.keys(body)).toEqual(['error']);
    expect(Object.keys(body.error).sort()).toEqual(['code', 'message', 'requestId']);
  });

  it('hides stack traces and error details on unexpected failures', async () => {
    const { app, logger } = buildApp();
    app.get('/api/boom', () => {
      throw new Error('provider said: key AIzaSECRET is invalid at /srv/app/provider.ts:42');
    });

    const res = await app.request('/api/boom');
    const text = await res.text();
    const body = JSON.parse(text) as ErrorBody;

    expect(res.status).toBe(500);
    expect(body.error.code).toBe('internal_error');
    expect(body.error.requestId).toBe(res.headers.get('x-request-id'));
    for (const leaked of ['AIzaSECRET', 'provider', '/srv/app', 'provider.ts', 'at ', 'stack']) {
      expect(text).not.toContain(leaked);
    }

    const logged = (logger as ReturnType<typeof createMemoryLogger>).entries.find(
      (e) => e.event === 'unhandled_error',
    );
    expect(logged?.fields).toEqual({ requestId: body.error.requestId, errorName: 'Error' });
  });

  it('maps framework client errors to a generic 4xx without their message', async () => {
    const { app } = buildApp();
    app.get('/api/teapot', async () => {
      const { HTTPException } = await import('hono/http-exception');
      throw new HTTPException(400, { message: 'internal detail' });
    });
    const res = await app.request('/api/teapot');
    const text = await res.text();
    expect(res.status).toBe(400);
    expect(text).not.toContain('internal detail');
    expect((JSON.parse(text) as ErrorBody).error.code).toBe('bad_request');
  });
});

describe('body size limit', () => {
  it('rejects bodies over the limit with 413 and the envelope', async () => {
    const { app } = buildApp();
    app.post('/api/echo', async (c) => c.json(await parseJsonBody(c, echoSchema)));

    const big = JSON.stringify({ name: 'x'.repeat(MAX_BODY_BYTES + 1) });
    const res = await app.request('/api/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(big.length) },
      body: big,
    });
    expect(res.status).toBe(413);
    expect(((await res.json()) as ErrorBody).error.code).toBe('payload_too_large');
  });

  it('accepts bodies under the limit', async () => {
    const { app } = buildApp();
    app.post('/api/echo', async (c) => c.json(await parseJsonBody(c, echoSchema)));
    const res = await app.request('/api/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'ok' }),
    });
    expect(res.status).toBe(200);
  });
});

describe('parseJsonBody validation helper', () => {
  const post = (body: string, contentType = 'application/json') => {
    const { app } = buildApp();
    app.post('/api/echo', async (c) => c.json(await parseJsonBody(c, echoSchema)));
    return app.request('/api/echo', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
    });
  };

  it('rejects unknown fields without echoing their names', async () => {
    const res = await post(JSON.stringify({ name: 'a', isAdmin: true }));
    const text = await res.text();
    expect(res.status).toBe(400);
    expect(text).not.toContain('isAdmin');
    expect(text).toContain('unrecognised fields');
    expect((JSON.parse(text) as ErrorBody).error.code).toBe('validation_failed');
  });

  it('names invalid schema fields but not submitted values', async () => {
    const res = await post(JSON.stringify({ name: '', count: 'SECRET-VALUE' }));
    const text = await res.text();
    expect(res.status).toBe(400);
    expect(text).toContain('name');
    expect(text).toContain('count');
    expect(text).not.toContain('SECRET-VALUE');
  });

  it('rejects malformed JSON', async () => {
    const res = await post('{not json');
    expect(res.status).toBe(400);
    expect(((await res.json()) as ErrorBody).error.code).toBe('invalid_json');
  });

  it('rejects other content types', async () => {
    const res = await post('name=a', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(415);
  });

  it('accepts a valid body and returns the parsed value', async () => {
    const res = await post(JSON.stringify({ name: 'a', count: 2 }));
    expect(await res.json()).toEqual({ name: 'a', count: 2 });
  });
});

describe('structured logging', () => {
  it('logs ids and counts only, never bodies, query strings or headers', async () => {
    const logger = createMemoryLogger();
    const { app } = buildApp({ logger });
    app.post('/api/echo', async (c) => c.json(await parseJsonBody(c, echoSchema)));

    await app.request('/api/echo?email=ada@example.com', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer aaaa.bbbb.cccc' },
      body: JSON.stringify({ name: 'Ada Lovelace', salary: 123456 }),
    });

    const line = logger.entries.find((e) => e.event === 'request');
    expect(line).toBeDefined();
    expect(Object.keys(line?.fields ?? {}).sort()).toEqual(
      ['durationMs', 'method', 'requestId', 'route', 'status', 'uid'].sort(),
    );
    const serialised = JSON.stringify(logger.entries);
    for (const personal of ['Ada Lovelace', '123456', 'ada@example.com', 'aaaa.bbbb.cccc']) {
      expect(serialised).not.toContain(personal);
    }
    expect(line?.fields.route).toBe('/api/echo');
  });
});

describe('CORS', () => {
  it('is disabled by default (same origin)', async () => {
    const { app } = buildApp();
    const res = await app.request('/api/healthz', { headers: { Origin: 'https://evil.example' } });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('allows only configured origins and never credentials', async () => {
    const config = testConfig({ CORS_ORIGINS: 'https://app.example.com' });
    const { app } = buildApp({ config });

    const allowed = await app.request('/api/healthz', {
      headers: { Origin: 'https://app.example.com' },
    });
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect(allowed.headers.get('access-control-allow-credentials')).toBeNull();

    const denied = await app.request('/api/healthz', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(denied.headers.get('access-control-allow-origin')).not.toBe('https://evil.example');
  });
});
