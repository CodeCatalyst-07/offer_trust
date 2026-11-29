# 0007. Consent policy and verified compensation sharing

Status: Accepted

## Context

OfferTrust lets candidates share verified offer information with HR staff or companies (`hr` or `company` roles) for specific recruitment purposes without exposing raw letters or unverified claims.

## Decision

- **Named grantees only:** A consent grant targets a specific `granteeId` (`user` or `org`) and a `granteeRole` of `hr` or `company`. Wildcards (`*`) and public grants are rejected, and grantees cannot re-share.
- **Versioned purpose-to-field policy (`src/core/consent/policy.ts`):** `employment_verification` and `background_check` allow `employer_name`, `designation`, `joining_date`, `work_location`, and `offer_status`. Compensation fields (`fixed_pay`, `variable_pay`, `total_ctc`) are allowed only for `offer_negotiation` and are forbidden for `background_check`.
- **Verified & version-bound release:** `evaluateAccess` defaults to deny and checks role, grantee identity, non-revoked/non-expired status, purpose match, scope, latest check outcome (`Verified`), and issuer record version (`offer_changed` if updated).
- **Granularity (`applyGranularity`):** Supports `exact`, `band` (width = 10% rounded up to `1`, `2`, or `5 * 10^k`, never a single point), and `meets_threshold` (boolean only).
- **State machine and TTLs:** `requested -> granted | denied | withdrawn | expired`; `granted -> revoked | expired`. Requests expire in 7 days; grants default to 30 days (policy maximum 90 days); revocation is immediate.

## Consequences

- Every deny path produces a machine-readable reason (`not_grantee`, `expired`, `revoked`, `field_not_in_scope`, `purpose_mismatch`, `offer_not_verified`, `offer_changed`, `role_not_allowed`, `policy_forbids_field`, `not_granted`).
- Policy changes happen in data with explicit schema checks (`background_check` may never include compensation fields).
