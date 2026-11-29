import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/server/config.js';

// Synthetic placeholders. None of these is a real credential.
const FIREBASE = {
  FIREBASE_PROJECT_ID: 'demo-project',
  FIREBASE_SERVICE_ACCOUNT_B64: 'c3ludGhldGljLXZhbHVl',
};

const KEY_32_BYTES = Buffer.alloc(32, 7).toString('base64');

function errorMessage(env: Record<string, string | undefined>): string {
  try {
    loadConfig(env);
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as Error).message;
  }
  throw new Error('expected loadConfig to throw');
}

describe('loadConfig: valid input', () => {
  it('accepts a minimal production environment and applies defaults', () => {
    const config = loadConfig({ NODE_ENV: 'production', ...FIREBASE });
    expect(config).toEqual({
      nodeEnv: 'production',
      corsOrigins: [],
      llm: { provider: 'mock' },
      firebase: {
        projectId: 'demo-project',
        serviceAccountB64: FIREBASE.FIREBASE_SERVICE_ACCOUNT_B64,
      },
      fieldEncryptionKey: undefined,
      hmacPepper: undefined,
    });
  });

  it('defaults NODE_ENV to development', () => {
    expect(loadConfig({ ...FIREBASE }).nodeEnv).toBe('development');
  });

  it('treats empty strings as unset, as in a copied .env.example', () => {
    const config = loadConfig({
      ...FIREBASE,
      NODE_ENV: '',
      LLM_PROVIDER: '',
      CORS_ORIGINS: '',
      JARVISLABS_API_KEY: '',
      GEMINI_API_KEY: '',
      GEMINI_MODEL: '',
      FIELD_ENCRYPTION_KEY: '',
      HMAC_PEPPER: '',
    });
    expect(config.nodeEnv).toBe('development');
    expect(config.llm).toEqual({ provider: 'mock' });
    expect(config.corsOrigins).toEqual([]);
  });

  it('does not require Firebase variables when NODE_ENV=test', () => {
    expect(loadConfig({ NODE_ENV: 'test' }).firebase).toBeNull();
  });

  it('parses a comma-separated CORS origin list', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'https://app.example.com, http://localhost:5173 ,',
    });
    expect(config.corsOrigins).toEqual(['https://app.example.com', 'http://localhost:5173']);
  });

  it('accepts optional keys when they are well formed', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      FIELD_ENCRYPTION_KEY: KEY_32_BYTES,
      HMAC_PEPPER: 'p'.repeat(32),
    });
    expect(config.fieldEncryptionKey).toBe(KEY_32_BYTES);
    expect(config.hmacPepper).toBe('p'.repeat(32));
  });
});

describe('loadConfig: invalid input', () => {
  it('rejects an unknown NODE_ENV', () => {
    expect(errorMessage({ NODE_ENV: 'staging', ...FIREBASE })).toContain('NODE_ENV');
  });

  it('rejects an unknown LLM_PROVIDER', () => {
    expect(errorMessage({ NODE_ENV: 'test', LLM_PROVIDER: 'openai' })).toContain('LLM_PROVIDER');
  });

  it('requires Firebase variables outside test and names both when missing', () => {
    const message = errorMessage({ NODE_ENV: 'production' });
    expect(message).toContain('FIREBASE_PROJECT_ID');
    expect(message).toContain('FIREBASE_SERVICE_ACCOUNT_B64');
  });

  it('names only the Firebase variable that is missing', () => {
    const message = errorMessage({ NODE_ENV: 'production', FIREBASE_PROJECT_ID: 'demo-project' });
    expect(message).toContain('FIREBASE_SERVICE_ACCOUNT_B64');
    expect(message).not.toContain('FIREBASE_PROJECT_ID');
  });

  it.each(['*', 'app.example.com', 'https://app.example.com/path', 'ftp://example.com'])(
    'rejects the CORS origin %s',
    (origin) => {
      expect(errorMessage({ NODE_ENV: 'test', CORS_ORIGINS: origin })).toContain('CORS_ORIGINS');
    },
  );

  it('rejects a malformed encryption key and a short pepper', () => {
    const message = errorMessage({
      NODE_ENV: 'test',
      FIELD_ENCRYPTION_KEY: 'too-short',
      HMAC_PEPPER: 'short',
    });
    expect(message).toContain('FIELD_ENCRYPTION_KEY');
    expect(message).toContain('HMAC_PEPPER');
  });

  it('rejects a non-https Jarvis base URL', () => {
    expect(
      errorMessage({ NODE_ENV: 'test', JARVISLABS_BASE_URL: 'http://models.example.com/v1' }),
    ).toContain('JARVISLABS_BASE_URL');
  });

  it('reports every problem in one message', () => {
    const message = errorMessage({ NODE_ENV: 'production', LLM_PROVIDER: 'gemini' });
    for (const name of [
      'FIREBASE_PROJECT_ID',
      'FIREBASE_SERVICE_ACCOUNT_B64',
      'GEMINI_API_KEY',
      'GEMINI_MODEL',
    ]) {
      expect(message).toContain(name);
    }
  });
});

