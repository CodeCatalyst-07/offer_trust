import { keywordFlag } from './helpers.js';
import { hasRequestVerb, scanList, withoutBenign } from './match.js';
import type { Rule } from './types.js';

/**
 * Identity or bank details are requested before joining (`sensitive_data_early`), or
 * authentication/payment credentials (OTP, PIN, password, CVV, card number, net banking)
 * are requested at any position in the letter (`credential_request`). Negation cues in the
 * same sentence cancel `credential_request`.
 */
export const sensitiveData: Rule = (ctx) => {
  const verbs = scanList(ctx, 'request_verb', 60);

  const mentions = scanList(ctx, 'sensitive_request', 12);
  const benign = scanList(ctx, 'sensitive_benign', 30);
  const asked = mentions.filter((h) => h.kind === 'pattern' || hasRequestVerb(ctx, h, verbs));
  const early = keywordFlag(ctx, 'sensitive_data_early', withoutBenign(ctx, asked, benign));

  const credMentions = scanList(ctx, 'credential_request', 12);
  const credNegations = scanList(ctx, 'credential_negation', 30);
  const askedCreds = credMentions.filter(
    (h) => h.kind === 'pattern' || hasRequestVerb(ctx, h, verbs),
  );
  const credentials = keywordFlag(
    ctx,
    'credential_request',
    withoutBenign(ctx, askedCreds, credNegations),
  );

  return [...early, ...credentials];
};
