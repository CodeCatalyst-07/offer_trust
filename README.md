# OfferTrust

**A transparent and verified recruitment offer portal.** Desktop-first website, built as a Google PromptWars entry.

> **Synthetic data only.** This is a demonstration. Never enter real personal details, real offer letters or real compensation figures. All sample data in this repository is invented.

## Status

This repository is at **Phase 2.1a: offer check engine**, on top of the Phase 2.0 foundation (sign-in, role claims, a token-verified API, an accessible shell and design system, CI and deploy configuration).

The new part is a pure engine in `src/core` that **explains risk signals in an offer letter and verifies it against issuer records**. It has no routes and no screens yet, so **no product feature can be used from the website**. The table below says exactly what is in progress and what is only planned.

## The problem

> Build a secure platform where candidates, HR professionals, and companies can upload, verify, and access recruitment offer information. The solution must detect fake or duplicate offer letters, enable consent-based sharing of verified compensation details, and maintain a transparent, accountable ecosystem through fraud reporting and a blacklist mechanism backed by verified evidence.

### Problem statement coverage

Rows marked **In progress** have a tested engine in `src/core` but no route or screen. Rows marked **Planned** are not built.

| Problem statement clause                       | Feature                                                                               | Where                                                 | Test                              | Status      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------- | ----------- |
| Upload recruitment offer information           | Offer upload and intake form                                                          | `/check`, `/company` (placeholders), `src/core`       | Planned                           | Planned     |
| Verify offer information                       | Verifies a letter against the issuer's record and registered templates                | `src/core/verification`, `src/core/issuer-code`       | `tests/core/verification.test.ts` | In progress |
| Access offer information                       | Role-based access to verified offers                                                  | `src/server/routes`, `/check`                         | Planned                           | Planned     |
| Detect fake offer letters                      | Explains risk signals with quotes from the letter (rules first, a model only phrases) | `src/core/rules`, `src/core/scoring`, `docs/RULES.md` | `tests/core/fixtures.test.ts`     | In progress |
| Detect duplicate offer letters                 | Fingerprints, near-duplicate matching and template-kit findings                       | `src/core/duplicates`, `src/core/similarity`          | `tests/core/duplicates.test.ts`   | In progress |
| Consent-based sharing of verified compensation | Grant, scope and withdraw consent                                                     | `/consent`, `src/core`                                | Planned                           | Planned     |
| Fraud reporting                                | Report a suspicious offer with evidence                                               | `/check`, `/moderation`                               | Planned                           | Planned     |
| Blacklist backed by verified evidence          | Moderated, evidence-linked public registry                                            | `/registry`, `/moderation`                            | Planned                           | Planned     |
| Transparent, accountable ecosystem             | Audit trail and visible decisions                                                     | `src/server`, `/registry`                             | Planned                           | Planned     |

### In progress in Phase 2.1a (engine only, no routes or screens)

| Built                                                       | Where                                  | Test                                                       |
| ----------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------- |
| Ten rules, a versioned ruleset and plain-language wording   | `src/core/rules`, `src/core/ruleset`   | `tests/core/rules-*.test.ts`, `tests/core/ruleset.test.ts` |
| Score, bands, hard stops and a next-best-action table       | `src/core/scoring`, `src/core/actions` | `tests/core/scoring.test.ts`, `tests/core/actions.test.ts` |
| 86 synthetic letters, golden tests and a calibration report | `fixtures/`, `scripts/`                | `tests/core/fixtures.test.ts`                              |
| Rules document generated from the data                      | `docs/RULES.md`                        | `tests/core/rules-doc.test.ts`                             |

Calibration on synthetic data shows that the rules are consistent with themselves. It does not show how accurate they are on real letters. **All the letters are synthetic and were written by the same author, so the calibration numbers show internal consistency, not real-world accuracy.** See `docs/RULES.md`, `docs/OUTCOMES.md` and `docs/adr/0004-explainable-scoring.md`.

### Done in Phase 2.0 (foundation only)