describe('loadConfig: provider-specific secrets', () => {
  it('mock needs no provider secrets', () => {
    expect(loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'mock' }).llm).toEqual({
      provider: 'mock',
    });
  });

  it('ignores secrets of providers that are not selected', () => {
    const config = loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'mock', GEMINI_API_KEY: 'unused' });
    expect(config.llm).toEqual({ provider: 'mock' });
  });

  it('jarvis requires an API key', () => {
    expect(errorMessage({ NODE_ENV: 'test', LLM_PROVIDER: 'jarvis' })).toContain(
      'JARVISLABS_API_KEY',
    );
  });

  it('jarvis applies the documented defaults', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      LLM_PROVIDER: 'jarvis',
      JARVISLABS_API_KEY: 'synthetic-key',
    });
    expect(config.llm).toEqual({
      provider: 'jarvis',
      apiKey: 'synthetic-key',
      baseUrl: 'https://models.jarvislabs.net/v1',
      model: 'gemma-4-31b-it',
    });
  });

  it('jarvis accepts overrides and strips a trailing slash from the base URL', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      LLM_PROVIDER: 'jarvis',
      JARVISLABS_API_KEY: 'synthetic-key',
      JARVISLABS_BASE_URL: 'https://models.example.com/v2/',
      JARVISLABS_MODEL: 'other-model',
    });
    expect(config.llm).toMatchObject({
      baseUrl: 'https://models.example.com/v2',
      model: 'other-model',
    });
  });

  it('gemini requires both an API key and a model, with no default model', () => {
    const noModel = errorMessage({ NODE_ENV: 'test', LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k' });
    expect(noModel).toContain('GEMINI_MODEL');
    expect(noModel).not.toContain('GEMINI_API_KEY');

    const noKey = errorMessage({ NODE_ENV: 'test', LLM_PROVIDER: 'gemini', GEMINI_MODEL: 'm' });
    expect(noKey).toContain('GEMINI_API_KEY');
  });

  it('gemini accepts a key and a model', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'synthetic-key',
      GEMINI_MODEL: 'synthetic-model',
    });
    expect(config.llm).toEqual({
      provider: 'gemini',
      apiKey: 'synthetic-key',
      model: 'synthetic-model',
    });
  });
});

describe('loadConfig: secret hygiene', () => {
  it('never echoes values in error messages', () => {
    const secrets = ['SUPER-SECRET-KEY-VALUE', 'SECRET-PEPPER', 'SECRET-ENC-KEY', 'SECRET-B64'];
    const message = errorMessage({
      NODE_ENV: 'production',
      LLM_PROVIDER: 'openai',
      JARVISLABS_API_KEY: secrets[0],
      HMAC_PEPPER: secrets[1],
      FIELD_ENCRYPTION_KEY: secrets[2],
      FIREBASE_SERVICE_ACCOUNT_B64: secrets[3],
      CORS_ORIGINS: 'SECRET-ORIGIN',
    });
    for (const secret of [...secrets, 'SECRET-ORIGIN']) {
      expect(message).not.toContain(secret);
    }
  });
});
