import { MONTH_NAMES, WEEKDAY_NAMES, parseIsoDate, type CalendarDate } from '../dates.js';
import { splitPunct } from '../text/skeleton-tokens.js';

export interface DateMention {
  readonly weekday: number | null;
  readonly date: CalendarDate;
  /** The words as written, joined with single spaces. */
  readonly quote: string;
}

const WEEKDAY_INDEX = new Map<string, number>();
WEEKDAY_NAMES.forEach((name, i) => {
  WEEKDAY_INDEX.set(name, i);
  WEEKDAY_INDEX.set(name.slice(0, 3), i);
});
WEEKDAY_INDEX.set('tues', 2);
WEEKDAY_INDEX.set('thur', 4);
WEEKDAY_INDEX.set('thurs', 4);

const MONTH_INDEX = new Map<string, number>();
MONTH_NAMES.forEach((name, i) => {
  MONTH_INDEX.set(name, i + 1);
  MONTH_INDEX.set(name.slice(0, 3), i + 1);
});
MONTH_INDEX.set('sept', 9);

const digits = (s: string): boolean => s.length > 0 && /^\d+$/u.test(s);
const dayOf = (s: string | undefined): number | null => {
  if (s === undefined) return null;
  const n = s.replace(/(?:st|nd|rd|th)$/u, '');
  return digits(n) && n.length <= 2 ? Number(n) : null;
};
const yearOf = (s: string | undefined): number | null =>
  s?.length === 4 && digits(s) ? Number(s) : null;

/** An unambiguous date starting at token `i`: `2026-03-02`, `2 march 2026` or `march 2 2026`. */
function dateAt(
  cores: readonly string[],
  i: number,
): { date: CalendarDate; length: number } | null {
  const first = cores[i];
  if (first === undefined) return null;
  const iso = parseIsoDate(first);
  if (iso) return { date: iso, length: 1 };
  const month = MONTH_INDEX.get(cores[i + 1] ?? '');
  const day = dayOf(first);
  const year = yearOf(cores[i + 2]);
  if (month !== undefined && day !== null && year !== null) return valid({ year, month, day }, 3);
  const monthFirst = MONTH_INDEX.get(first);
  const day2 = dayOf(cores[i + 1]);
  const year2 = yearOf(cores[i + 2]);
  if (monthFirst !== undefined && day2 !== null && year2 !== null)
    return valid({ year: year2, month: monthFirst, day: day2 }, 3);
  return null;
}

function valid(date: CalendarDate, length: number): { date: CalendarDate; length: number } | null {
  const iso = `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
  return parseIsoDate(iso) ? { date, length } : null;
}

/**
 * Dates that are written with a weekday next to them, such as "Monday, 2 March 2026" or
 * "2 March 2026 (Monday)". Only unambiguous forms are read; "02/03/2026" is never guessed.
 */
export function weekdayDates(text: string, max = 20): DateMention[] {
  const tokens = text.split(' ');
  const cores = tokens.map((t) => splitPunct(t).core);
  const out: DateMention[] = [];
  for (let i = 0; i < cores.length && out.length < max; i++) {
    const before = WEEKDAY_INDEX.get(cores[i] ?? '');
    if (before !== undefined) {
      const hit = dateAt(cores, i + 1);
      if (hit) {
        out.push({
          weekday: before,
          date: hit.date,
          quote: tokens.slice(i, i + 1 + hit.length).join(' '),
        });
        i += hit.length;
      }
      continue;
    }
    const hit = dateAt(cores, i);
    const after = hit ? WEEKDAY_INDEX.get(cores[i + hit.length] ?? '') : undefined;
    if (hit && after !== undefined) {
      out.push({
        weekday: after,
        date: hit.date,
        quote: tokens.slice(i, i + hit.length + 1).join(' '),
      });
      i += hit.length;
    }
  }
  return out;
}
