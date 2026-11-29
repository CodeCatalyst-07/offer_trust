import { describe, expect, it } from 'vitest';
import { ok } from '../../src/shared/index.js';
import {
  createProvider,
  FakeProvider,
  FallbackProvider,
  GeminiProvider,
  JarvisProvider,
  llmError,
  scrubSecrets,
} from '../../src/llm/index.js';

describe('LLM Providers and Adapters', () => {
  describe('scrubSecrets', () => {
    it('redacts configured secrets from strings', () => {
      const text = 'Failed calling https://api.service.com with key secret_xyz_12345 in header';
      const scrubbed = scrubSecrets(text, ['secret_xyz_12345']);
      expect(scrubbed).not.toContain('secret_xyz_12345');
      expect(scrubbed).toContain('[REDACTED_SECRET]');
    });

    it('ignores empty or short strings', () => {
      const text = 'Normal message with short key a';
      expect(scrubSecrets(text, ['', undefined, 'a'])).toBe(text);
    });
  });

  describe('FakeProvider', () => {
    it('returns queued responses in sequence', async () => {
      const fake = new FakeProvider({
        queue: [
          '{"first": true}',
          { text: '{"second": true}', usage: { totalTokens: 42 } },
          llmError('rate_limited', 'Too many requests'),
        ],
      });

      const c1 = await fake.complete({ user: 'q1' }, { signal: new AbortController().signal });
      expect(c1.ok).toBe(true);
      if (c1.ok) expect(c1.value.text).toBe('{"first": true}');

      const c2 = await fake.complete({ user: 'q2' }, { signal: new AbortController().signal });
      expect(c2.ok).toBe(true);
      if (c2.ok) expect(c2.value.usage?.totalTokens).toBe(42);

      const c3 = await fake.complete({ user: 'q3' }, { signal: new AbortController().signal });
      expect(c3.ok).toBe(false);
      if (!c3.ok) expect(c3.error.kind).toBe('rate_limited');

      // Falls back to default when queue is empty
      const c4 = await fake.complete({ user: 'q4' }, { signal: new AbortController().signal });
      expect(c4.ok).toBe(true);
      if (c4.ok) expect(c4.value.text).toBe('{}');
    });

    it('supports object defaultResponse and Result items in queue', async () => {
      const fake = new FakeProvider({
        defaultResponse: { text: 'default-obj' },
        queue: [ok({ text: 'result-item' })],
      });

      const r1 = await fake.complete({ user: '1' }, { signal: new AbortController().signal });
      expect(r1.ok).toBe(true);
      if (r1.ok) expect(r1.value.text).toBe('result-item');

      const r2 = await fake.complete({ user: '2' }, { signal: new AbortController().signal });
      expect(r2.ok).toBe(true);
      if (r2.ok) expect(r2.value.text).toBe('default-obj');
    });

    it('handles aborted signals with timeout error', async () => {
      const fake = new FakeProvider();
      const controller = new AbortController();
      controller.abort();

      const res = await fake.complete({ user: 'q' }, { signal: controller.signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('timeout');
    });

    it('executes custom handler if provided', async () => {
      const fake = new FakeProvider({
        handler: (req) => ok({ text: `Echo: ${req.user}` }),
      });

      const res = await fake.complete({ user: 'hello' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(true);
      if (res.ok) expect(res.value.text).toBe('Echo: hello');
    });
  });

  describe('JarvisProvider request shape & error mapping', () => {
    const SECRET_KEY = 'jarvis-secret-token-999';

    it('sends enable_thinking:false, no response_format, and Bearer token in header', async () => {
      let interceptedUrl = '';
      let interceptedAuth = '';
      let interceptedBody = '';

      const mockFetch: typeof fetch = (input, init) => {
        interceptedUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const headers = init?.headers as Record<string, string> | undefined;
        interceptedAuth = headers?.Authorization ?? '';
        interceptedBody = typeof init?.body === 'string' ? init.body : '';

        return Promise.resolve(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: '{"answer": "ok"}' } }],
              usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      };

      const jarvis = new JarvisProvider({
        apiKey: SECRET_KEY,
        fetch: mockFetch,
      });

      const res = await jarvis.complete(
        { system: 'Be helpful', user: 'Hello', maxTokens: 1000 },
        { signal: new AbortController().signal },
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.value.text).toBe('{"answer": "ok"}');
        expect(res.value.usage?.totalTokens).toBe(15);
      }

      expect(interceptedUrl).toBe('https://models.jarvislabs.net/v1/chat/completions');
      expect(interceptedAuth).toBe(`Bearer ${SECRET_KEY}`);

      const parsedBody = JSON.parse(interceptedBody);
      expect(parsedBody.model).toBe('gemma-4-31b-it');
      expect(parsedBody.chat_template_kwargs).toEqual({ enable_thinking: false });
      expect(parsedBody.response_format).toBeUndefined(); // Crucial: must never send response_format
      expect(parsedBody.messages).toEqual([
        { role: 'system', content: 'Be helpful' },
        { role: 'user', content: 'Hello' },
      ]);
    });

    it('maps 401 and 403 to auth error and scrubs secret key from error message', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(new Response(`Forbidden: invalid key ${SECRET_KEY}`, { status: 401 }));
      };

      const jarvis = new JarvisProvider({
        apiKey: SECRET_KEY,
        fetch: mockFetch,
      });

      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.kind).toBe('auth');
        expect(res.error.message).not.toContain(SECRET_KEY);
        expect(res.error.message).toContain('[REDACTED_SECRET]');
      }
    });

    it('maps 429 to rate_limited', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(new Response('Rate limit reached', { status: 429 }));
      };

      const jarvis = new JarvisProvider({ apiKey: SECRET_KEY, fetch: mockFetch });
      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('rate_limited');
    });

    it('maps 500 to upstream', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(new Response('Internal error', { status: 500 }));
      };

      const jarvis = new JarvisProvider({ apiKey: SECRET_KEY, fetch: mockFetch });
      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('upstream');
    });

    it('maps empty completion to invalid_output', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(
          new Response(
            JSON.stringify({ choices: [{ message: { content: '   ' } }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      };

      const jarvis = new JarvisProvider({ apiKey: SECRET_KEY, fetch: mockFetch });
      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('invalid_output');
    });

    it('handles network error in Jarvis', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.reject(new TypeError('fetch failed: ECONNREFUSED'));
      };

      const jarvis = new JarvisProvider({ apiKey: SECRET_KEY, fetch: mockFetch });
      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('network');
    });

    it('handles unexpected 400 error in Jarvis', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(new Response('Bad Request', { status: 400 }));
      };

      const jarvis = new JarvisProvider({ apiKey: SECRET_KEY, fetch: mockFetch });
      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('upstream');
    });

    it('handles aborted request with timeout error', async () => {
      const controller = new AbortController();
      controller.abort();

      const mockFetch: typeof fetch = () => {
        return Promise.reject(new DOMException('The operation was aborted', 'AbortError'));
      };

      const jarvis = new JarvisProvider({ apiKey: SECRET_KEY, fetch: mockFetch });
      const res = await jarvis.complete({ user: 'hi' }, { signal: controller.signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('timeout');
    });

    it('handles missing API key with auth error', async () => {
      const jarvis = new JarvisProvider({ apiKey: '' });
      const res = await jarvis.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('auth');
    });
  });

  describe('GeminiProvider request shape & error mapping', () => {
    const GEMINI_KEY = 'gemini-secret-api-key-888';

    it('sends x-goog-api-key in header and responseMimeType in generationConfig', async () => {
      let interceptedUrl = '';
      let interceptedApiKey = '';
      let interceptedBody = '';

      const mockFetch: typeof fetch = (input, init) => {
        interceptedUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const headers = init?.headers as Record<string, string> | undefined;
        interceptedApiKey = headers?.['x-goog-api-key'] ?? '';
        interceptedBody = typeof init?.body === 'string' ? init.body : '';

        return Promise.resolve(
          new Response(
            JSON.stringify({
              candidates: [
                { content: { parts: [{ text: '{"result": "gemini_ok"}' }] } },
              ],
              usageMetadata: {
                promptTokenCount: 12,
                candidatesTokenCount: 6,
                totalTokenCount: 18,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      };

      const gemini = new GeminiProvider({
        apiKey: GEMINI_KEY,
        model: 'gemini-2.5-flash',
        fetch: mockFetch,
      });

      const res = await gemini.complete(
        { system: 'Instruction', user: 'Prompt' },
        { signal: new AbortController().signal },
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.value.text).toBe('{"result": "gemini_ok"}');
        expect(res.value.usage?.totalTokens).toBe(18);
      }

      expect(interceptedUrl).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      );
      expect(interceptedApiKey).toBe(GEMINI_KEY);

      const parsedBody = JSON.parse(interceptedBody);
      expect(parsedBody.generationConfig?.responseMimeType).toBe('application/json');
      expect(parsedBody.system_instruction?.parts?.[0]?.text).toBe('Instruction');
      expect(parsedBody.contents?.[0]?.parts?.[0]?.text).toBe('Prompt');
    });

    it('maps safety block to blocked error', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              promptFeedback: { blockReason: 'SAFETY' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('blocked');
    });

    it('maps 403 API_KEY_INVALID to auth and scrubs key', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { message: `API key not valid: ${GEMINI_KEY}` } }),
            { status: 403 },
          ),
        );
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.kind).toBe('auth');
        expect(res.error.message).not.toContain(GEMINI_KEY);
      }
    });

    it('maps Gemini 429 to rate_limited', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: 'RESOURCE_EXHAUSTED' } }), { status: 429 }),
        );
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('rate_limited');
    });

    it('maps Gemini 500 to upstream', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(new Response('Internal error', { status: 500 }));
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('upstream');
    });

    it('maps Gemini empty candidates to invalid_output', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.resolve(
          new Response(JSON.stringify({ candidates: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('invalid_output');
    });

    it('maps Gemini network errors to network', async () => {
      const mockFetch: typeof fetch = () => {
        return Promise.reject(new TypeError('fetch failed: ENOTFOUND'));
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('network');
    });

    it('maps Gemini abort to timeout', async () => {
      const controller = new AbortController();
      controller.abort();

      const mockFetch: typeof fetch = () => {
        return Promise.reject(new DOMException('Aborted', 'AbortError'));
      };

      const gemini = new GeminiProvider({ apiKey: GEMINI_KEY, fetch: mockFetch });
      const res = await gemini.complete({ user: 'hi' }, { signal: controller.signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('timeout');
    });

    it('maps missing key to auth error', async () => {
      const gemini = new GeminiProvider({ apiKey: '' });
      const res = await gemini.complete({ user: 'hi' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.kind).toBe('auth');
    });
  });

  describe('FallbackProvider', () => {
    it('returns primary response when primary succeeds', async () => {
      const p1 = new FakeProvider({ defaultResponse: '{"source":"p1"}' });
      const p2 = new FakeProvider({ defaultResponse: '{"source":"p2"}' });
      const fallback = new FallbackProvider(p1, p2);

      const res = await fallback.complete({ user: 'q' }, { signal: new AbortController().signal });
      expect(res.ok).toBe(true);
      if (res.ok) expect(res.value.text).toBe('{"source":"p1"}');
      expect(p1.calls.length).toBe(1);
      expect(p2.calls.length).toBe(0);
    });

    it('falls back on rate_limited, upstream, and network errors', async () => {
      for (const kind of ['rate_limited', 'upstream', 'network'] as const) {
        const p1 = new FakeProvider({ queue: [llmError(kind, 'Primary error')] });
        const p2 = new FakeProvider({ defaultResponse: '{"source":"p2"}' });
        const fallback = new FallbackProvider(p1, p2);

        const res = await fallback.complete({ user: 'q' }, { signal: new AbortController().signal });
        expect(res.ok).toBe(true);
        if (res.ok) expect(res.value.text).toBe('{"source":"p2"}');
        expect(p1.calls.length).toBe(1);
        expect(p2.calls.length).toBe(1);
      }
    });

    it('does NOT fall back on auth or blocked errors', async () => {
      for (const kind of ['auth', 'blocked', 'invalid_output'] as const) {
        const p1 = new FakeProvider({ queue: [llmError(kind, 'Hard error')] });
        const p2 = new FakeProvider({ defaultResponse: '{"source":"p2"}' });
        const fallback = new FallbackProvider(p1, p2);

        const res = await fallback.complete({ user: 'q' }, { signal: new AbortController().signal });
        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.error.kind).toBe(kind);
        expect(p1.calls.length).toBe(1);
        expect(p2.calls.length).toBe(0); // Secondary was not called
      }
    });
  });

  describe('createProvider factory', () => {
    it('creates FakeProvider when LLM_PROVIDER is fake', () => {
      const p = createProvider({ LLM_PROVIDER: 'fake' });
      expect(p.id).toBe('fake');
    });

    it('creates JarvisProvider by default', () => {
      const p = createProvider({ LLM_PROVIDER: 'jarvis', JARVISLABS_API_KEY: 'test-key' });
      expect(p.id).toBe('jarvis');
    });

    it('creates GeminiProvider when requested', () => {
      const p = createProvider({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key' });
      expect(p.id).toBe('gemini');
    });

    it('creates FallbackProvider when fallback is enabled and both keys are present', () => {
      const p = createProvider(
        {
          LLM_PROVIDER: 'jarvis',
          JARVISLABS_API_KEY: 'j-key',
          GEMINI_API_KEY: 'g-key',
        },
        { enableFallback: true },
      );
      expect(p.id).toContain('fallback');
    });

    it('creates single provider when fallback requested but keys are missing', () => {
      const p = createProvider(
        {
          LLM_PROVIDER: 'jarvis',
          JARVISLABS_API_KEY: 'j-key',
        },
        { enableFallback: true },
      );
      expect(p.id).toBe('jarvis');
    });
  });
});
