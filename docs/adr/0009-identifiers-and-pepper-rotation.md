# 0009. Identifier normalization, versioned pepper rotation, masking, and redaction

Status: Accepted

## Context

Persistent storage and cross-letter comparisons must never keep raw personal identifiers, government IDs, bank details, or payment cards, while still supporting exact lookups across key rotations.

## Decision

- **Entity normalizers (`src/core/identifiers.ts`):**
  - `email`: NFKC, trim, lowercase, <= 254 chars, punycode/lowercase host via `tldts`/`URL`, preserving dots and `+` tags.
  - `phone`: India-default E.164 (`10` digits starting `6-9`, `+91`, `0091`, `91` with spaces/dashes -> `+91...`); other regions require leading `+` and 8..15 digits. Implemented in-house (~35 lines) rather than adding a heavy phone-metadata library (`libphonenumber-js`), keeping bundle and dependency surface small.
  - `domain` / `url`: `tldts` registrable domain, punycode, lowercase, `www` stripped, rejecting IP hosts and `localhost`.
  - `company_name`: NFKC, case-fold, collapse punctuation/whitespace, strip trailing legal suffixes (`pvt`, `private`, `ltd`, `limited`, `llp`, `inc`, `llc`, `corp`, `opc`).
  - `cin` (21 chars) and `gstin` (15 chars + mod-36 checksum): format/checksum validation only (no registry calls).
  - PAN and Aadhaar are never treated as identifiers; they are redacted only.
- **Versioned peppers (`src/core/keyed-hash.ts`):** `PepperSet = { activeKid, keys }` validates `kid` against `^k[0-9]{1,4}$` and requires secrets decoding to >= 32 bytes. `hashIdentifier` writes with `activeKid` using `ot:v1:<kind>:` HMAC-SHA-256 domain separation. `lookupDigests` hashes across all keys in `keys` for rotation lookups; `hashIdentifierWithKid` returns an explicit `pepper_retired` error for unknown kids.
- **Masking and redaction (`src/core/redact.ts`):** `maskEmail` reveals at most 2 local chars; `maskPhone` reveals at most 2 prefix chars and 2 trailing digits. `redactSensitive` replaces Verhoeff-valid 12-digit Aadhaar, PAN, Luhn-valid 13..19-digit cards, keyword-adjacent bank accounts and OTPs (and optionally emails/phones) with `[REDACTED:<kind>]`, idempotently.

## Consequences

- Zero new runtime dependencies added for phone parsing, Verhoeff, or Luhn checks.
- Pepper rotation is supported without downtime (procedure in `docs/OPERATIONS.md`).
