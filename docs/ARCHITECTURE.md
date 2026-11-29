# Architecture

Status key: **Done** is built and tested. **In progress** is built and tested but not used by any route or screen yet. **Planned** is not built yet.

## Layers

```
          shared   <-   core   <-   llm
             ^           ^           ^
             |           |           |
             +--------- server --------+        (server imports shared, core, llm)

          web  ->  shared
          api/index.ts  ->  server
```

| Layer      | Folder         | May import          | Status                                                                 |
| ---------- | -------------- | ------------------- | ---------------------------------------------------------------------- |
| shared     | `src/shared`   | nothing in the repo | Done: Role, `roleFromClaims`, `Result`, zod schemas (offers, consent, cases, audit, identifiers) |
| core       | `src/core`     | shared              | Done: offer check engine (2.1a + C1-C6), identifiers/peppers/redaction, consent, cases, audit chain |
| llm        | `src/llm`      | shared, core        | Done: provider adapters (Jarvis, Gemini, Fake, Fallback), grounded field extraction, validated report explanations, LRU caching |
| server     | `src/server`   | shared, core, llm   | Done: config, middleware, auth, two routes                             |
| web        | `src/web`      | shared              | Done: shell, design system, sign-in                                    |
| entry      | `api/index.ts` | server              | Done: wraps `createProductionApp`                                      |
| dev wiring | `scripts/dev/` | server              | Done: local API server, the one other place that may import server     |
| scripts    | `scripts/*.ts` | shared              | Done: `grant-role`                                                     |
| tests      | `tests/`       | anything            | Done                                                                   |

### How the rules are enforced

A violation fails `npm run lint`, locally and in CI.

- `eslint-plugin-boundaries` classifies each folder as an element and lists which elements may not import which (`eslint.architecture.js`).
- `no-restricted-imports` keeps the pure layers pure. `shared` and `core` may not import Node built-ins, React, Hono or Firebase. `llm` may not import frameworks. `server` may not import React. `web` may not import Node built-ins, Hono or `firebase-admin`.
- `src/core` is also pure in time and chance. Lint blocks `Date.now`, `Date.parse`, `new Date()` without an argument, `Math.random`, `process`, `fetch`, `performance`, `crypto` and `Intl`. Time comes from an injected `now` and randomness from an injected `RandomSource`. The one exception is `src/core/hash.ts`, which may import `node:crypto` (ADR 0005).
- A server-only module in `shared` (`service-account.ts`) is not exported from the shared barrel and is blocked from the web app, so it never reaches the browser bundle.
- **Timing tests are not part of `npm run check`.** A test that asserts how many milliseconds a function takes depends on the machine, so it can fail for reasons that are not bugs. `npm run check` and CI keep the structural guarantees against slow input: the safe-regex static check on every ruleset pattern (no unbounded or nested repeats, no back-references, no look-around), the input-size caps, and runs of every rule on 100,000-character adversarial inputs that must finish. The wall-clock bounds live in `tests/perf/` and run with `npm run test:perf`, with generous limits. Run it before a release or after touching a rule, a pattern or the text pipeline.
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

## Offer check engine (`src/core`)

**In progress.** `analyzeOffer(input, deps)` explains risk signals in an offer letter and verifies it against issuer records. It is pure: the same input and deps always give the same result, and it does no I/O. The caller passes in everything it needs (the issuer record, registered templates, known documents, blacklisted identifiers, verified domains, the time and a secret for keyed hashes), so nothing in core looks anything up.

```mermaid
flowchart TD
  A[AnalyzeInput + deps] --> B[normalizeText: cap 50k, NFKC, strip hidden chars]
  B --> C[verify: issuer record, templates, sender domain]
  C --> D[duplicates: exact / near / kit / reuse]
  B --> E[rules x10: ctx -> Flag list]
  C --> E
  D --> F[duplicate flags unless issuer is trusted]
  E --> G[validate LLM flags: quote must exist verbatim]
  F --> G
  G --> H[score: 1 - product of 1 - weight, LLM capped 0.10 / 0.25]
  H --> I{hard stop?}
  I -- issuer mismatch, or blacklist hit + payment demand --> J[band = critical]
  I -- no --> K[band from score: low / medium / high / critical]
  J --> L[next action table: role x verification x band x context]
  K --> L
  L --> M[AnalysisResult: flags, score, band, hardStops, verification, duplicates, action]
```

