import { MAX_INPUT_CHARS } from '../limits.js';

export interface Truncated {
  readonly text: string;
  readonly truncated: boolean;
}

/**
 * Cuts `input` to at most `max` UTF-16 code units and reports whether anything was cut.
 * A cut never leaves half of a surrogate pair at the end.
 */
export function truncate(input: string, max: number = MAX_INPUT_CHARS): Truncated {
  if (input.length <= max) return { text: input, truncated: false };
  let end = max;
  const last = input.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return { text: input.slice(0, end), truncated: true };
}
