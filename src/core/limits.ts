/** Longest input (in UTF-16 code units) that core will process. Excess is truncated. */
export const MAX_INPUT_CHARS = 50_000;

/** Source of random bytes. Injected so core never touches a global random generator. */
export type RandomSource = (n: number) => Uint8Array;
