import { configureAxe } from 'vitest-axe';

/**
 * axe configured for jsdom. jsdom has no layout or canvas, so axe's colour-contrast rule cannot
 * run there. Contrast is checked from the design tokens in tokens.test.ts instead.
 */
export const axe = configureAxe({
  rules: { 'color-contrast': { enabled: false } },
});
