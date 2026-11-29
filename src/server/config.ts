import { z } from 'zod';

export const NODE_ENVS = ['development', 'test', 'production'] as const;
export const LLM_PROVIDERS = ['mock', 'jarvis', 'gemini'] as const;

export type NodeEnv = (typeof NODE_ENVS)[number];

export type LlmConfig =
  | { readonly provider: 'mock' }
  | {
      readonly provider: 'jarvis';
      readonly apiKey: string;
      readonly baseUrl: string;
      readonly model: string;
    }
  | { readonly provider: 'gemini'; readonly apiKey: string; readonly model: string };

export interface FirebaseConfig {
  readonly projectId: string;
  /** Base64 of the service-account JSON. Decode with decodeServiceAccount() in src/shared. */
  readonly serviceAccountB64: string;
}

export interface Config {
  readonly nodeEnv: NodeEnv;
  readonly corsOrigins: readonly string[];
  readonly llm: LlmConfig;
  /** Null only when NODE_ENV=test, where tests inject a fake token verifier. */
  readonly firebase: FirebaseConfig | null;
  /** Base64 of 32 random bytes. Optional until a feature uses it. */
  readonly fieldEncryptionKey: string | undefined;
  /** At least 32 characters. Optional until a feature uses it. */
  readonly hmacPepper: string | undefined;
}

/** Thrown by loadConfig. The message lists variable names and rules, never values. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Treats empty or whitespace-only values (for example `KEY=` in .env files) as unset. */
const blankToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalText = z.preprocess(blankToUndefined, z.string().trim().optional());

const httpsUrl = z
  .url({ protocol: /^https$/, error: 'must be an https:// URL' })
  .transform((value) => value.replace(/\/+$/, ''));

const corsOrigins = z.preprocess(
  blankToUndefined,
  z
    .string()
    .optional()
    .transform((value) =>
      (value ?? '')
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin !== ''),
    )
    .refine((origins) => origins.every(isExactOrigin), {
      error: 'must be a comma-separated list of exact origins such as https://app.example.com',
    }),
);

function isExactOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === value;
  } catch {
    return false;
  }
}

function isBase64Of32Bytes(value: string): boolean {
  try {
    return atob(value).length === 32;
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    NODE_ENV: z.preprocess(blankToUndefined, z.enum(NODE_ENVS).default('development')),
    CORS_ORIGINS: corsOrigins,
    LLM_PROVIDER: z.preprocess(blankToUndefined, z.enum(LLM_PROVIDERS).default('mock')),
    JARVISLABS_API_KEY: optionalText,
    JARVISLABS_BASE_URL: z.preprocess(
      blankToUndefined,
      httpsUrl.default('https://models.jarvislabs.net/v1'),
    ),
    JARVISLABS_MODEL: z.preprocess(blankToUndefined, z.string().trim().default('gemma-4-31b-it')),
    GEMINI_API_KEY: optionalText,
    GEMINI_MODEL: optionalText,
    FIREBASE_PROJECT_ID: optionalText,
    FIREBASE_SERVICE_ACCOUNT_B64: optionalText,
    FIELD_ENCRYPTION_KEY: z.preprocess(
      blankToUndefined,
      z
        .string()
        .refine(isBase64Of32Bytes, { error: 'must be base64 of exactly 32 bytes' })
        .optional(),
    ),
    HMAC_PEPPER: z.preprocess(
      blankToUndefined,
      z.string().min(32, { error: 'must be at least 32 characters' }).optional(),
    ),
  })
  .transform((env, ctx): Config => {
    const problems: string[] = [];
    const fail = (name: string, message: string): void => {
      problems.push(name);
      ctx.addIssue({ code: 'custom', path: [name], message });
    };

    // Firebase credentials are required everywhere except tests, which inject a fake verifier.
    let firebase: FirebaseConfig | null = null;
    if (env.FIREBASE_PROJECT_ID && env.FIREBASE_SERVICE_ACCOUNT_B64) {
      firebase = {
        projectId: env.FIREBASE_PROJECT_ID,
        serviceAccountB64: env.FIREBASE_SERVICE_ACCOUNT_B64,
      };
    } else if (env.NODE_ENV !== 'test') {
      if (!env.FIREBASE_PROJECT_ID) fail('FIREBASE_PROJECT_ID', 'is required');
      if (!env.FIREBASE_SERVICE_ACCOUNT_B64) fail('FIREBASE_SERVICE_ACCOUNT_B64', 'is required');
    }

    // A provider's secrets are required only when that provider is selected.
    let llm: LlmConfig = { provider: 'mock' };
    if (env.LLM_PROVIDER === 'jarvis') {
      if (env.JARVISLABS_API_KEY) {
        llm = {
          provider: 'jarvis',
          apiKey: env.JARVISLABS_API_KEY,
          baseUrl: env.JARVISLABS_BASE_URL,
          model: env.JARVISLABS_MODEL,
        };
      } else {
        fail('JARVISLABS_API_KEY', 'is required when LLM_PROVIDER=jarvis');
      }
    } else if (env.LLM_PROVIDER === 'gemini') {
      // GEMINI_MODEL has no default on purpose: model names change, so the operator chooses.
      if (!env.GEMINI_API_KEY) fail('GEMINI_API_KEY', 'is required when LLM_PROVIDER=gemini');
      if (!env.GEMINI_MODEL) fail('GEMINI_MODEL', 'is required when LLM_PROVIDER=gemini');
      if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
        llm = { provider: 'gemini', apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL };
      }
    }

    if (problems.length > 0) return z.NEVER;

    return {
      nodeEnv: env.NODE_ENV,
      corsOrigins: env.CORS_ORIGINS,
      llm,
      firebase,
      fieldEncryptionKey: env.FIELD_ENCRYPTION_KEY,
      hmacPepper: env.HMAC_PEPPER,
    };
  });

/**
 * Validates environment variables and returns a typed Config.
 * Pure: the caller passes the environment (for example `process.env`). Fails fast with one
 * message that lists every problem, naming variables and rules but never their values.
 */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const result = envSchema.safeParse(env);
  if (result.success) return result.data;

  const lines = result.error.issues.map((issue) => {
    const name = issue.path.length > 0 ? issue.path.map(String).join('.') : 'environment';
    return `  - ${name}: ${issue.message}`;
  });
  throw new ConfigError(
    `Invalid configuration. Fix these environment variables (see .env.example):\n${lines.join('\n')}`,
  );
}
