# Phase 2.1b report

## Summary
Phase 2.1b resolved carry-over items C1–C6 in frozen ruleset `2026.11.7` (held-out-3 calibration: 0/6 genuine at medium+, 6/6 fakes at HIGH+), and added pure core privacy/governance primitives: identifier normalization & versioned HMAC peppers, masking/redaction, consent policy & access evaluation, the 12-state report/blacklist state machine & public registry projection, and a per-stream SHA-256 audit hash chain. Every test runs under a global no-network `fetch` guard, ADRs `0007`–`0011` and ops docs are in place, and all gates pass with zero audit vulnerabilities.

## What was built
- **Carry-over C1–C6 (`2026.11.7`):** Renamed [data/2026.11.7](file:///Users/arnav/Desktop/OfferTrust/src/core/ruleset/data/2026.11.7/common.ts); updated [payment-demand.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/rules/payment-demand.ts), [sensitive-data.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/rules/sensitive-data.ts), [match.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/rules/match.ts), [analyze.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/analyze.ts), [decide.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/actions/decide.ts), action tables, and fixtures `087`–`109` (`held-out-3.lock.json`).
- **Identifiers, peppers & redaction:** [identifiers.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/identifiers.ts), [keyed-hash.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/keyed-hash.ts), [redact.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/redact.ts), [shared/identifiers.ts](file:///Users/arnav/Desktop/OfferTrust/src/shared/identifiers.ts).
- **Consent policy:** `src/core/consent/` ([policy.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/consent/policy.ts), [state.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/consent/state.ts), [access.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/consent/access.ts), [granularity.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/consent/granularity.ts), [index.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/consent/index.ts)), [shared/consent.ts](file:///Users/arnav/Desktop/OfferTrust/src/shared/consent.ts).
- **Cases & registry:** `src/core/cases/` ([table.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/cases/table.ts), [machine.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/cases/machine.ts), [registry.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/cases/registry.ts), [render-doc.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/cases/render-doc.ts), [index.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/cases/index.ts)), [shared/cases.ts](file:///Users/arnav/Desktop/OfferTrust/src/shared/cases.ts), [generate-case-states-doc.ts](file:///Users/arnav/Desktop/OfferTrust/scripts/dev/generate-case-states-doc.ts), [CASE-STATES.md](file:///Users/arnav/Desktop/OfferTrust/docs/CASE-STATES.md).
- **Audit chain & exports:** `src/core/audit/` ([canonical.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/audit/canonical.ts), [chain.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/audit/chain.ts), [index.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/audit/index.ts)), [shared/audit.ts](file:///Users/arnav/Desktop/OfferTrust/src/shared/audit.ts), [core/index.ts](file:///Users/arnav/Desktop/OfferTrust/src/core/index.ts), [shared/index.ts](file:///Users/arnav/Desktop/OfferTrust/src/shared/index.ts).
- **Tests, ADRs & docs:** [setup-no-network.ts](file:///Users/arnav/Desktop/OfferTrust/tests/setup-no-network.ts), unit/property/doc-sync suites in `tests/core/`, ADRs `0007`–`0011`, [ARCHITECTURE.md](file:///Users/arnav/Desktop/OfferTrust/docs/ARCHITECTURE.md), [OPERATIONS.md](file:///Users/arnav/Desktop/OfferTrust/docs/OPERATIONS.md), [MANUAL-STEPS.md](file:///Users/arnav/Desktop/OfferTrust/docs/MANUAL-STEPS.md).

## Commands run and results
- **Purity probe (`src/core/_purity_probe.ts` with `Date.now`, `Math.random`, `process.env`):** `npm run lint` exited `1` with 3 purity errors; file deleted immediately afterward.
- `npm run check`: passed — `eslint . --max-warnings 0`, `tsc`, `52` test files / `1332` tests passed, Vite build `82ms`.
- `npm run test:coverage`: passed — `All files`: `98.2%` stmts, `93%` branches. Scoped core metrics from `coverage-summary.json`: `src/core` `2266/2314` (`97.93%`) stmts / `1695/1814` (`93.44%`) branches; `consent` `95.48%` stmts / `95.65%` branches; `cases` `98.60%` stmts / `96.20%` branches; `audit` `99.12%` stmts / `96.97%` branches; `identifiers` + `keyed-hash` + `redact` `97.52%` stmts / `92.67%` branches.
- `npm run test:perf`: passed — `33/33` tests (`all ten rules together` `109ms` on 100k chars).
- `npm run docs:rules && npm run docs:outcomes && npm run docs:cases`: passed with empty `git diff` across generated docs.
- `npm run calibrate -- --final` (on frozen `2026.11.7` after locking `held-out-3.lock.json`): passed (`97` letters analyzed; `held-out-2` locked).
- `npm audit --audit-level=high`: passed — `found 0 vulnerabilities`.

## Targets table
| Target | Status | Observed Result |
| --- | --- | --- |
| C1–C5 fixes & action reachability | met | All 28 `ACTION_ROWS` reachable; `062` & `070` removed from `KNOWN_MISSES` |
| C6 `held-out-3` (12): genuine <= 5% med+ | met | `0/6 = 0.0%` (95% Wilson `0.0% to 39.0%`) |
| C6 `held-out-3` (12): fakes >= 90% MED+ | met | `6/6 = 100.0%` (95% Wilson `61.0% to 100.0%`) |
| C6 `held-out-3` (12): fakes >= 80% HIGH+ | met | `6/6 = 100.0%` (95% Wilson `61.0% to 100.0%`) |
| Overall (97 analyzed) calibration | met | Gen `0/46 = 0.0%` (`0.0%–7.7%`); Fakes MED+ `39/41 = 95.1%`; HIGH+ `34/41 = 82.9%` |
| `src/core` stmts & branches >= 90% | met | `97.93%` stmts, `93.44%` branches |
| `consent`, `cases`, `audit` branches >= 95% | met | `95.65%`, `96.20%`, `96.97%` |
| No-network guard + purity lint | met | [no-network.test.ts](file:///Users/arnav/Desktop/OfferTrust/tests/core/no-network.test.ts) passes; purity probe blocked with 3 errors |
| Docs sync, zero high vulns, clean repo | met | 0 diff on generated docs, 0 vulnerabilities, 0 `TODO`/`FIXME` in `src/` |

*C6 calibration table (synthetic data, ruleset `2026.11.7`, spent `held-out-2` not analysed):*
`Tuning (75)`: Gen med+ `0/35 (0.0%, 0.0%–9.9%)` | Fakes MED+ `28/30 (93.3%, 78.7%–98.2%)` | Fakes HIGH+ `25/30 (83.3%, 66.4%–92.7%)`.
`Held-out (10)`: Gen `0/5 (0.0%, 0.0%–43.4%)` | Fakes MED+ `5/5 (100.0%, 56.6%–100.0%)` | Fakes HIGH+ `3/5 (60.0%, 23.1%–88.2%)`.
`Held-out-3 (12)`: Gen `0/6 (0.0%, 0.0%–39.0%)` | Fakes MED+ `6/6 (100.0%, 61.0%–100.0%)` | Fakes HIGH+ `6/6 (100.0%, 61.0%–100.0%)`.

## Deviations from the plan
- ADRs were numbered `0007`–`0011` instead of `0006`–`0010` because [0006-honest-calibration.md](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0006-honest-calibration.md) already existed (noted in [0011-c1-to-c6-carryover-decisions.md](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0011-c1-to-c6-carryover-decisions.md)).
- `npm run check` (`eslint`, `tsc`, `vitest`, `vite build`) passed cleanly, though a separate `npm run ci` script is not defined in `package.json`.

## Decisions I made without asking
- Exempted service bonds/clawbacks per sentence unless an upfront fee cue appears in the same sentence ([ADR 0011](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0011-c1-to-c6-carryover-decisions.md)).
- Treated OTP/PIN/CVV/net-banking credential requests as `high` (`0.70`) with sentence negation cues ([ADR 0011](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0011-c1-to-c6-carryover-decisions.md)).
- Short-circuited letters < 200 normalized chars to `Unverified (too_short)` -> `provide-full-letter` ([ADR 0011](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0011-c1-to-c6-carryover-decisions.md)).
- Removed unreachable `candidate-mild-payment` rather than distorting serious payment weights ([ADR 0011](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0011-c1-to-c6-carryover-decisions.md)).
- Implemented E.164 phone parsing in-house without adding runtime dependencies ([ADR 0009](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0009-identifiers-and-pepper-rotation.md)).
- Chose per-stream SHA-256 audit chains with separate checkpoints ([ADR 0010](file:///Users/arnav/Desktop/OfferTrust/docs/adr/0010-audit-hash-chain.md)).

## Risks and weaknesses I know about
- Audit hash chains are **tamper-evident, not tamper-proof**: anyone with DB write access could rewrite an entire stream from genesis unless checkpoints are stored and compared separately.
- Calibration metrics rely on synthetic letters (97 total, 12 in `held-out-3`, wide Wilson intervals); real-world phrasing distribution shift cannot be measured purely synthetically.
- Rejecting `..` in domain/email normalizers and double-masking in registry display were caught via property/unit tests; Firestore rules, transactions, and storage persistence belong to Phase 2.2/2.3.

## Pending user steps
1. Review the Phase 2.1b changes and `docs/reports/PHASE-2.1b-REPORT.md`.
2. Push `main` to `origin` and confirm a green GitHub Actions CI run.
3. Decide whether to commit `.kiro/specs` (never commit `.kiro/settings` or any `.env` / key files).
