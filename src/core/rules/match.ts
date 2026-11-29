import { LANGUAGES, type ListName } from '../ruleset/index.js';
import type { RuleContext } from './types.js';

export interface Hit {
  readonly start: number;
  readonly end: number;
  readonly lang: string;
  readonly kind: 'phrase' | 'pattern';
}

const WORD = /[\p{L}\p{N}\p{M}]/u;
const isWordChar = (ch: string): boolean => ch !== '' && WORD.test(ch);

/** How far from a match to look for the end of its sentence. Keeps the work per match bounded. */
const SENTENCE_REACH = 400;
const STOPS = '.!?;।';

/** Finds a literal phrase as a whole word or phrase. A scan with no regex. */
function phraseHits(text: string, phrase: string, lang: string, max: number): Hit[] {
  const hits: Hit[] = [];
  const startsWord = isWordChar(phrase.charAt(0));
  const endsWord = isWordChar(phrase.charAt(phrase.length - 1));
  for (let from = 0; hits.length < max;) {
    const start = text.indexOf(phrase, from);
    if (start === -1) break;
    const end = start + phrase.length;
    from = start + 1;
    if (startsWord && isWordChar(text.charAt(start - 1))) continue;
    if (endsWord && isWordChar(text.charAt(end))) continue;
    hits.push({ start, end, lang, kind: 'phrase' });
  }
  return hits;
}

const COMPILED = new Map<string, RegExp>();

function compile(source: string): RegExp {
  let re = COMPILED.get(source);
  if (!re) {
    re = new RegExp(source, 'gu');
    COMPILED.set(source, re);
  }
  return re;
}

function patternHits(text: string, source: string, lang: string, max: number): Hit[] {
  const re = compile(source);
  re.lastIndex = 0;
  const hits: Hit[] = [];
  for (let m = re.exec(text); m !== null && hits.length < max; m = re.exec(text)) {
    hits.push({ start: m.index, end: m.index + m[0].length, lang, kind: 'pattern' });
  }
  return hits;
}

/**
 * Finds matches of a keyword list in every language, earliest first, without overlaps.
 * At most `max` hits are returned, so the cost does not grow with the number of matches.
 */
export function scanList(ctx: RuleContext, name: ListName, max = 5): Hit[] {
  const all: Hit[] = [];
  for (const lang of LANGUAGES) {
    const list = ctx.ruleset.lists[name]?.[lang];
    if (!list) continue;
    for (const phrase of list.phrases) all.push(...phraseHits(ctx.text, phrase, lang, max));
    for (const source of list.patterns) all.push(...patternHits(ctx.text, source, lang, max));
  }
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Hit[] = [];
  for (const hit of all) {
    const last = out[out.length - 1];
    if (last && hit.start < last.end) continue;
    out.push(hit);
    if (out.length >= max) break;
  }
  return out;
}

const isStop = (text: string, i: number): boolean =>
  STOPS.includes(text.charAt(i)) && (i + 1 >= text.length || text.charAt(i + 1) === ' ');

/** Start and end offsets of the sentence that contains the span. */
export function sentenceRange(text: string, start: number, end: number): [number, number] {
  let s = start;
  for (const floor = Math.max(0, start - SENTENCE_REACH); s > floor; s--) {
    if (isStop(text, s - 1)) break;
  }
  let e = end;
  for (const ceil = Math.min(text.length, end + SENTENCE_REACH); e < ceil; e++) {
    if (isStop(text, e)) break;
  }
  return [s, e];
}

/** True when a benign cue sits in the same sentence, within the configured distance. */
export function hasBenignCue(ctx: RuleContext, hit: Hit, benign: readonly Hit[]): boolean {
  const [s, e] = sentenceRange(ctx.text, hit.start, hit.end);
  const reach = ctx.ruleset.thresholds.benignWindow;
  const lo = Math.max(s, hit.start - reach);
  const hi = Math.min(e, hit.end + reach);
  return benign.some((b) => b.start >= lo && b.end <= hi);
}

/** The matches whose sentence has no benign cue. */
export function withoutBenign(
  ctx: RuleContext,
  hits: readonly Hit[],
  benign: readonly Hit[],
): Hit[] {
  return hits.filter((hit) => !hasBenignCue(ctx, hit, benign));
}

/** True when any cue in `cues` appears in the same sentence as `hit`. */
export function inSameSentence(ctx: RuleContext, hit: Hit, cues: readonly Hit[]): boolean {
  const [s, e] = sentenceRange(ctx.text, hit.start, hit.end);
  return cues.some((c) => c.start >= s && c.end <= e);
}

/** True when a request verb ("send", "share") appears in the same sentence as the hit. */
export function hasRequestVerb(ctx: RuleContext, hit: Hit, verbs: readonly Hit[]): boolean {
  return inSameSentence(ctx, hit, verbs);
}
