import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../../${name}`, import.meta.url)), 'utf8');

describe('firestore.rules', () => {
  const rules = read('firestore.rules');
  const code = rules
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');

  it('denies all client reads and writes', () => {
    expect(code).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('has exactly one allow rule and it is unconditional deny', () => {
    const allows = code.match(/allow [^;]+;/g) ?? [];
    expect(allows).toEqual(['allow read, write: if false;']);
  });

  it('never grants access on a condition', () => {
    expect(code).not.toMatch(/if\s+(true|request\.auth)/);
  });
});

describe('firebase.json (Spark plan only)', () => {
  const config = JSON.parse(read('firebase.json')) as Record<string, unknown>;

  it('configures only Firestore rules and the emulators', () => {
    expect(Object.keys(config).sort()).toEqual(['emulators', 'firestore']);
  });

  it('configures Auth and Firestore emulators and nothing that needs billing', () => {
    const emulators = config.emulators as Record<string, unknown>;
    expect(emulators.auth).toBeDefined();
    expect(emulators.firestore).toBeDefined();
    for (const paid of ['functions', 'storage', 'hosting', 'pubsub', 'extensions']) {
      expect(emulators[paid]).toBeUndefined();
      expect(config[paid]).toBeUndefined();
    }
  });

  it('points at the rules file', () => {
    expect((config.firestore as { rules: string }).rules).toBe('firestore.rules');
  });
});

describe('.firebaserc.example', () => {
  it('holds a placeholder, never a real project id', () => {
    const example = JSON.parse(read('.firebaserc.example')) as { projects: { default: string } };
    expect(example.projects.default).toBe('your-firebase-project-id');
  });
});

describe('.env.example', () => {
  const lines = read('.env.example').split('\n');
  const variables = new Map(
    lines
      .filter((line) => /^[A-Z0-9_]+=/.test(line))
      .map(
        (line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)] as const,
      ),
  );

  it('documents every variable the server and web read', () => {
    for (const name of [
      'NODE_ENV',
      'CORS_ORIGINS',
      'LLM_PROVIDER',
      'JARVISLABS_API_KEY',
      'JARVISLABS_BASE_URL',
      'JARVISLABS_MODEL',
      'GEMINI_API_KEY',
      'GEMINI_MODEL',
      'FIREBASE_PROJECT_ID',
      'FIREBASE_SERVICE_ACCOUNT_B64',
      'FIELD_ENCRYPTION_KEY',
      'HMAC_PEPPER',
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_APP_ID',
      'VITE_FIREBASE_MESSAGING_SENDER_ID',
    ]) {
      expect(variables.has(name), name).toBe(true);
    }
  });

  it('contains no secret-looking values', () => {
    for (const [name, value] of variables) {
      if (/KEY|SECRET|PEPPER|B64|APP_ID|SENDER/.test(name)) expect(value, name).toBe('');
    }
    expect(read('.env.example')).not.toMatch(
      /AIza[0-9A-Za-z_-]{20,}|-----BEGIN|eyJ[A-Za-z0-9_-]{20,}/,
    );
  });

  it('has no default for GEMINI_MODEL', () => {
    expect(variables.get('GEMINI_MODEL')).toBe('');
  });
});
