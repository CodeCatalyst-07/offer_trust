import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { architectureConfigs } from '../../eslint.architecture.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

// Lints in-memory snippets with the same architecture rules that `npm run lint` enforces.
// Type-aware rules are not needed here, so the plain TypeScript parser is enough.
const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser: tseslint.parser } },
    ...architectureConfigs,
  ],
});

async function violations(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => `${m.ruleId ?? 'parse-error'}: ${m.message}`);
}

describe('layer boundaries (shared <- core <- llm/server; web -> shared)', () => {
  it.each([
    ['core importing server', 'src/core/fixture.ts', "import '../server/app.js';"],
    ['core importing llm', 'src/core/fixture.ts', "import '../llm/index.js';"],
    ['shared importing core', 'src/shared/fixture.ts', "import '../core/index.js';"],
    ['llm importing server', 'src/llm/fixture.ts', "import '../server/app.js';"],
    ['server importing the api entry', 'src/server/fixture.ts', "import '../../api/index.js';"],
    ['standalone scripts importing server', 'scripts/fixture.ts', "import '../src/server/app.js';"],
    ['standalone scripts importing core', 'scripts/fixture.ts', "import '../src/core/index.js';"],
  ])('fails lint for %s', async (_label, file, code) => {
    const found = await violations(file, code);
    expect(found.some((v) => v.startsWith('boundaries/dependencies'))).toBe(true);
  });

  it.each([
    ['core importing shared', 'src/core/fixture.ts', "import '../shared/index.js';"],
    ['llm importing core', 'src/llm/fixture.ts', "import '../core/index.js';"],
    ['llm importing shared', 'src/llm/fixture.ts', "import '../shared/index.js';"],
    ['server importing shared', 'src/server/fixture.ts', "import '../shared/index.js';"],
    ['server importing core', 'src/server/fixture.ts', "import '../core/index.js';"],
    ['server importing llm', 'src/server/fixture.ts', "import '../llm/index.js';"],
    ['the api entry importing server', 'api/fixture.ts', "import '../src/server/main.js';"],
    [
      'the dev composition root importing server',
      'scripts/dev/fixture.ts',
      "import '../../src/server/main.js';",
    ],
    [
      'standalone scripts importing shared',
      'scripts/fixture.ts',
      "import '../src/shared/index.js';",
    ],
  ])('allows %s', async (_label, file, code) => {
    expect(await violations(file, code)).toEqual([]);
  });
});

describe('core purity (no clock, randomness, environment or network)', () => {
  it.each([
    ['Date.now', 'export const x = Date.now();'],
    ['new Date() without an argument', 'export const x = new Date();'],
    ['Date() called as a function', 'export const x = Date();'],
    ['Date.parse', "export const x = Date.parse('2026-01-01');"],
    ['Math.random', 'export const x = Math.random();'],
    ['process.env', 'export const x = process.env.HOME;'],
    ['fetch', "export const x = fetch('https://example.com');"],
    ['performance.now', 'export const x = performance.now();'],
    ['the crypto global', 'export const x = crypto.getRandomValues(new Uint8Array(1));'],
    ['globalThis.process', 'export const x = globalThis.process;'],
  ])('fails lint for %s in core', async (_label, code) => {
    const found = await violations('src/core/fixture.ts', code);
    expect(found.length).toBeGreaterThan(0);
  });

  it.each([
    ['new Date(0) with an explicit argument', 'export const x = new Date(0);'],
    ['Date.UTC', 'export const x = Date.UTC(2026, 0, 1);'],
    ['an injected clock', 'export const f = (now: number) => now + 1;'],
  ])('allows %s in core', async (_label, code) => {
    expect(await violations('src/core/fixture.ts', code)).toEqual([]);
  });

  it('does not apply the clock rules outside core', async () => {
    expect(await violations('src/server/fixture.ts', 'export const x = Date.now();')).toEqual([]);
  });

  it('allows node:crypto only in src/core/hash.ts', async () => {
    const code = "import { createHash } from 'node:crypto';\nexport const x = createHash;";
    expect(await violations('src/core/hash.ts', code)).toEqual([]);
    const elsewhere = await violations('src/core/other.ts', code);
    expect(elsewhere.some((v) => v.startsWith('no-restricted-imports'))).toBe(true);
  });

  it('still bans other Node built-ins in src/core/hash.ts', async () => {
    const code = "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;";
    const found = await violations('src/core/hash.ts', code);
    expect(found.some((v) => v.startsWith('no-restricted-imports'))).toBe(true);
  });
});

describe('layer purity (banned packages)', () => {
  it.each([
    [
      'shared importing hono',
      'src/shared/fixture.ts',
      "import { Hono } from 'hono';\nexport const x = Hono;",
    ],
    [
      'shared importing a hono subpath',
      'src/shared/fixture.ts',
      "import { cors } from 'hono/cors';\nexport const x = cors;",
    ],
    [
      'shared importing a Node built-in',
      'src/shared/fixture.ts',
      "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;",
    ],
    [
      'shared importing an unprefixed built-in',
      'src/shared/fixture.ts',
      "import { join } from 'path';\nexport const x = join;",
    ],
    [
      'shared importing react',
      'src/shared/fixture.ts',
      "import { useState } from 'react';\nexport const x = useState;",
    ],
    [
      'core importing firebase-admin',
      'src/core/fixture.ts',
      "import { getAuth } from 'firebase-admin/auth';\nexport const x = getAuth;",
    ],
    [
      'llm importing hono',
      'src/llm/fixture.ts',
      "import { Hono } from 'hono';\nexport const x = Hono;",
    ],
    [
      'server importing react',
      'src/server/fixture.ts',
      "import { useState } from 'react';\nexport const x = useState;",
    ],
    [
      'server importing the Firebase client SDK',
      'src/server/fixture.ts',
      "import { getAuth } from 'firebase/auth';\nexport const x = getAuth;",
    ],
    [
      'web importing firebase-admin',
      'src/web/fixture.ts',
      "import { getAuth } from 'firebase-admin/auth';\nexport const x = getAuth;",
    ],
    [
      'web importing hono',
      'src/web/fixture.ts',
      "import { Hono } from 'hono';\nexport const x = Hono;",
    ],
    [
      'web importing the server-only service-account module',
      'src/web/fixture.ts',
      "import { decodeServiceAccount } from '../shared/service-account.js';\nexport const x = decodeServiceAccount;",
    ],
    [
      'web importing a Node built-in',
      'src/web/fixture.ts',
      "import { join } from 'node:path';\nexport const x = join;",
    ],
  ])('fails lint for %s', async (_label, file, code) => {
    const found = await violations(file, code);
    expect(found.some((v) => v.startsWith('no-restricted-imports'))).toBe(true);
  });

  it.each([
    ['shared using zod', 'src/shared/fixture.ts', "import { z } from 'zod';\nexport const x = z;"],
    [
      'server using hono',
      'src/server/fixture.ts',
      "import { Hono } from 'hono';\nexport const x = Hono;",
    ],
    [
      'server using firebase-admin',
      'src/server/fixture.ts',
      "import { getAuth } from 'firebase-admin/auth';\nexport const x = getAuth;",
    ],
    [
      'web using firebase',
      'src/web/fixture.ts',
      "import { getAuth } from 'firebase/auth';\nexport const x = getAuth;",
    ],
    [
      'web using react',
      'src/web/fixture.ts',
      "import { useState } from 'react';\nexport const x = useState;",
    ],
  ])('allows %s', async (_label, file, code) => {
    expect(await violations(file, code)).toEqual([]);
  });
});
