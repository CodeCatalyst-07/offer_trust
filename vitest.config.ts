import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}', 'scripts/lib/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        // Composition roots and empty layers: wiring only, exercised by deploy checks.
        'src/web/main.tsx',
        'src/server/main.ts',
        'src/llm/index.ts',
      ],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 75,
        // The pure domain core carries the product's correctness, so it is held to a higher bar.
        'src/core/**': { statements: 90, branches: 90 },
        'src/llm/**': { statements: 90, branches: 90 },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['tests/web/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/web/setup.ts'],
          css: true,
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/web/**'],
          setupFiles: ['tests/setup-no-network.ts'],
        },
      },
    ],
  },
});
