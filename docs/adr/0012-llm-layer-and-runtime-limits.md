# 0012. LLM layer, provider adapters, grounding, and runtime limits

Status: Accepted

## Context

OfferTrust utilizes large language models solely for field extraction and plain-language explanation generation, while deterministic rules decide risk scores and verification outcomes. To prevent hallucinations from corrupting verification decisions, avoid leaking API keys, and operate cleanly within free-tier serverless limits, the LLM layer requires strict boundaries, grounding validators, and robust timeout budgets.

## Decisions

1. **Provider Adapters & Interface (`src/llm/`):**
   - Single unified interface: `LlmProvider.complete(req, { signal }) -> Promise<Result<LlmResponse, LlmError>>`.
   - **JarvisProvider:** Targets Jarvis Labs OpenAI-compatible endpoint at `https://models.jarvislabs.net/v1/chat/completions` using model `gemma-4-31b-it`. Explicitly passes `chat_template_kwargs: { enable_thinking: false }` to disable thinking tokens and avoids sending `response_format` (requesting JSON format in the prompt).
   - **GeminiProvider:** Targets Google AI Studio REST endpoint `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` with default free-tier model `gemini-2.5-flash` (or `GEMINI_MODEL`). Authenticates via header `x-goog-api-key` and enforces JSON via `generationConfig.responseMimeType = "application/json"`.
   - **FakeProvider:** Deterministic test adapter supporting queued responses and custom handlers.
   - **FallbackProvider:** Cascades on transient errors (`rate_limited`, `upstream`, `network`), but strictly halts without fallback on `auth`, `blocked`, or `invalid_output`.
   - **Secret Scrubbing:** All API keys and tokens are scrubbed from error messages (`scrubSecrets`) and never logged.

2. **Serverless Limits and Timeouts:**
   - *Vercel Hobby Plan Limits (Source: https://vercel.com/docs/functions/runtimes#maxduration):*
     - Fluid compute maximum function duration: 300 seconds (5 minutes).
     - Platform proxy request timeout: 120 seconds.
   - *Application Timeouts:*
     - Per-call timeout budget: 25 seconds (`timeoutMs: 25000`) with `AbortController` and `AbortSignal`.
     - Two LLM calls maximum per Offer Check (one extraction, one explanation), with a combined budget of ~50–60 seconds, comfortably fitting within the 120-second platform proxy ceiling.

3. **Field Extraction & Grounding (`src/llm/grounding.ts`):**
   - Letter text is normalized and redacted (`redactSensitive`) before prompt assembly.
   - The untrusted letter is strictly wrapped in delimiters (`<<<LETTER>>> ... <<<END_LETTER>>>`).
   - Parsing extracts the first balanced JSON object and validates it against `offerFieldsSchema`. One automatic repair attempt is made on syntax failure.
   - **Grounding verification:** Every extracted string must appear in the letter (case, whitespace, and diacritic-insensitive). Every numeric amount must match an extracted numeric token from the letter (including Indian currency notations like `12 LPA`, `1.5 Lakhs`, `1.2 Cr`, `25k`, and comma-delimited amounts). Any ungrounded value is dropped from the extracted fields to prevent hallucinated data from triggering false Mismatch outcomes.

4. **Explanation Validation & Fallback (`src/llm/explain.ts`):**
   - Input to the model contains only verification findings (outcome, band, flags, action IDs). The raw letter text is not included.
   - The model output is deterministically validated against 5 rules:
     1. Every `flagId` must match an input flag.
     2. No new numbers, entity names, or domains not present in the findings.
     3. No banned verdict wording about the document (`fake`, `forged`, `fraudulent`).
     4. Length caps: summary <= 500 chars, per-flag <= 400 chars, next steps <= 5 items (<= 300 chars each).
     5. No URLs or unsafe instructions to pay fees or share credentials.
   - On any validation failure, timeout, or upstream error, `explainReport` falls back to deterministic template copy from `FLAG_CATALOG` and `ACTION_ROWS` (`source: "template"`).

5. **In-Memory LRU Caching & Structured Telemetry:**
   - In-memory `LlmCache` capped at 100 entries with a 10-minute TTL, keyed by `sha256(redactedText + promptVersion + providerId)`.
   - Structured metrics log only task, provider, prompt version, latency, status, and token usage—never raw letter text or credentials.

## Consequences

- All tests run offline under the no-network global `fetch` guard.
- Prompt injection cannot alter verification outcomes or bypass grounding.
- Swapping between Jarvis Labs and Gemini is a configuration change with zero core code modification.
