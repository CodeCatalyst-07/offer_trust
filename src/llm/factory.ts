import { FallbackProvider } from './adapters/fallback.js';
import { FakeProvider, type FakeProviderOptions } from './adapters/fake.js';
import { GeminiProvider } from './adapters/gemini.js';
import { JarvisProvider } from './adapters/jarvis.js';
import type { LlmProvider, ProviderHttpOptions } from './types.js';

export interface ProviderFactoryOptions extends ProviderHttpOptions {
  readonly fakeOptions?: FakeProviderOptions;
  readonly enableFallback?: boolean;
}

export function createProvider(
  env: Record<string, string | undefined> = process.env,
  opts: ProviderFactoryOptions = {},
): LlmProvider {
  const providerType = (env.LLM_PROVIDER ?? 'jarvis').trim().toLowerCase();

  const jarvisKey = env.JARVISLABS_API_KEY ?? '';
  const geminiKey = env.GEMINI_API_KEY ?? '';

  if (opts.enableFallback && jarvisKey && geminiKey) {
    const primary = new JarvisProvider({
      apiKey: jarvisKey,
      baseUrl: env.JARVISLABS_BASE_URL,
      fetch: opts.fetch,
      timeoutMs: opts.timeoutMs,
    });
    const secondary = new GeminiProvider({
      apiKey: geminiKey,
      model: env.GEMINI_MODEL,
      fetch: opts.fetch,
      timeoutMs: opts.timeoutMs,
    });
    return new FallbackProvider(primary, secondary);
  }

  if (providerType === 'gemini') {
    return new GeminiProvider({
      apiKey: geminiKey,
      model: env.GEMINI_MODEL,
      fetch: opts.fetch,
      timeoutMs: opts.timeoutMs,
    });
  }

  if (providerType === 'fake') {
    return new FakeProvider(opts.fakeOptions);
  }

  // Default to Jarvis
  return new JarvisProvider({
    apiKey: jarvisKey,
    baseUrl: env.JARVISLABS_BASE_URL,
    fetch: opts.fetch,
    timeoutMs: opts.timeoutMs,
  });
}
