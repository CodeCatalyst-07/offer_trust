# src/core

Pure domain logic: rules, scoring, normalisation, duplicate detection. Planned for later phases.

- Imports only `src/shared`. No I/O, no framework, no clock or randomness (inject them).
- Enforced by ESLint (`boundaries/dependencies` and `no-restricted-imports`). A violation fails `npm run lint`.
- Empty in Phase 2.0 by design.
