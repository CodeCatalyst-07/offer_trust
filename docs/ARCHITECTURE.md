# Architecture

Status key: **Done** is built and tested in Phase 2.0. **Planned** is not built yet.

## Layers

```
          shared   <-   core   <-   llm
             ^           ^           ^
             |           |           |
             +--------- server --------+        (server imports shared, core, llm)

          web  ->  shared
          api/index.ts  ->  server
```

| Layer      | Folder         | May import          | Status                                                             |
| ---------- | -------------- | ------------------- | ------------------------------------------------------------------ |
| shared     | `src/shared`   | nothing in the repo | Done: Role, `roleFromClaims`, `Result`, zod schemas                |
| core       | `src/core`     | shared              | Planned: empty on purpose                                          |
| llm        | `src/llm`      | shared, core        | Planned: empty on purpose                                          |
| server     | `src/server`   | shared, core, llm   | Done: config, middleware, auth, two routes                         |
| web        | `src/web`      | shared              | Done: shell, design system, sign-in                                |
| entry      | `api/index.ts` | server              | Done: wraps `createProductionApp`                                  |
| dev wiring | `scripts/dev/` | server              | Done: local API server, the one other place that may import server |
| scripts    | `scripts/*.ts` | shared              | Done: `grant-role`                                                 |
| tests      | `tests/`       | anything            | Done                                                               |

### How the rules are enforced

A violation fails `npm run lint`, locally and in CI.

- `eslint-plugin-boundaries` classifies each folder as an element and lists which elements may not import which (`eslint.architecture.js`).
- `no-restricted-imports` keeps the pure layers pure. `shared` and `core` may not import Node built-ins, React, Hono or Firebase. `llm` may not import frameworks. `server` may not import React. `web` may not import Node built-ins, Hono or `firebase-admin`.
- A server-only module in `shared` (`service-account.ts`) is not exported from the shared barrel and is blocked from the web app, so it never reaches the browser bundle.
- `tests/lint/boundaries.test.ts` lints in-memory snippets with the same rules and asserts that each forbidden import fails and each allowed import passes. A broken rule breaks that test.

## Request flow

1. The browser signs in with Firebase Auth (email and password) and holds an ID token.
2. The web app calls the same-origin API with `Authorization: Bearer <ID token>`. No cookies are read or set.
3. `createApp(deps)` runs, in order: request id, request log, secure headers, no-store, CORS (only if configured), body-size limit, then the route.
4. `authenticate` verifies the token through the `TokenVerifier` port. Production uses the `firebase-admin` adapter, tests use a fake.
5. `roleFromClaims` derives the role. A missing or invalid claim means `candidate`.
6. `requireRole(...)` returns 403 when the role is not allowed.
7. Every failure goes through one error handler that returns `{ error: { code, message, requestId } }` with no stack trace and no provider text.

`createApp` builds the app without any I/O, so tests call `app.request('/api/me', ...)` directly with a fake verifier, a fixed clock and a memory logger.

## Why a rules-first hybrid is planned

**Planned.** The product must tell people why an offer looks fake or duplicated, and those explanations must be trustworthy.

- **Rules first.** Deterministic checks in `src/core` (document structure, issuer consistency, fingerprint matches, compensation sanity ranges) produce a score and named reasons. They are testable, repeatable and explainable. A hiring decision can be audited.
- **LLM second.** A language model in `src/llm` helps with what rules do poorly: reading messy text, summarising findings in plain language, and answering context-aware questions from the person who asked. It receives the rule results as input and can explain or flag, but it does not overwrite a rule outcome.
- **Why not LLM only.** Model output varies between runs, can be wrong with confidence, and is hard to test. A fraud verdict that cannot be reproduced or defended is a liability for the person accused.
- **Why not rules only.** Rules alone cannot read free-form letters or explain themselves helpfully.

The provider is swappable (`mock`, `jarvis`, `gemini`) behind one interface, so tests and offline development use `mock`. See `docs/adr/0003-llm-provider-interface.md`. Nothing calls an LLM in Phase 2.0.

## Web app

- **Design system.** Tokens in `src/web/styles/tokens.css`. Four components exist: Button, TextField, Badge, LiveStatus. Dialog, Table, Panel and Fieldset are reserved for a later phase.
- **Accessibility.** Skip link, landmarks, one h1 per page that receives focus on route change, unique document titles, a persistent live region, visible labels, error summary with links to fields, status never carried by colour alone, 36px minimum targets, reduced-motion support.
- **Client role checks only shape the interface.** The server decides access on every request.
- **Firebase loads lazily.** The shell paints first and the Firebase SDK arrives in its own chunk. Auth uses `initializeAuth` with IndexedDB persistence and no popup or redirect resolver, so no Google script or iframe is needed and the strict CSP holds.
