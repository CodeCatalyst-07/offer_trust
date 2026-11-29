import type { AxeMatchers } from 'vitest-axe/matchers';

// vitest-axe ships typings for the old global `Vi` namespace. Modern Vitest needs a module
// augmentation, so `expect(await axe(el)).toHaveNoViolations()` type-checks.
declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
  interface Assertion<T = any> extends AxeMatchers {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AsymmetricMatchersContaining extends AxeMatchers {}
}
