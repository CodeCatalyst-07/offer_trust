# 0011. Carry-over fixes C1 to C6 and ruleset 2026.11.7

Status: Accepted

## Context

Phase 2.1a left five correctness/UX carry-over items (C1-C5) and required a fresh locked held-out evaluation (C6) because held-out-2 was spent. (Note: numbered `0011` because `0006-honest-calibration.md` already existed.)

## Decisions

- **C1 (Service bonds & clawbacks):** Added `payment_bond` and `payment_upfront` lists (EN + HI + Hinglish) to ruleset `2026.11.7`. `paymentDemand` skips hits whose sentence contains a `payment_bond` cue unless the same sentence also contains a `payment_upfront` cue. Fixture `062` now classifies as genuine, alongside 4 new genuine bond/clawback hard negatives and 3 upfront-disguised fakes (`087`-`093`).
- **C2 (`credential_request`, weight 0.70, severity high):** Added `credential_request` and `credential_negation` lists to `sensitive_data`. Domain rationale: unlike PAN/Aadhaar/bank account numbers (which real employers legitimately collect on joining day for payroll/KYC), **no legitimate employer ever needs an OTP, ATM/UPI PIN, CVV, card number, or net-banking password** at any stage — even after joining. Negation cues ("do not share your OTP with anyone") cancel the match in the same sentence. Added 4 new tests/fixtures (`094`-`097`); fixture `070` is removed from `KNOWN_MISSES`.
- **C3 (`too_short` < 200 chars):** Added `minAnalyzableChars: 200` to ruleset thresholds. Below 200 normalized characters, `analyzeOffer` skips `verifyOffer`, outputs `Unverified` with reason `too_short`, and selects `provide-full-letter`. As a result, a mismatch without an issuer hard stop is no longer reachable in `docs/OUTCOMES.md`.
- **C4 (`needs_confirmation` priority):** Restricted `*-confirm-field` rows in candidate, org, and moderator tables to `MILD` bands (`low`/`medium`). On `high` or `critical`, the risk action stays primary and `decideAction` attaches `{ id: 'confirm-field', ... }` as `action.secondary`.
- **C5 (`candidate-mild-payment` reachability):** Removed `candidate-mild-payment` rather than lowering `payment_demand` / `fake_check_overpayment` weights below 0.55 (which would miscalibrate real fee demands). Updated `candidate-unverified-serious-payment` and `candidate-verified-serious-payment` to `ALL_BANDS` for table completeness, and extended `tests/core/actions.test.ts` to prove every row in `ACTION_ROWS` is reachable through `analyzeOffer`.
- **C6 (`held-out-3` calibration):** Wrote 12 new letters (`098`-`109`: 6 genuine hard negatives, 6 fakes with 4 evasive) under `held-out-3.lock.json` before running analysis, froze ruleset `2026.11.7`, and ran `npm run calibrate -- --final` once without tuning weights afterward.

## Calibration results (ruleset 2026.11.7, synthetic data)

- **Held-out-3 (12 letters):** genuine at medium+ `0/6 = 0.0%` (95% Wilson `0.0% to 39.0%`, target `<= 5%`: met); fakes at MEDIUM+ `6/6 = 100.0%` (95% Wilson `61.0% to 100.0%`, target `>= 90%`: met); fakes at HIGH+ `6/6 = 100.0%` (95% Wilson `61.0% to 100.0%`, target `>= 80%`: met).
- **Overall (97 analyzed letters; spent held-out-2 locked):** genuine at medium+ `0/46 = 0.0%` (`0.0% to 7.7%`); fakes at MEDIUM+ `39/41 = 95.1%` (`83.9% to 98.7%`); fakes at HIGH+ `34/41 = 82.9%` (`68.7% to 91.5%`).