| Folder                 | What it does                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `text/`                | Normalizes text, hashes it, builds a skeleton (names, dates, amounts replaced), verifies quotes     |
| `similarity/`          | Word 5-shingles and a 128-permutation MinHash for near-duplicate matching                           |
| `issuer-code/`         | Codes that survive paper and scans: no 0/O/1/I/L, grouped, with a check character                   |
| `net/`                 | Reads hosts with the platform URL parser and tldts, decodes punycode, finds look-alike domains      |
| `verification/`        | Compares the letter with the issuer's record or a registered template                               |
| `duplicates/`          | Summaries of known letters, duplicate findings, and flags that never count against a trusted issuer |
| `ruleset/`             | The versioned data: weights, keyword lists in English and Hindi, wording, and a safe-regex checker  |
| `rules/`               | The ten rules, each `(ctx) => Flag[]`, registered in one list                                       |
| `scoring/`, `actions/` | Score and band, model-flag checks, and the next-best-action table                                   |
| `identifiers`, `keyed-hash`, `redact` | Entity normalization, versioned HMAC pepper rotation, masking, and PII/credential redaction |
| `consent/`             | Purpose-to-field policy, pure consent state machine, default-deny access evaluation, and granularity |
| `cases/`               | Report & blacklist 12-state machine, four-eyes moderation, appeals, public whitelist, and `docs/CASE-STATES.md` |
| `audit/`               | Deterministic `canonicalJson`, per-stream SHA-256 hash chain, `verifyChain`, and checkpoints         |

Why the engine is built this way, and what its calibration does and does not show, is in `docs/adr/0004-explainable-scoring.md`. Every rule, weight and false-positive note is in `docs/RULES.md`, which is generated from the ruleset.

## LLM layer (`src/llm`)

**Done (Phase 2.2).** Provides safe field extraction and report explanations without allowing model outputs to override deterministic rules or invent facts.
- **Provider-neutral:** `LlmProvider` interface with adapters for Jarvis Labs (`gemma-4-31b-it`), Google AI Studio Gemini (`gemini-2.5-flash`), `FakeProvider` (testing), and `FallbackProvider`.
- **Untrusted data delimiter:** Input letters are wrapped in `<<<LETTER>>> ... <<<END_LETTER>>>` with instructions to ignore embedded directives.
- **Grounding check:** Extracted strings and numbers are verified against letter tokens (including Indian currency notations `LPA`, `Lakhs`, `Cr`). Ungrounded fields are dropped.
- **Deterministic validator:** Explanations are verified to ensure every flagId is known, no new numbers/domains exist, no instructions to pay or share data are present, and banned verdict wording about the document is strictly absent (falling back to deterministic template copy on any failure).
- **In-memory cache:** 100-entry LRU cache with 10-minute TTL keyed by SHA-256 of redacted input and prompt version.


## Decisions for later phases

- **`KnownDocumentSummary` is stored hash-only (see Phase 2.3):** Firestore collection `knownDocs/{digest}` persists only hashes, MinHash signature, skeleton hash, keyed contact-identifier digests with `kid`, coarse first-seen date, and a capped list of pseudonymous candidate hashes — never raw letter text or raw identifiers.
- **Pepper rotation procedure:** Documented in `docs/OPERATIONS.md` (`HASH_PEPPERS` and `HASH_PEPPER_ACTIVE_KID`). Lookups query all active/retained `kid`s via `lookupDigests`; retiring an unmigrated `kid` fails loudly with `pepper_retired`.

## Why a rules-first hybrid

- **Rules first.** Deterministic checks in `src/core` produce a score and named reasons. They are testable, repeatable and explainable. A hiring decision can be audited.
- **LLM second.** **Planned.** A language model in `src/llm` helps with what rules do poorly: reading messy text into fields, and wording explanations. It receives the rule results as input and can explain or add small flags, but it does not overwrite a rule outcome. The engine already accepts model flags, checks that each quote exists in the letter, caps their weight and never lets them cause a hard stop.
- **Why not LLM only.** Model output varies between runs, can be wrong with confidence, and is hard to test. A risk result that cannot be reproduced or defended is a liability for the person accused.
- **Why not rules only.** Rules alone cannot read free-form letters or explain themselves helpfully.

The provider is swappable (`mock`, `jarvis`, `gemini`) behind one interface, so tests and offline development use `mock`. See `docs/adr/0003-llm-provider-interface.md`. Nothing calls an LLM yet.

## Web app

- **Design system.** Tokens in `src/web/styles/tokens.css`. Four components exist: Button, TextField, Badge, LiveStatus. Dialog, Table, Panel and Fieldset are reserved for a later phase.
- **Accessibility.** Skip link, landmarks, one h1 per page that receives focus on route change, unique document titles, a persistent live region, visible labels, error summary with links to fields, status never carried by colour alone, 36px minimum targets, reduced-motion support.
- **Client role checks only shape the interface.** The server decides access on every request.
- **Firebase loads lazily.** The shell paints first and the Firebase SDK arrives in its own chunk. Auth uses `initializeAuth` with IndexedDB persistence and no popup or redirect resolver, so no Google script or iframe is needed and the strict CSP holds.
