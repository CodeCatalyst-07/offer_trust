import type { Evidence, Flag } from '../../shared/index.js';
import { makeFlag } from '../flags.js';
import { parseEmailHost, findLookalike } from '../net/index.js';
import { parseHost } from '../net/host.js';
import type { Rule, RuleContext } from './types.js';

/** The registrable domain of the company website named in the letter, if any. */
function websiteDomain(ctx: RuleContext): string | null {
  const site = ctx.fields.companyWebsite;
  if (site === undefined) return null;
  const parsed = parseHost(site);
  return parsed.ok ? parsed.value.registrableDomain : null;
}

/**
 * Checks who sent the letter: a look-alike of a verified domain, a domain that is not the
 * company's own website, or a free-mail address for a company offer.
 */
export const senderDomain: Rule = (ctx) => {
  const email = ctx.sender.email;
  if (email === null) return [];
  const host = parseEmailHost(email);
  if (!host.ok) return [];
  const domain = host.value.registrableDomain ?? host.value.hostname;
  const address: Evidence = { field: 'senderEmail', quote: ctx.source.values.senderEmail ?? email };
  const flags: Flag[] = [];
  const add = (id: string, evidence: Evidence[], vars?: Record<string, string>): void => {
    const flag = makeFlag(ctx.source, id, evidence, vars ? { vars } : {});
    if (flag) flags.push(flag);
  };

  const isVerified = ctx.verifiedDomains.some((d) => {
    const p = parseHost(d);
    return p.ok && p.value.registrableDomain === domain;
  });
  const lookalike = isVerified
    ? null
    : findLookalike(host.value, ctx.verifiedDomains, ctx.ruleset.homoglyphs);
  if (lookalike) add('lookalike_domain', [address], { domain: lookalike.verifiedDomain });

  const freeMail = ctx.ruleset.freeMailDomains.includes(domain);
  const corporate = ctx.fields.companyName !== undefined || ctx.fields.companyWebsite !== undefined;
  if (freeMail && corporate) add('free_mail_corporate', [address]);

  const site = websiteDomain(ctx);
  if (site !== null && site !== domain && !freeMail && !isVerified && !lookalike) {
    add('domain_differs_from_website', [
      address,
      { field: 'companyWebsite', quote: ctx.source.values.companyWebsite ?? site },
    ]);
  }
  return flags;
};