| Done                                                     | Where                                         | Test                                 |
| -------------------------------------------------------- | --------------------------------------------- | ------------------------------------ |
| Email and password sign-in with Firebase Auth            | `src/web/pages/SignInPage.tsx`, `src/web/lib` | `tests/web/signin.test.tsx`          |
| Roles as custom claims, safe default to `candidate`      | `src/shared/role.ts`                          | `tests/shared/role.test.ts`          |
| `scripts/grant-role.ts` (admin-only role assignment)     | `scripts/`                                    | `tests/scripts/grant-role.test.ts`   |
| Token-verified API: `/api/healthz`, `/api/me`, role gate | `src/server`                                  | `tests/server/*.test.ts`             |
| Validated configuration that fails fast                  | `src/server/config.ts`                        | `tests/server/config.test.ts`        |
| Enforced layer boundaries                                | `eslint.architecture.js`                      | `tests/lint/boundaries.test.ts`      |
| Accessible shell and four components                     | `src/web`                                     | `tests/web/*.test.tsx`               |
| Strict CSP and deploy config                             | `vercel.json`                                 | `tests/deploy/deploy-config.test.ts` |

## Roles

| Role        | How it is granted                                      | Purpose                                  |
| ----------- | ------------------------------------------------------ | ---------------------------------------- |
| `candidate` | Default. A missing or invalid claim means `candidate`. | Check offers, control consent.           |
| `hr`        | Admin script only                                      | Publish and verify offers for a company. |
| `company`   | Admin script only                                      | Company-level view and verification.     |
| `moderator` | Admin script only                                      | Review fraud reports and evidence.       |

Nobody can give themselves a role. See `docs/SECURITY.md`.

## Quickstart

Requirements: Node 26 (see `.nvmrc`), npm, a Firebase project on the free Spark plan with the Email/Password sign-in provider enabled.

```bash
# 1. Install
nvm use            # or any way of getting the Node version in .nvmrc
npm ci

# 2. Configure (never commit .env.local)
cp .env.example .env.local
#    Fill in FIREBASE_PROJECT_ID, FIREBASE_SERVICE_ACCOUNT_B64 and the VITE_FIREBASE_* values.
#    Encode a service account key without printing it:
#    base64 -i /path/to/key.json | tr -d '\n'

# 3. Run the web app (port 5173) and the API (port 3001) together
npm run dev

# 4. Test and check
npm test                 # unit and component tests
npm run test:coverage    # with coverage thresholds
npm run check            # lint + typecheck + test + build, same as CI
npm run secrets:scan     # local gitleaks scan (brew install gitleaks)
npm run calibrate        # per-rule precision and recall, and headline numbers with 95% Wilson intervals (add -- --tuning to skip held-out)
npm run test:perf        # wall-clock timing tests; not part of `npm run check`
npm run docs:outcomes    # regenerate docs/OUTCOMES.md
npm run fixtures         # regenerate fixtures/ from scripts/lib/fixtures (deterministic)
npm run docs:rules       # regenerate docs/RULES.md from the ruleset

# 5. Give an account a role (admin only). The user must then refresh their session.
npm run grant-role -- someone@example.com moderator
```

### Deploy to Vercel (Hobby)

1. Import the repository in Vercel. The Vite preset is detected, and `vercel.json` sets the build, the `/api/*` rewrite and the security headers.
2. Add these environment variables in the Vercel dashboard (never in the repository): every variable from `.env.example` that you use, including `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_B64` and the `VITE_FIREBASE_*` values.
3. In the Firebase console, add the Vercel domain under Authentication, Settings, Authorized domains.
4. After the first deploy, confirm the API function: `curl https://<your-domain>/api/healthz` should return `{"status":"ok",...}`.

Web and API share one origin, so there is no CORS to configure and no cookies are used.

## Project layout

```
api/index.ts      Vercel entry only (wraps the server app)
src/shared/       zod schemas, Role, Result helper. No I/O.
src/core/         Offer check engine: pure and deterministic. Imports only shared (and tldts).
src/llm/          LLM provider layer (empty for now). Imports shared and core.
src/server/       Hono app: config, app, middleware, routes, auth
src/web/          React app (Vite)
scripts/          grant-role and local dev wiring
tests/            Mirrors src/ (server, web, shared, core, llm) plus deploy, lint, scripts
fixtures/         86 synthetic letters and their labels (reserved domains only)
docs/             ARCHITECTURE, SECURITY, RULES (generated), ADRs
```

Read `docs/ARCHITECTURE.md` for the dependency rules and how they are enforced.

## Free-tier constraints

Firebase Spark (Auth and Firestore only) and Vercel Hobby. No billing account, Cloud Functions, Cloud Run or Cloud Storage anywhere. See `docs/adr/0001-free-tier-stack.md`.
