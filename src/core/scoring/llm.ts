import { flagSchema, type Flag } from '../../shared/index.js';
import { resolveEvidence, type EvidenceSource } from '../flags.js';
import type { Ruleset } from '../ruleset/index.js';

export interface ValidatedLlmFlags {
  readonly kept: Flag[];
  /** How many flags were dropped. Used as a sign that claims lack evidence. */
  readonly dropped: number;
}

/**
 * Accepts flags proposed by a language model. A flag is dropped if it is malformed or if any
 * of its quotes is not found word for word in the letter. Kept flags are marked as `llm`
 * and their weight is capped, so a model can add a little risk but can never decide the outcome.
 */
export function validateLlmFlags(
  proposed: readonly unknown[],
  source: EvidenceSource,
  config: Ruleset['scoring'],
): ValidatedLlmFlags {
  const kept: Flag[] = [];
  for (const candidate of proposed) {
    const parsed = flagSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const flag = parsed.data;
    const evidence = flag.evidence.map((e) => resolveEvidence(source, e));
    if (!evidence.every((e) => e !== null)) continue;
    // Quotes are replaced by the letter's own words and spans, so a model cannot choose either.
    kept.push({
      ...flag,
      evidence,
      source: 'llm',
      weight: Math.min(flag.weight, config.llmFlagCap),
    });
  }
  return { kept, dropped: proposed.length - kept.length };
}
