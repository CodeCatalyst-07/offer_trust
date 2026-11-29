import { keywordFlag } from './helpers.js';
import { inSameSentence, scanList, withoutBenign } from './match.js';
import type { Rule } from './types.js';

/**
 * The candidate is asked to pay a fee or deposit. Wording about costs the employer covers
 * cancels a match. A conditional service-bond or clawback clause on leaving early also
 * cancels a match unless the same sentence asks for an upfront payment.
 */
export const paymentDemand: Rule = (ctx) => {
  const hits = scanList(ctx, 'payment_request', 12);
  const benign = scanList(ctx, 'payment_benign', 30);
  const bond = scanList(ctx, 'payment_bond', 20);
  const upfront = scanList(ctx, 'payment_upfront', 20);
  const kept = withoutBenign(ctx, hits, benign).filter(
    (hit) => !inSameSentence(ctx, hit, bond) || inSameSentence(ctx, hit, upfront),
  );
  return keywordFlag(ctx, 'payment_demand', kept);
};
