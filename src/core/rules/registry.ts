import type { Flag } from '../../shared/index.js';
import { aiInjection } from './ai-injection.js';
import { fakeCheck } from './fake-check.js';
import { inconsistency } from './inconsistency.js';
import { issuerMismatch } from './issuer-mismatch.js';
import { paymentDemand } from './payment-demand.js';
import { registryHit } from './registry-hit.js';
import { senderDomain } from './sender-domain.js';
import { sensitiveData } from './sensitive-data.js';
import { suspiciousLinks } from './suspicious-links.js';
import type { RuleContext, RuleDefinition } from './types.js';
import { urgency } from './urgency.js';

/** The ten rules, in the order their flags are listed. Add a rule here and nowhere else. */
export const RULES: readonly RuleDefinition[] = [
  { id: 'issuer_mismatch', run: issuerMismatch },
  { id: 'payment_demand', run: paymentDemand },
  { id: 'fake_check', run: fakeCheck },
  { id: 'sender_domain', run: senderDomain },
  { id: 'sensitive_data', run: sensitiveData },
  { id: 'registry_hit', run: registryHit },
  { id: 'inconsistency', run: inconsistency },
  { id: 'urgency', run: urgency },
  { id: 'suspicious_links', run: suspiciousLinks },
  { id: 'ai_injection', run: aiInjection },
];

/** Runs every rule and returns all flags. Pure: the same context always gives the same flags. */
export function runRules(ctx: RuleContext): Flag[] {
  return RULES.flatMap((rule) => rule.run(ctx));
}
