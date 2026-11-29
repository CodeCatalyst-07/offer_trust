# 0003. LLM provider interface

Status: Accepted (design only; nothing calls an LLM in Phase 2.0)

## Context

The product needs a context-aware assistant, but a verdict on whether an offer is fake must stay explainable and testable. Providers differ in price, availability and quality, and the free tier means we may change them.

## Decision

- `src/llm` will expose one small provider interface (a text completion with a system prompt, a bounded input and a timeout). Adapters: `mock` (default, deterministic, used in tests and offline), `jarvis` (Jarvislabs, OpenAI-compatible API) and `gemini`.
- `LLM_PROVIDER` selects the adapter. A provider's secrets are required only when it is selected, and `loadConfig` already enforces that. `GEMINI_MODEL` has no default, so the operator chooses a model name that exists.
- Rules decide, the model explains. The model receives rule results as input and cannot overwrite them (`docs/ARCHITECTURE.md`).
- Provider errors never reach responses or logs. Adapters map them to a small set of failure kinds.
- Prompts and responses may contain sensitive text. Only ids, token counts and latency are logged.

## Consequences

- Tests never need a network or a key.
- Swapping providers is a configuration change plus an adapter.
- The interface is intentionally small, so a provider with extra features is used through the common subset until a feature needs more.
