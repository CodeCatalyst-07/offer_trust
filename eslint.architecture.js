import { builtinModules } from 'node:module';
import boundaries from 'eslint-plugin-boundaries';

// ---------------------------------------------------------------------------
// Architecture rules (see docs/ARCHITECTURE.md):
//
//     shared  <-  core  <-  (llm, server)        web  ->  shared
//
// Only api/ and scripts/dev/ (composition roots) may import server code. tests/ may import
// anything and is not covered. A violation fails `npm run lint`.
//
// This module is imported by eslint.config.js and by tests/lint/boundaries.test.ts, so the test
// exercises exactly the rules that CI enforces.
// ---------------------------------------------------------------------------

const NODE_BUILTINS = [...builtinModules, ...builtinModules.map((m) => `node:${m}`)];

const banned = (names, message) => ({
  paths: names.map((name) => ({ name, message })),
  patterns: names.map((name) => ({ group: [`${name}/*`], message })),
});

const webPackages = ['react', 'react-dom', 'react-router', 'firebase'];
const serverPackages = ['hono', '@hono/node-server', 'firebase-admin'];

const boundaryPolicies = [
  {
    from: { element: { type: 'shared' } },
    disallow: {
      to: { element: { types: ['core', 'llm', 'server', 'web', 'api', 'scripts', 'composition'] } },
    },
    message: 'shared may not import any other layer.',
  },
  {
    from: { element: { type: 'core' } },
    disallow: {
      to: { element: { types: ['llm', 'server', 'web', 'api', 'scripts', 'composition'] } },
    },
    message: 'core may import only shared.',
  },
  {
    from: { element: { type: 'llm' } },
    disallow: { to: { element: { types: ['server', 'web', 'api', 'scripts', 'composition'] } } },
    message: 'llm may import only shared and core.',
  },
  {
    from: { element: { type: 'server' } },
    disallow: { to: { element: { types: ['web', 'api', 'scripts', 'composition'] } } },
    message: 'server may import only shared, core and llm.',
  },
  {
    from: { element: { type: 'web' } },
    disallow: {
      to: { element: { types: ['core', 'llm', 'server', 'api', 'scripts', 'composition'] } },
    },
    message: 'web may import only shared.',
  },
  {
    from: { element: { type: 'scripts' } },
    disallow: {
      to: { element: { types: ['core', 'llm', 'server', 'web', 'api', 'composition'] } },
    },
    message:
      'Standalone scripts may import only shared. Wiring that needs server code belongs in scripts/dev/.',
  },
];

/** Flat-config entries. Spread into eslint.config.js. */
export const architectureConfigs = [
  {
    files: ['src/**/*.{ts,tsx}', 'api/**/*.ts', 'scripts/**/*.ts'],
    plugins: { boundaries },
    settings: {
      // Resolves './x.js' imports to './x.ts' so the plugin can classify the imported file.
      'import/resolver': {
        typescript: {
          project: ['tsconfig.json', 'tsconfig.web.json'],
          alwaysTryTypes: false,
          noWarnOnMultipleProjects: true,
        },
      },
      'boundaries/elements': [
        { type: 'shared', pattern: 'src/shared', partialMatch: false },
        { type: 'core', pattern: 'src/core', partialMatch: false },
        { type: 'llm', pattern: 'src/llm', partialMatch: false },
        { type: 'server', pattern: 'src/server', partialMatch: false },
        { type: 'web', pattern: 'src/web', partialMatch: false },
        { type: 'api', pattern: 'api', partialMatch: false },
        { type: 'composition', pattern: 'scripts/dev', partialMatch: false },
        { type: 'scripts', pattern: 'scripts', partialMatch: false },
      ],
    },
    rules: {
      'boundaries/dependencies': [2, { default: 'allow', policies: boundaryPolicies }],
    },
  },
  {
    files: ['src/shared/**/*.ts', 'src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        banned(
          [...NODE_BUILTINS, ...webPackages, ...serverPackages],
          'This layer must stay free of I/O and framework code.',
        ),
      ],
    },
  },
  {
    files: ['src/llm/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        banned(
          [...NODE_BUILTINS, ...webPackages, ...serverPackages],
          'llm may not use framework packages or Node built-ins.',
        ),
      ],
    },
  },
  {
    files: ['src/server/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        banned(webPackages, 'Server code may not import browser or React packages.'),
      ],
    },
  },
  {
    files: ['src/web/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        (() => {
          const base = banned(
            [...NODE_BUILTINS, ...serverPackages],
            'The web app may not import Node built-ins or server packages.',
          );
          return {
            ...base,
            patterns: [
              ...base.patterns,
              {
                group: ['**/shared/service-account*'],
                message:
                  'service-account.ts is for the server and scripts only. Keep it out of the browser bundle.',
              },
            ],
          };
        })(),
      ],
    },
  },
];
