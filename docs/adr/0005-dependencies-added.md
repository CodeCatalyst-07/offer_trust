# 0005. Dependencies added for the offer check engine

Status: Accepted

## Context

`src/core` is pure and deterministic. It may import `src/shared` and almost nothing else. Phase 2.1a needed three things that are not in the standard library: a public-suffix lookup, a way to run property tests, and a hash. Each addition widens the supply-chain surface, so each is justified here.

## Decision

### `tldts` (runtime dependency, MIT)

Splits a hostname into its public suffix and registrable domain, so `hr.acme.test` and `acme.test` are the same organisation and `acme.co.uk` is handled correctly. This needs the Public Suffix List, which changes over time and is too large and error-prone to copy by hand.

- It is used the way its own documentation advises for security decisions: the platform `new URL()` finds the host, and `getDomain(host, { extractHostname: false })` only splits it. The two cannot disagree about where a host ends.
- Tests prove that reserved test domains (`.test`, `.invalid`) are treated as plain suffixes, so fixtures can use them.
- Alternatives: `psl` is unmaintained. `publicsuffix-list` data without a parser would mean writing and maintaining our own matcher. A hand-written "last two labels" rule is wrong for `co.uk` and similar.
- `tldts` runs in the server only. The web app imports `src/shared`, which does not depend on it.

### `fast-check` (devDependency, MIT)

Property-based tests find cases that hand-written examples miss. It already found a real bug in this phase: the first checksum for issuer codes (Luhn mod 31) let some single-character errors through, and the test caught it. It is used only in `tests/`.

- Alternative: hand-rolled random loops. They lack shrinking, so failures are harder to read.

### `node:crypto` (built-in, one file)

Hashing and keyed hashing (`sha256Hex`, `hmacSha256Hex`) are in `src/core/hash.ts`, the only core file allowed to import a Node built-in. ESLint enforces this, and `tests/lint/boundaries.test.ts` proves that the same import is rejected in any other core file.

- Alternatives: the global WebCrypto is async and its `crypto` global is banned in core so that it cannot be used for randomness. A JavaScript SHA-256 package would add a dependency for something Node already does well.

### Written in-house, on purpose

MinHash (about 60 lines), punycode decoding (RFC 3492), the issuer-code checksum, and the text normalizer are small, fully tested and easy to review. Adding a package for each would cost more in supply-chain risk than it saves.

## Consequences

- One runtime dependency (`tldts`) and one dev dependency (`fast-check`) are added. `npm audit --audit-level=high` stays clean.
- Core still has no I/O, no clock, no randomness and no environment access. `Date.now`, `new Date()` without an argument, `Date.parse`, `Math.random`, `process`, `fetch`, `performance`, `crypto` and `Intl` are blocked by lint in `src/core`.
- Dependabot already watches the lockfile, so updates to the Public Suffix List arrive as `tldts` updates.
