import type { Flag } from '../../shared/index.js';
import { epochMs, parseIsoDate } from '../dates.js';
import { makeFlag } from '../flags.js';
import { keywordFlag } from './helpers.js';
import { scanList } from './match.js';
import type { Rule, RuleContext } from './types.js';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** The acceptance deadline falls within the configured number of hours after `now`. */
function imminentDeadline(ctx: RuleContext): Flag[] {
  const raw = ctx.fields.acceptanceDeadline;
  const date = raw === undefined ? null : parseIsoDate(raw);
  if (raw === undefined || date === null) return [];
  const endOfDay = epochMs(date) + DAY_MS - 1;
  const left = endOfDay - ctx.now;
  if (left < 0 || left > ctx.ruleset.thresholds.urgentHours * HOUR_MS) return [];
  const flag = makeFlag(ctx.source, 'deadline_imminent', [
    { field: 'acceptanceDeadline', quote: raw },
  ]);
  return flag ? [flag] : [];
}

/** Pressure to act at once: urgent wording, and an acceptance deadline that is days (or hours) away. */
export const urgency: Rule = (ctx) => [
  ...keywordFlag(ctx, 'urgency_pressure', scanList(ctx, 'urgency_pressure', 12)),
  ...imminentDeadline(ctx),
];
