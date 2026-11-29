import { makeFlag } from '../flags.js';
import { extractIdentifiers, identifierHash } from '../identifiers.js';
import type { Rule } from './types.js';

/**
 * An email, phone number, site or payment detail in the letter is on the blacklist. Only
 * entries with status `blacklisted` count; entries under review or cleared are ignored.
 */
export const registryHit: Rule = (ctx) => {
  const bad = new Set(
    ctx.knownBad.filter((b) => b.status === 'blacklisted').map((b) => `${b.kind}:${b.hash}`),
  );
  if (bad.size === 0) return [];
  const hits = extractIdentifiers(ctx.text, ctx.fields).filter((id) =>
    bad.has(`${id.kind}:${identifierHash(ctx.pepper, id.kind, id.value)}`),
  );
  const flag = makeFlag(
    ctx.source,
    'registry_blacklisted',
    hits.map((id) => ({ field: id.field, quote: id.quote })),
  );
  return flag ? [flag] : [];
};
