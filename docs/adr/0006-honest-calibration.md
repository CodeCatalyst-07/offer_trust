# ADR 0006: Calibration done honestly

Status: accepted. Follows ADR 0004.

## Context

ADR 0004 reported calibration on the first 50 letters. After that, correctness fixes changed how
the engine works (evidence quotes, low-confidence fields, fee wording). The question this ADR
answers is how to measure the engine again without fooling ourselves.

**All the letters are synthetic and were written by the same author, so these numbers show
internal consistency, not real-world accuracy.**

## Decision

1. **Write the letters first.** Letters 53 to 86 were written from a plan before any result for
   them was looked at. They are in two groups:
   - `tuning-2` (letters 51 to 74): may be used for tuning. 15 hard-negative genuine letters (e-sign and
     scheduling links, free-mail start-ups, honest deadlines and the word "urgent", employer-paid
     relocation, onboarding checklists with PAN and Aadhaar, gig contracts, internships, one real
     service bond, one Hinglish letter) and 9 fakes.
   - `held-out-2` (letters 75 to 86): 6 genuine hard negatives and 6 fakes, four of them evasive
     (polished lookalike domain only, refundable fee only, Hinglish fee and deadline, a sender
     domain that differs from the website and nothing else). Never analysed while the ruleset was
     being changed.
2. **Guard the held-out letters in code.** `analyzeFixture` refuses a `held-out-2` letter unless
   `fixtures/held-out-2.lock.json` matches both the current ruleset data and the held-out-2
   letters. Editing the ruleset afterwards locks the letters again. `npm run calibrate -- --final`
   writes the lock and is the only way to analyse them.
3. **Data only.** Hinglish payment, denial and urgency phrases went into the existing `en` lists.
   A few more homoglyphs went into the homoglyph table, which is now ruleset data. No new rule,
   no new signal, no new language key. The phrases were chosen from general Hinglish usage and
   from the tuning letters, not from the held-out-2 letters. The author of the held-out-2 letters
   is also the author of the phrase list, so the Hinglish results are optimistic.
4. **No weight was changed.** The tuning sets (the first 40 letters and tuning-2) do not support
   a change. The misses are a fake with one medium signal, honest letters that use the word
   "urgent", and an honest service bond that says "pay back the training charges". Raising a
   weight would move the fakes at HIGH and would also move honest letters. We did not raise any
   weight to reach the 80% target.
5. **Freeze, then one final run.** The ruleset was frozen at version 2026.11.6. The held-out-2
   letters were analysed once, with totals only and no per-letter detail.

## Results

Ruleset 2026.11.6. Each rate has a 95% Wilson score interval. "Met" compares the rate with the
target. With these counts the intervals are wide, so a "met" or "NOT met" is a weak statement.

| Set                                                 | Letters | Genuine at medium or above (target <= 5%) | Fakes at MEDIUM or above (target >= 90%) | Fakes at HIGH or above (target >= 80%)      |
| --------------------------------------------------- | ------- | ----------------------------------------- | ---------------------------------------- | ------------------------------------------- |
| Tuning (letters 1 to 50 not held out, and tuning-2) | 64      | 1/30 = 3.3% (0.6% to 16.7%), met          | 22/24 = 91.7% (74.2% to 97.7%), met      | 18/24 = 75.0% (55.1% to 88.0%), **NOT met** |
| Held-out (the first ten)                            | 10      | 0/5 = 0.0% (0.0% to 43.4%), met           | 5/5 = 100.0% (56.6% to 100.0%), met      | 3/5 = 60.0% (23.1% to 88.2%), **NOT met**   |
| Held-out-2                                          | 12      | 1/6 = 16.7% (3.0% to 56.4%), **NOT met**  | 6/6 = 100.0% (61.0% to 100.0%), met      | 4/6 = 66.7% (30.0% to 90.3%), **NOT met**   |
| Overall                                             | 86      | 2/41 = 4.9% (1.3% to 16.1%), met          | 33/35 = 94.3% (81.4% to 98.4%), met      | 25/35 = 71.4% (54.9% to 83.7%), **NOT met** |

Plainly:

- The target of 80% of fakes at HIGH or above is **not met** on tuning, on either held-out set and overall.
- The target of at most 5% of genuine letters at medium or above is **not met** on held-out-2, where one of six genuine hard negatives reached medium or above. It is met overall by a hair (4.9%), and the interval runs from 1.3% to 16.1%.
- The target of 90% of fakes at MEDIUM or above is met on every set except the first 15 tuning fakes (86.7%).
- The first 40 tuning letters are a subset of the tuning row above. Held-out counts are small, so one letter moves a percentage by 17 to 20 points.

## Consequences

- Any change to the ruleset data after this point makes held-out-2 locked again, because the
  letters have been seen. A new held-out set has to be written before the next calibration.
- Real-world accuracy is unknown. It has to be measured on real, consented data before any claim is made.
