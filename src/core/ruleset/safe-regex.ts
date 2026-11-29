// Static check that a regex from the ruleset cannot backtrack badly. The backtracking engine
// in V8 is not linear in general, so patterns that come from data are limited to a safe subset:
//
//  - no `*`, `+` or `{n,}`: every repeat has a small upper bound (so no pattern can scan the
//    whole text from every start position),
//  - a repeated group (more than one repetition) may not contain another repeat or an
//    alternation (the nested-quantifier and `(a|a)*` families),
//  - no back-references and no look-around,
//  - at most 8 repeat operators and 200 characters.
//
// Together these bound the work per start position by a constant, so total work is linear in
// the text length. Every pattern is also run against 100,000 character adversarial inputs in
// the tests.

export const MAX_PATTERN_CHARS = 200;
export const MAX_REPEAT = 80;
export const MAX_REPEAT_OPERATORS = 8;

interface Frame {
  hasRepeat: boolean;
  hasAlternation: boolean;
}

const BOUNDED = /^\{(\d{1,3})(?:,(\d{0,3}))?\}/u;

/** Returns a list of problems. An empty list means the pattern is accepted. */
export function regexProblems(source: string): string[] {
  const problems: string[] = [];
  if (source.length === 0) return ['pattern is empty'];
  if (source.length > MAX_PATTERN_CHARS)
    problems.push(`pattern is longer than ${MAX_PATTERN_CHARS} characters`);
  try {
    if (new RegExp(source, 'iu').test('')) problems.push('pattern can match the empty string');
  } catch {
    return [...problems, 'pattern does not compile'];
  }

  const stack: Frame[] = [{ hasRepeat: false, hasAlternation: false }];
  // Mutable parser state lives in one object because `repeat` updates it from a closure.
  const st: { lastGroup: Frame | null; afterRepeat: boolean; operators: number } = {
    lastGroup: null,
    afterRepeat: false,
    operators: 0,
  };

  const repeat = (max: number): void => {
    st.operators++;
    const top = stack[stack.length - 1];
    if (max > 1 && st.lastGroup && (st.lastGroup.hasRepeat || st.lastGroup.hasAlternation)) {
      problems.push('a repeated group contains a repeat or an alternation');
    }
    if (top) top.hasRepeat = true;
    st.lastGroup = null;
    st.afterRepeat = true;
  };

  let i = 0;
  while (i < source.length) {
    const ch = source.charAt(i);
    const wasAfterRepeat = st.afterRepeat;
    st.afterRepeat = false;
    if (ch === '\\') {
      const next = source.charAt(i + 1);
      if (/[1-9]/u.test(next) || next === 'k') problems.push('back-references are not allowed');
      st.lastGroup = null;
      i += 2;
    } else if (ch === '[') {
      i++;
      while (i < source.length && source.charAt(i) !== ']') i += source.charAt(i) === '\\' ? 2 : 1;
      i++;
      st.lastGroup = null;
    } else if (ch === '(') {
      if (/^\(\?(?:=|!|<=|<!)/u.test(source.slice(i, i + 4)))
        problems.push('look-around is not allowed');
      stack.push({ hasRepeat: false, hasAlternation: false });
      if (source.startsWith('(?:', i)) i += 3;
      else if (source.startsWith('(?<', i)) i = Math.max(source.indexOf('>', i), i + 2) + 1;
      else i++;
      st.lastGroup = null;
    } else if (ch === ')') {
      st.lastGroup = stack.length > 1 ? (stack.pop() ?? null) : null;
      i++;
    } else if (ch === '|') {
      const top = stack[stack.length - 1];
      if (top) top.hasAlternation = true;
      st.lastGroup = null;
      i++;
    } else if (ch === '*' || ch === '+') {
      problems.push(`unbounded repeat "${ch}" is not allowed; use {m,n}`);
      repeat(Number.POSITIVE_INFINITY);
      i++;
    } else if (ch === '?') {
      if (!wasAfterRepeat) repeat(1);
      i++;
    } else if (ch === '{') {
      const m = BOUNDED.exec(source.slice(i, i + 12));
      if (m) {
        const hasComma = m[0].includes(',');
        const max = hasComma
          ? m[2] === ''
            ? Number.POSITIVE_INFINITY
            : Number(m[2])
          : Number(m[1]);
        if (!Number.isFinite(max)) problems.push('open-ended {n,} is not allowed');
        else if (max > MAX_REPEAT) problems.push(`repeat bound above ${MAX_REPEAT}`);
        repeat(max);
        i += m[0].length;
      } else {
        st.lastGroup = null;
        i++;
      }
    } else {
      st.lastGroup = null;
      i++;
    }
  }
  if (st.operators > MAX_REPEAT_OPERATORS)
    problems.push(`more than ${MAX_REPEAT_OPERATORS} repeat operators`);
  return [...new Set(problems)];
}
