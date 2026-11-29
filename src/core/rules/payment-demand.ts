import { keywordFlag } from './helpers.js';
import { scanList, withoutBenign } from './match.js';
import type { Rule } from './types.js';

/** The candidate is asked to pay a fee or deposit. Wording about costs the employer covers cancels a match. */
export const paymentDemand: Rule = (ctx) => {
  const hits = scanList(ctx, 'payment_request', 12);
  const benign = scanList(ctx, 'payment_benign', 30);
  return keywordFlag(ctx, 'payment_demand', withoutBenign(ctx, hits, benign));
};
