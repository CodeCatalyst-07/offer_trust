import type { Clock } from './types.js';

/**
 * Structured log fields. Only scalar values are allowed on purpose: log ids, codes and counts,
 * never request bodies, emails, names or compensation data.
 */
export type LogFields = Readonly<Record<string, string | number | boolean | undefined>>;

export interface Logger {
  info(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

/** One JSON object per line, the format Vercel runtime logs index well. */
export function createJsonLogger(
  clock: Clock,
  write: (level: 'info' | 'error', line: string) => void = (level, line) => {
    if (level === 'error') console.error(line);
    else console.log(line);
  },
): Logger {
  const emit = (level: 'info' | 'error', event: string, fields: LogFields = {}): void => {
    write(level, JSON.stringify({ level, event, time: clock().toISOString(), ...fields }));
  };
  return {
    info: (event, fields) => {
      emit('info', event, fields);
    },
    error: (event, fields) => {
      emit('error', event, fields);
    },
  };
}
