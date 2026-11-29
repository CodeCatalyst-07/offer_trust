import type { Evidence, Flag } from '../../shared/index.js';
import { makeFlag } from '../flags.js';
import { isShortener, parseHost, type ParsedHost } from '../net/host.js';
import { MAX_TOKEN, splitPunct } from '../text/skeleton-tokens.js';
import type { Rule, RuleContext } from './types.js';

const MAX_LINKS = 50;

interface Link {
  readonly field: string;
  readonly quote: string;
  readonly host: ParsedHost;
}

const looksLikeLink = (core: string): boolean =>
  core.startsWith('http://') || core.startsWith('https://') || core.startsWith('www.');

/** Links written in the letter, and the ones the extractor listed. No network calls. */
function collectLinks(ctx: RuleContext): Link[] {
  const seen = new Set<string>();
  const links: Link[] = [];
  const add = (field: string, quote: string): void => {
    if (links.length >= MAX_LINKS || seen.has(quote)) return;
    seen.add(quote);
    const host = parseHost(quote);
    if (host.ok) links.push({ field, quote, host: host.value });
  };
  for (const token of ctx.text.split(' ')) {
    const core = splitPunct(token).core;
    if (core.length <= MAX_TOKEN && looksLikeLink(core)) add('text', core);
  }
  for (const url of ctx.fields.urls ?? []) add('urls', url);
  return links;
}

/** Registrable domains the letter is allowed to link to without comment. */
function ownDomains(ctx: RuleContext): Set<string> {
  const own = new Set<string>();
  const add = (value: string | null | undefined): void => {
    if (value === null || value === undefined) return;
    const parsed = parseHost(value);
    if (parsed.ok && parsed.value.registrableDomain !== null)
      own.add(parsed.value.registrableDomain);
  };
  add(ctx.sender.domain);
  add(ctx.fields.companyWebsite);
  for (const d of ctx.verifiedDomains) add(d);
  return own;
}

/** Links that hide or disguise their destination, or lead somewhere unrelated to the sender. */
export const suspiciousLinks: Rule = (ctx) => {
  const links = collectLinks(ctx);
  if (links.length === 0) return [];
  const shorteners = new Set(ctx.ruleset.shorteners);
  const own = ownDomains(ctx);
  const groups = new Map<string, Evidence[]>();
  const note = (id: string, link: Link): void => {
    groups.set(id, [...(groups.get(id) ?? []), { field: link.field, quote: link.quote }]);
  };
  for (const link of links) {
    const { host } = link;
    if (host.isIp) note('link_ip_host', link);
    else if (host.isPunycode) note('link_punycode', link);
    else if (isShortener(host, shorteners)) note('link_shortener', link);
    else if (own.size > 0 && host.registrableDomain !== null && !own.has(host.registrableDomain)) {
      note('link_domain_differs', link);
    }
  }
  const flags: Flag[] = [];
  for (const [id, evidence] of groups) {
    const flag = makeFlag(ctx.source, id, evidence);
    if (flag) flags.push(flag);
  }
  return flags;
};
