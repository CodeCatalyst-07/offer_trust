# 0001. Free-tier stack

Status: Accepted

## Context

The project must run with no billing account. Services must be on free plans with no card on file, so nothing can start charging by surprise.

## Decision

- **Firebase Spark**: Authentication and Firestore only. No Cloud Functions, Cloud Run, Cloud Storage or any other paid product.
- **Vercel Hobby**: serves the Vite single-page app and one Vercel Function at `api/index.ts` on the same origin. No Vercel Services.
- **Node 26** (`.nvmrc`, `engines.node: 26.x`, and CI reads `.nvmrc`). Node 26 became LTS on 2026-10-28 and Vercel lists 26.x as supported. Checked on 2026-11-29.
- **Hono** for the API. It runs on web-standard `Request` and `Response`, so tests call `app.request()` with no server.

### Vercel function entry

Vercel's Node runtime documents a web-standard export for `api/` files: `export default { fetch(request) { ... } }`. `api/index.ts` exports `{ fetch: app.fetch }`. Hono's own zero-config Vercel guide covers backend-only projects, and its frontend plus backend path is Vercel Services, which this project does not use. So `vercel.json` rewrites `/api/(.*)` to the `/api` function and everything else to `/index.html`. The rewrite keeps the original URL, so Hono routes `/api/healthz` itself.

**Not yet verified on a real Hobby deploy.** Local calls to the exported handler work. If the function approach fails on Hobby, stop and report rather than switch approaches.

## Consequences

- Same origin: no CORS, no cookies, simpler CSP.
- Cold starts and Hobby limits apply. Heavy work (LLM calls, document processing) must fit those limits or move to a later design.
- Firestore on Spark has daily quotas. Fine for a demonstration.
