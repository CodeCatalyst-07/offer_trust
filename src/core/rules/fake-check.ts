import { keywordFlag } from './helpers.js';
import { scanList } from './match.js';
import type { Rule } from './types.js';

/** A check that asks for money back (overpayment) and roles that forward packages (reshipping). */
export const fakeCheck: Rule = (ctx) => [
  ...keywordFlag(ctx, 'fake_check_overpayment', scanList(ctx, 'check_overpayment', 12)),
  ...keywordFlag(ctx, 'reshipping_task', scanList(ctx, 'reshipping', 12)),
];
