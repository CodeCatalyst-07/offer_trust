import { keywordFlag } from './helpers.js';
import { hasRequestVerb, scanList, withoutBenign } from './match.js';
import type { Rule } from './types.js';

/**
 * Identity or bank details are requested before joining. A mention only counts when a request
 * verb ("send", "share") is in the same sentence, and cues such as "on your first day" cancel it.
 */
export const sensitiveData: Rule = (ctx) => {
  const mentions = scanList(ctx, 'sensitive_request', 12);
  const verbs = scanList(ctx, 'request_verb', 60);
  const benign = scanList(ctx, 'sensitive_benign', 30);
  const asked = mentions.filter((h) => h.kind === 'pattern' || hasRequestVerb(ctx, h, verbs));
  return keywordFlag(ctx, 'sensitive_data_early', withoutBenign(ctx, asked, benign));
};
