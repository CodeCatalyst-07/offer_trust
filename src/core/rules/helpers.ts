import type { Evidence, Flag } from '../../shared/index.js';
import { makeFlag } from '../flags.js';
import type { Hit } from './match.js';
import type { RuleContext } from './types.js';

/** The words around a span, cut at word boundaries. Always a verbatim part of the text. */
export function quoteAround(text: string, start: number, end: number, context: number): string {
  let s = Math.max(0, start - context);
  if (s > 0) {
    const space = text.indexOf(' ', s);
    if (space !== -1 && space < start) s = space + 1;
  }
  let e = Math.min(text.length, end + context);
  if (e < text.length) {
    const space = text.lastIndexOf(' ', e);
    if (space > end) e = space;
  }
  return text.slice(s, e).trim();
}

/** Evidence quotes for hits. Hits that fall inside an earlier quote are skipped. */
export function evidenceFor(ctx: RuleContext, hits: readonly Hit[]): Evidence[] {
  const out: Evidence[] = [];
  let covered = -1;
  for (const hit of hits) {
    if (hit.start < covered) continue;
    const quote = quoteAround(ctx.text, hit.start, hit.end, ctx.ruleset.thresholds.quoteContext);
    out.push({ field: 'text', quote });
    covered = hit.end + ctx.ruleset.thresholds.quoteContext;
  }
  return out;
}

/** Raises one flag for a set of keyword hits, recording which languages matched. */
export function keywordFlag(
  ctx: RuleContext,
  signalId: string,
  hits: readonly Hit[],
  extra: readonly Evidence[] = [],
): Flag[] {
  if (hits.length === 0 && extra.length === 0) return [];
  const flag = makeFlag(ctx.source, signalId, [...extra, ...evidenceFor(ctx, hits)], {
    languages: hits.map((h) => h.lang),
  });
  return flag ? [flag] : [];
}
