/**
 * Compile-time exhaustiveness check for `switch` statements and `if` chains over a union.
 * If a new member is added and a branch is missing, the call stops type-checking.
 */
export function assertNever(value: never, context = 'value'): never {
  throw new Error(`Unexpected ${context}: ${JSON.stringify(value)}`);
}
