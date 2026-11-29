# 0004. Explainable scoring: rules decide, the model phrases

Status: Accepted

## Context

OfferTrust tells people how much risk an offer letter carries. A wrong or unexplained answer can scare a candidate away from a real job, or accuse a real employer. The result must be reproducible, auditable and easy to explain. A language model is good at reading messy text and at plain wording, but its output varies between runs and can be wrong with confidence (see ADR 0003).

## Decision

**Rules decide. A model may help read the letter and word an explanation, but it never owns a score.**

- Every check is a pure function in `src/core/rules`. It returns flags. A flag has a signal id, a weight, a severity, evidence quotes and a plain-language `{saw, matters, todo}`.
- Weights, severities, keyword lists and thresholds are data in a versioned ruleset (`src/core/ruleset/data/2026.11.6`). A zod schema validates it. The schema rejects any regular expression that is not provably linear-time: no unbounded repeats, no nested repeats, no back-references, no look-around.
- Every flag has evidence. `makeFlag` drops any quote that is not found word for word in the letter (or in the field it names), and makes no flag if none is left. A test checks every flag in every fixture.
- **Score:** rule risk is `1 - product(1 - weight)`. Model flags are capped at 0.10 each and 0.25 in total, and only count if their quote is found verbatim. Total risk combines the two the same way.
- **Hard stops:** an issuer mismatch, or a blacklisted identifier together with a payment demand. Only rule flags can cause one, so a model can never trigger a hard stop. A hard stop is always critical.
- **Bands:** low below 0.25, medium to 0.55, high to 0.80, critical above that or on any hard stop. Results always carry the band with its flags, never a bare number.
- **Verification is separate from risk.** A letter that matches the issuer's record is `verified`, but its rule flags still count. A mismatch with the record is a hard stop. Duplicate findings never add risk against a trusted issuer (verified, or a registered template sent from one of the organisation's verified domains).
- **Next action** comes from a decision table over role, verification, band and context. A test enumerates every combination and fails if one has no action.
- **Wording** is calm and short. The catalog avoids verdict words, and a test checks the reading level.

### How the weights were set

The first weights were judgement. They were then tuned only against the 40 non-held-out synthetic fixtures. The 10 held-out fixtures were never analysed while tuning (`npm run calibrate -- --tuning` does not run them).

| Change                                                          | Why                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `free_mail_corporate` 0.25 to 0.20                              | A start-up that writes from free mail should stay below medium on that signal alone. |
| `sensitive_data_early` 0.35 to 0.50                             | Asking for card details or an OTP before joining is strong evidence by itself.       |
| `ai_injection` 0.30 to 0.50                                     | A letter that gives orders to a reviewer has no honest reason to.                    |
| Negation cues ("no joining fee") added to the benign list       | A gig contract that said there is no fee was read as a fee demand.                   |
| Same-wording letters reported once, not also as near duplicates | The same finding was counted twice.                                                  |

### What calibration shows

Calibration runs on synthetic letters written by the same people who wrote the rules. It shows that the rules are consistent with the letters they were written to catch. **It does not show accuracy on real letters.** Targets were a false-positive rate of 5% or less on genuine letters (medium or above) and recall of 80% or more on fakes (high or above). The false-positive target is met. The recall target is not met: the misses are fakes built around a single weak signal, such as only a short deadline or only invisible characters. We did not raise those weights to hit the number, because the same signals also appear on honest letters.

## Consequences

- A result can be explained, reproduced and tested, and the explanation is the rule that fired.
- Changing a weight is a data change with a new ruleset version, and `docs/RULES.md` is regenerated and checked for staleness.
- The system explains risk signals and verifies against issuer records. That is the claim, and the wording across the product keeps to it. It never says that a letter is or is not genuine on its own.
- Weak signals alone stay in the low or medium bands. That is deliberate, and it means some real scams that show only one weak signal will not reach "high".
- Real-world accuracy has to be measured later, on real (consented) data, before any claim is made.
