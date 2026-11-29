# OfferTrust

**A transparent and verified recruitment offer portal.** Desktop-first website, built as a Google PromptWars entry.

> **Synthetic data only.** This is a demonstration. Never enter real personal details, real offer letters or real compensation figures. All sample data in this repository is invented.

## Status

This repository is at **Phase 2.0: walking skeleton**. The foundation is built and tested: sign-in, role claims, a token-verified API, an accessible shell and design system, CI and deploy configuration. **None of the product features exist yet.** The table below says exactly what is planned and what is not.

## The problem

> Build a secure platform where candidates, HR professionals, and companies can upload, verify, and access recruitment offer information. The solution must detect fake or duplicate offer letters, enable consent-based sharing of verified compensation details, and maintain a transparent, accountable ecosystem through fraud reporting and a blacklist mechanism backed by verified evidence.

### Problem statement coverage

Every feature row is **Planned**. Nothing in this table is built yet.

| Problem statement clause                       | Feature                                                    | Where                                           | Test    | Status  |
| ---------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------- | ------- | ------- |
| Upload recruitment offer information           | Offer upload and intake form                               | `/check`, `/company` (placeholders), `src/core` | Planned | Planned |
| Verify offer information                       | Verification of an offer against issuer records and checks | `src/core`, `/company`                          | Planned | Planned |
| Access offer information                       | Role-based access to verified offers                       | `src/server/routes`, `/check`                   | Planned | Planned |
| Detect fake offer letters                      | Rules-first authenticity checks, assistant for explanation | `src/core`, `src/llm`                           | Planned | Planned |
| Detect duplicate offer letters                 | Fingerprinting and duplicate matching                      | `src/core`                                      | Planned | Planned |
| Consent-based sharing of verified compensation | Grant, scope and withdraw consent                          | `/consent`, `src/core`                          | Planned | Planned |
| Fraud reporting                                | Report a suspicious offer with evidence                    | `/check`, `/moderation`                         | Planned | Planned |
| Blacklist backed by verified evidence          | Moderated, evidence-linked public registry                 | `/registry`, `/moderation`                      | Planned | Planned |
| Transparent, accountable ecosystem             | Audit trail and visible decisions                          | `src/server`, `/registry`                       | Planned | Planned |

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
src/core/         Pure domain logic (empty for now). Imports only shared.
src/llm/          LLM provider layer (empty for now). Imports shared and core.
src/server/       Hono app: config, app, middleware, routes, auth
src/web/          React app (Vite)
scripts/          grant-role and local dev wiring
tests/            Mirrors src/ (server, web, shared, core, llm) plus deploy, lint, scripts
docs/             ARCHITECTURE, SECURITY, ADRs
```

Read `docs/ARCHITECTURE.md` for the dependency rules and how they are enforced.

## Free-tier constraints

Firebase Spark (Auth and Firestore only) and Vercel Hobby. No billing account, Cloud Functions, Cloud Run or Cloud Storage anywhere. See `docs/adr/0001-free-tier-stack.md`.
