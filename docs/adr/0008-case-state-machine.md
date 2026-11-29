# 0008. Report and blacklist case state machine

Status: Accepted

## Context

OfferTrust supports fraud reporting and an evidence-backed blacklist while protecting reporters, moderators, and legitimate employers from false accusations or unilateral listings.

## Decision

- **12-state lifecycle (`src/core/cases/table.ts`):** `draft`, `submitted`, `triage`, `needs_info`, `under_review`, `rejected`, `upheld`, `published`, `appealed`, `delisted`, `withdrawn`, `closed`. Terminal states (`rejected`, `delisted`, `withdrawn`, `closed`) accept no further events.
- **Reporter and conflict guards:** Only authenticated, email-verified users can create or submit reports. Reporters cannot moderate their own reports. Narratives (<= 2,000 chars) and excerpts (<= 500 chars) are redacted with `redactSensitive`.
- **Four-eyes moderation and evidence threshold:** Upholding requires a `rationaleCode`, >= 20-char written reason, and either strong evidence (`payment_receipt_hash`, `check_report_ref` with `quoteHash`, or scam-kit `letter_excerpt_hash`) or >= 2 distinct pseudonymous reporters. Publishing (`published`) requires a different moderator (`publishedBy !== upheldBy`).
- **Timeouts and appeals:** `draft` expires to `closed` after 30 days; `needs_info` after 14 days. A `company` actor with a verified domain matching a listed identifier may appeal within 30 days of `published`; appeals are decided by a third moderator who took no part in uphold or publish.
- **Strict public whitelist & rule integration:** `toPublicRegistryEntry` projects only `published` (`listed`) and `appealed` (`listed_under_appeal`) cases with masked contact display, category, `listedAt`, status, and fixed wording. `matchRegistry` feeds directly into the existing `KnownBadIdentifier` (`registry_hit`) rule from Phase 2.1a.

## Consequences

- `docs/CASE-STATES.md` is generated directly from `CASE_TRANSITIONS` and guarded against drift by a test.
- Event replay (`replay(events)`) is deterministic and matches step-by-step application.
