import type { Flag } from '../../shared/index.js';
import { makeFlag } from '../flags.js';
import { keywordFlag, quoteAround } from './helpers.js';
import { scanList } from './match.js';
import type { Rule, RuleContext } from './types.js';

/** Words around each place where invisible characters were removed. */
function hiddenCharacters(ctx: RuleContext): Flag[] {
  const { hadZeroWidth, hadBidi, controlSites } = ctx.normalized;
  if (!hadZeroWidth && !hadBidi) return [];
  const evidence = controlSites.map((site) => ({
    field: 'text',
    quote: quoteAround(ctx.text, site, site, ctx.ruleset.thresholds.quoteContext),
  }));
  const flag = makeFlag(ctx.source, 'hidden_characters', evidence);
  return flag ? [flag] : [];
}

/** Text that tries to give orders to an AI reviewer, and invisible characters that can hide such text. */
export const aiInjection: Rule = (ctx) => [
  ...keywordFlag(ctx, 'ai_injection', scanList(ctx, 'injection', 12)),
  ...hiddenCharacters(ctx),
];
