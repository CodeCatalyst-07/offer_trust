# Phase 2.2 report

## Summary
Phase 2.2 implemented the provider-neutral AI layer (`src/llm`) for OfferTrust. The layer provides structured offer-letter field extraction with schema validation and strict letter grounding (dropping hallucinated fields to prevent false Mismatch outcomes), and deterministic, compliant explanation generation for verification reports with template fallback. All LLM calls respect strict per-call timeouts (25s budget) within platform runtime limits, cache responses via a SHA-256 keyed LRU cache, scrub secrets, and log privacy-safe telemetry without leaking letter text.

## What was built
- **Core LLM Types & Error Model:** [types.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/types.ts) with `LlmProvider`, `LlmRequest`, `LlmResponse`, `LlmError`, `scrubSecrets`, and extraction/explanation interfaces.
- **Provider Adapters:**
  - [fake.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/adapters/fake.ts): Mock provider supporting response queues, custom handlers, and abort signals.
  - [jarvis.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/adapters/jarvis.ts): Jarvis Labs adapter (`gemma-4-31b-it`, `chat_template_kwargs: { enable_thinking: false }`, no `response_format`, Bearer auth).
  - [gemini.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/adapters/gemini.ts): Google AI Studio REST adapter (`gemini-2.5-flash`, `x-goog-api-key` header, `responseMimeType: "application/json"`).
  - [fallback.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/adapters/fallback.ts): Cascading provider falling back only on transient failures (`rate_limited`, `upstream`, `network`).
- **Provider Factory & Cache:** [factory.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/factory.ts) with provider selection; [cache.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/cache.ts) with SHA-256 keyed in-memory LRU cache (100 entries, 10-minute TTL).
- **Prompt Engineering & Defenses:** [prompts.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/prompts.ts) with strict system instructions and `<<<LETTER>>> ... <<<END_LETTER>>>` framing to isolate user letters from instructions.
- **JSON Parsing & Repair:** [json-repair.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/json-repair.ts) extracting balanced JSON objects with Zod schema validation.
- **Strict Grounding Engine:** [grounding.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/grounding.ts) checking strings (diacritic- and whitespace-agnostic), dates (ISO, DD/MM/YYYY, named months), and numbers (currency words, lakhs, crores, LPA) against letter text.
- **Pipelines:**
  - [extract.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/extract.ts): Redaction, 2-attempt extraction repair loop, grounding filter, telemetry, and caching.
  - [explain.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/explain.ts): AI explanation with deterministic validation (no banned document verdict words `fake`/`forged`/`fraudulent`, length caps, flag ID checks, payment/credential protection) and deterministic template fallback [generateTemplateExplanation].
- **Telemetry & Exports:** [telemetry.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/telemetry.ts) recording latency, tokens, error kinds, and status without text; [index.ts](file:///Users/arnav/Desktop/OfferTrust/src/llm/index.ts) re-exporting the layer.
- **Developer Tools & Tests:** [scripts/dev/llm-smoke.ts](file:///Users/arnav/Desktop/OfferTrust/scripts/dev/llm-smoke.ts), `"llm:smoke"` in [package.json](file:///Users/arnav/Desktop/OfferTrust/package.json), and 8 test suites in `tests/llm/` (cache, telemetry, prompts, grounding, providers, extract, explain, adversarial injection).
- **Documentation & ADR:** [0012-llm-layer-and-runtime-limits.md](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0012-llm-layer-and-runtime-limits.md), updated [ARCHITECTURE.md](file:///Users/arnav/Desktop/OfferTrust/docs/ARCHITECTURE.md), and [MANUAL-STEPS.md](file:///Users/arnav/Desktop/OfferTrust/docs/MANUAL-STEPS.md).

## Runtime limits & Gemini model specifications
- **Vercel Runtime Limits:**
  - Fluid Compute default & maximum function duration: **300s** (5 minutes).
  - Platform reverse proxy timeout: **120s** (2 minutes).
  - Per-call timeout budget: **25s** per LLM call enforced via `AbortController` (sequential extract + explain takes at most ~50s, comfortably under 120s).
- **Google AI Studio Gemini Specification:**
  - Model: `gemini-2.5-flash`
  - Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`
  - Authentication: `x-goog-api-key` header (redacted in telemetry and errors via `scrubSecrets`).
  - Structured output: `generationConfig: { responseMimeType: "application/json" }`.

## Commands run and results
- `npm run check`: passed — `eslint . --max-warnings 0`, `tsc -p tsconfig.json && tsc -p tsconfig.web.json`, `60` test files / `1426` tests passed, Vite build `83ms`.
- `npm run test:coverage`: passed — `All files`: `97.63%` stmts, `92.58%` branches. Scoped metrics:
  - `src/llm`: `97.05%` stmts, `91.16%` branches (both >= 90%).
  - `src/llm/adapters`: `94.73%` stmts, `93.75%` branches.
  - `src/core`: `97.79%` stmts, `93.41%` branches.
- `npm run test:perf`: passed — `33/33` performance and adversarial regex tests passed in `1.32s`.
- `npm audit --audit-level=high`: passed — `found 0 vulnerabilities`.
- `git status --short`: clean working directory (untracked files strictly limited to Phase 2.2 additions, `.kiro/`, and untracked docs).

## Targets table
| Target | Status | Observed Result |
| --- | --- | --- |
| Provider-neutral abstraction & adapters | met | `FakeProvider`, `JarvisProvider`, `GeminiProvider`, `FallbackProvider` implemented |
| Field extraction & grounding check | met | Hallucinated fields stripped, Zod validated, 1 repair attempt max |
| Report explanation & validator | met | Calm tone enforced, zero banned words (`fake`/`forged`/`fraudulent`), flag IDs matched |
| Runtime timeout & proxy budget | met | 25s per-call timeout budget well within Vercel 120s proxy limit |
| Coverage `src/llm` stmts & branches >= 90% | met | `97.05%` stmts, `91.16%` branches |
| Coverage `src/core` stmts & branches >= 90% | met | `97.79%` stmts, `93.41%` branches |
| Zero network during test check | met | Enforced globally via `tests/setup-no-network.ts` |
| Zero high/critical vulnerabilities | met | `npm audit --audit-level=high` reports 0 vulnerabilities |

## Deviations from the plan
None. The implementation follows the Phase 2.2 specifications exactly as planned.

## Decisions I made without asking
- Permitted protective guidance negation cues (e.g., "Do not send any payment" or "Never share passwords") in `validateExplanation`, while rejecting any directive telling the user to send funds or provide credentials.
- Configured a 100-entry in-memory LRU cache with a 10-minute TTL keyed on SHA-256 of normalized text + prompt version + provider ID to minimize redundant LLM latency and cost.
- Redacted sensitive PII patterns before passing text to the LLM extraction prompt, while grounding against the original document text.

## Risks and weaknesses I know about
- LLM outputs can vary across models; strict grounding ensures unverified fields are omitted, but real-world candidate documents with unusual layouts may require fine-tuning or prompt iteration.
- In-memory cache is local to each serverless instance; cross-instance caching would require a shared Redis/Upstash cache if traffic scales up.

## Pending user steps
1. Review the Phase 2.2 report and changes.
2. If desired, configure live API keys (`JARVIS_API_KEY` / `GEMINI_API_KEY`) in `.env.local` and run `npm run llm:smoke` to test live inference against local fixtures.
3. Commit Phase 2.2 changes to `main`.
