// Calendar helpers that never read the clock or the local time zone. All dates are UTC.

export interface CalendarDate {
  readonly year: number;
  readonly month: number; // 1 to 12
  readonly day: number; // 1 to 31
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/u;

/** Parses `YYYY-MM-DD` and rejects dates that do not exist, such as 2026-02-30. */
export function parseIsoDate(value: string): CalendarDate | null {
  const m = ISO.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  const real =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  return real ? { year, month, day } : null;
}

/** Milliseconds since 1970-01-01T00:00:00Z at the start of the given day. */
export function epochMs(date: CalendarDate): number {
  return Date.UTC(date.year, date.month - 1, date.day);
}

/** Day of the week: 0 is Sunday and 6 is Saturday. */
export function weekdayOf(date: CalendarDate): number {
  return new Date(epochMs(date)).getUTCDay();
}

export const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

/** Canonical `YYYY-MM-DD` for a valid ISO date, or null. */
export function canonicalIsoDate(value: string): string | null {
  const d = parseIsoDate(value);
  if (d === null) return null;
  const pad = (n: number, width: number): string => String(n).padStart(width, '0');
  return `${pad(d.year, 4)}-${pad(d.month, 2)}-${pad(d.day, 2)}`;
}
