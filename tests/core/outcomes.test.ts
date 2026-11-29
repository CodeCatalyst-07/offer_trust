import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACTION_ROWS,
  HARD_STOP_KINDS,
  VERIFICATION_KINDS,
  outcomeRows,
  renderOutcomesDoc,
} from '../../src/core/actions/index.js';
import { analyzeFixture, loadFixtures } from '../../scripts/dev/fixture-input.js';
import { groupOf } from '../../scripts/lib/fixture-label.js';
import { BANDS } from '../../src/shared/index.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const rows = outcomeRows();

describe('docs/OUTCOMES.md', () => {
  it('is generated from the code and is not stale (run `npm run docs:outcomes` to refresh)', () => {
    expect(readFileSync(join(root, 'docs/OUTCOMES.md'), 'utf8')).toBe(renderOutcomesDoc());
  });
});

describe('the outcome table', () => {
  it('has one row for every verification result, band and hard-stop type', () => {
    expect(rows).toHaveLength(VERIFICATION_KINDS.length * BANDS.length * HARD_STOP_KINDS.length);
    const keys = new Set(rows.map((r) => `${r.verification}/${r.band}/${r.hardStop}`));
    expect(keys.size).toBe(rows.length);
  });

  it('gives every reachable row an outcome and an action that exists', () => {
    const ids = new Set(ACTION_ROWS.map((r) => r.id));
    for (const r of rows.filter((x) => x.reachable)) {
      expect(['Verified', 'Mismatch', 'Unverified']).toContain(r.outcome);
      const actions = [r.actionWithoutFee, r.actionWithFee].filter((a) => a !== null);
      expect(actions.length, JSON.stringify(r)).toBeGreaterThan(0);
      for (const id of actions) expect(ids.has(id), id).toBe(true);
    }
  });

  it('gives an unreachable row no action and says why', () => {
    for (const r of rows.filter((x) => !x.reachable)) {
      expect(r.actionWithFee).toBeNull();
      expect(r.actionWithoutFee).toBeNull();
      expect(r.note.length).toBeGreaterThan(0);
    }
  });

  it('keeps the blacklist stop tied to a payment demand', () => {
    for (const r of rows.filter((x) => x.reachable && x.hardStop === 'blacklist_with_payment')) {
      expect(r.actionWithoutFee).toBeNull();
      expect(r.actionWithFee).not.toBeNull();
    }
  });

  it('puts a hard stop in the critical band only', () => {
    for (const r of rows.filter((x) => x.hardStop !== 'none' && x.reachable))
      expect(r.band).toBe('critical');
  });

  it('matches what the pipeline does: every fixture lands on a reachable row with its action', () => {
    const fixtures = loadFixtures().filter(
      (f) => groupOf(f.label) !== 'held-out-2' && groupOf(f.label) !== 'held-out-3',
    );
    const kindOf = (reasons: readonly string[]): string =>
      reasons.includes('matched')
        ? 'matched'
        : reasons.includes('too_short')
          ? 'too_short'
          : reasons.includes('needs_confirmation')
            ? 'needs_confirmation'
            : reasons.includes('impersonation')
              ? 'impersonation'
              : reasons.some((r) => r.startsWith('code_'))
                ? 'code_problem'
                : reasons.includes('fields_differ')
                  ? 'fields_differ'
                  : reasons.includes('template_known_domain')
                    ? 'template_known_domain'
                    : 'no_record';
    for (const f of fixtures) {
      const result = analyzeFixture(f, fixtures);
      const stops = result.hardStops.map((h) => h.id);
      const stop =
        stops.includes('issuer_mismatch') && stops.includes('blacklist_with_payment')
          ? 'both'
          : (stops[0] ?? 'none');
      const row = rows.find(
        (r) =>
          r.verification === kindOf(result.verification.reasons) &&
          r.band === result.band &&
          r.hardStop === stop,
      );
      expect(row?.reachable, `${f.label.id} -> ${JSON.stringify([result.band, stop])}`).toBe(true);
      if (f.label.input.role === 'candidate') {
        const fee = result.flags.some(
          (x) => x.source === 'rule' && ['payment_demand', 'fake_check_overpayment'].includes(x.id),
        );
        expect(fee ? row?.actionWithFee : row?.actionWithoutFee, f.label.id).toBe(result.action.id);
      }
    }
  });
});
