import { buildContext, type ContextInput } from '../../../src/core/rules/context.js';
import type { RuleContext } from '../../../src/core/rules/types.js';
import { normalizeText } from '../../../src/core/text/index.js';
import type { OfferFields, VerificationResult } from '../../../src/shared/index.js';

export const NOW = Date.UTC(2026, 2, 10); // 2026-03-10
export const PEPPER = 'test-pepper';

export const UNVERIFIED: VerificationResult = {
  status: 'unverified',
  reasons: ['no_record'],
  diffs: [],
};

/** Builds a rule context from raw letter text, with sensible defaults. */
export function ctxFor(
  text: string,
  fields: OfferFields = {},
  overrides: Partial<Omit<ContextInput, 'normalized' | 'fields'>> = {},
): RuleContext {
  return buildContext({
    normalized: normalizeText(text),
    fields,
    verification: UNVERIFIED,
    now: NOW,
    pepper: PEPPER,
    ...overrides,
  });
}
