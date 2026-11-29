import type { Flag, HardStop, RiskBand } from '../../shared/index.js';
import type { Ruleset } from '../ruleset/index.js';

type ScoringConfig = Ruleset['scoring'];

const ISSUER_FLAGS = ['issuer_mismatch', 'issuer_impersonation'];

const round3 = (x: number): number => Math.round(x * 1000) / 1000;

export interface Score {
  readonly score: number;
  /** Risk from rule flags alone. */
  readonly ruleRisk: number;
  /** Risk added by model flags, after the caps. */
  readonly llmRisk: number;
}

/**
 * Risk from the flags. Rule flags combine as `1 - product(1 - weight)`, so each new signal
 * raises the score but never past 1. Model flags count at most `llmFlagCap` each and
 * `llmTotalCap` together, and combine with the rule risk the same way.
 */
export function scoreFlags(flags: readonly Flag[], config: ScoringConfig): Score {
  let keep = 1;
  let llmSum = 0;
  for (const flag of flags) {
    if (flag.source === 'rule') keep *= 1 - flag.weight;
    else llmSum += Math.min(flag.weight, config.llmFlagCap);
  }
  const ruleRisk = 1 - keep;
  const llmRisk = Math.min(llmSum, config.llmTotalCap);
  return {
    score: round3(1 - keep * (1 - llmRisk)),
    ruleRisk: round3(ruleRisk),
    llmRisk: round3(llmRisk),
  };
}

/**
 * Hard stops. Only rule flags can cause one, so a model can never trigger it:
 * an issuer mismatch, or a blacklisted identifier together with a payment demand.
 */
export function deriveHardStops(flags: readonly Flag[]): HardStop[] {
  const rule = flags.filter((f) => f.source === 'rule');
  const ids = (wanted: readonly string[]): string[] =>
    rule.filter((f) => wanted.includes(f.id)).map((f) => f.id);
  const stops: HardStop[] = [];
  const issuer = ids(ISSUER_FLAGS);
  if (issuer.length > 0) stops.push({ id: 'issuer_mismatch', flagIds: issuer });
  const blacklist = ids(['registry_blacklisted']);
  const payment = ids(['payment_demand']);
  if (blacklist.length > 0 && payment.length > 0) {
    stops.push({ id: 'blacklist_with_payment', flagIds: [...blacklist, ...payment] });
  }
  return stops;
}

/** Risk band for a score. Any hard stop is critical whatever the score. */
export function bandFor(
  score: number,
  hardStops: readonly HardStop[],
  config: ScoringConfig,
): RiskBand {
  if (hardStops.length > 0 || score >= config.criticalFrom) return 'critical';
  if (score >= config.highFrom) return 'high';
  if (score >= config.mediumFrom) return 'medium';
  return 'low';
}

/** Flags in a stable order: heaviest first, then by id. */
export function sortFlags(flags: readonly Flag[]): Flag[] {
  return [...flags].sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
