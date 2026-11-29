# 0010. Per-stream audit hash chain

Status: Accepted

## Context

Consent grants, moderation decisions, registry listings, issuer offers, role grants, and domain verifications need a verifiable audit trail that detects silent edits, deletions, or reordering.

## Decision

- **Per-stream chains (`src/core/audit/`):** Each case, grant, or offer has its own stream (`streamId`) instead of one global chain, avoiding a single write hotspot in Firestore transactions.
- **Canonical encoding (`canonicalJson`):** Recursively sorts object keys, normalizes strings to NFC, allows only finite numbers, and rejects `undefined` so `sha256(canonicalJson(entryWithoutHash))` is deterministic across runtimes.
- **Genesis and linking:** Entry `seq = 1` sets `prevHash = sha256("offertrust:genesis:" + streamId)`. Subsequent entries link `prevHash` to the prior entry's `hash`, increment `seq`, and reject time regressions (`at < prev.at`).
- **Verification and checkpoints:** `verifyChain(entries, { expectedHead? })` returns `{ ok: true }` or `{ ok: false, firstBadIndex, reason }` (`seq_gap`, `prev_mismatch`, `hash_mismatch`, `time_regression`, `genesis_mismatch`, `truncated`). `checkpoint(entries)` produces `{ streamId, headSeq, headHash, at }`.

## Honest limitation

The hash chain is **tamper-evident, not tamper-proof**: anyone who holds write access to the database and can rewrite all entries in a stream can recompute a valid chain from genesis. Storing checkpoints separately (in `auditCheckpoints/{streamId}` or external logs) limits undetected history rewrites, and tail truncation is detectable only when verifying against a stored checkpoint.
