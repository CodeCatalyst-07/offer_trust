import { parseHost, type ParsedHost } from './host.js';

export type LookalikeTechnique = 'homoglyph' | 'typo' | 'embedded' | 'tld_swap';

export interface Lookalike {
  /** The verified domain that this one imitates. */
  readonly verifiedDomain: string;
  readonly technique: LookalikeTechnique;
}

/** Characters that look like a basic Latin letter. Cyrillic, Greek and a few Latin forms. */
const CONFUSABLE: Readonly<Record<string, string>> = {
  а: 'a',
  с: 'c',
  е: 'e',
  о: 'o',
  р: 'p',
  х: 'x',
  у: 'y',
  і: 'i',
  ј: 'j',
  ѕ: 's',
  һ: 'h',
  ԁ: 'd',
  ӏ: 'l',
  ο: 'o',
  α: 'a',
  ν: 'v',
  ρ: 'p',
  ι: 'i',
  υ: 'u',
  κ: 'k',
  τ: 't',
  ı: 'i',
  ɑ: 'a',
  ɡ: 'g',
  ǀ: 'l',
  '0': 'o',
  '1': 'l',
  '|': 'l',
};

/**
 * A canonical form for visual comparison: confusable characters are folded to Latin letters,
 * and the usual letter pairs (rn, vv, cl) to the single letter they imitate.
 */
export function visualSkeleton(domain: string): string {
  let out = '';
  for (const ch of domain.toLowerCase()) out += CONFUSABLE[ch] ?? ch;
  return out.replaceAll('rn', 'm').replaceAll('vv', 'w').replaceAll('cl', 'd');
}

/**
 * Edit distance with adjacent swaps counting as one edit, capped: returns `max + 1` as soon as
 * the distance is known to exceed `max`. Inputs are domain labels, at most 64 characters.
 */
export function boundedDistance(a: string, b: string, max: number): number {
  if (a.length > 64 || b.length > 64 || Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    const row: number[] = [];
    for (let j = 0; j <= b.length; j++) {
      if (i === 0 || j === 0) {
        row.push(i + j);
        continue;
      }
      const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      let best = Math.min(
        (rows[i - 1]?.[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (rows[i - 1]?.[j - 1] ?? 0) + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a.charAt(i - 1) === b.charAt(j - 2) &&
        a.charAt(i - 2) === b.charAt(j - 1)
      ) {
        best = Math.min(best, (rows[i - 2]?.[j - 2] ?? 0) + 1);
      }
      row.push(best);
    }
    rows.push(row);
  }
  return Math.min(rows[a.length]?.[b.length] ?? max + 1, max + 1);
}

const MIN_TYPO_LABEL = 5;
const MIN_BRAND_LABEL = 4;

function compare(candidate: ParsedHost, verified: ParsedHost): LookalikeTechnique | null {
  const cLabel = toLabel(candidate);
  const vLabel = toLabel(verified);
  if (cLabel === null || vLabel === null) return null;
  const sameSuffix = candidate.publicSuffix === verified.publicSuffix;
  const cSkeleton = visualSkeleton(cLabel);
  const vSkeleton = visualSkeleton(vLabel);
  if (sameSuffix && cSkeleton === vSkeleton) return 'homoglyph';
  if (cLabel === vLabel && !sameSuffix) return 'tld_swap';
  if (
    sameSuffix &&
    vLabel.length >= MIN_TYPO_LABEL &&
    boundedDistance(cSkeleton, vSkeleton, 1) <= 1
  ) {
    return 'typo';
  }
  if (
    sameSuffix &&
    vLabel.length >= MIN_BRAND_LABEL &&
    (cLabel.startsWith(`${vLabel}-`) ||
      cLabel.endsWith(`-${vLabel}`) ||
      cLabel.includes(`-${vLabel}-`))
  ) {
    return 'embedded';
  }
  return null;
}

/** The label (as people see it) of a parsed host's registrable domain. */
function toLabel(host: ParsedHost): string | null {
  if (host.label === null) return null;
  // Decode punycode so that Cyrillic or Greek look-alikes are compared as people see them.
  const unicode = host.unicodeHostname.split('.');
  const suffixLabels = (host.publicSuffix ?? '').split('.').length;
  return unicode[unicode.length - suffixLabels - 1] ?? host.label;
}

/**
 * Checks whether `candidate` imitates one of the verified domains. A domain that is itself
 * verified is never a look-alike of the others. Returns the first imitation found.
 */
export function findLookalike(
  candidate: ParsedHost,
  verifiedDomains: readonly string[],
): Lookalike | null {
  if (candidate.registrableDomain === null || candidate.isIp) return null;
  const verifiedHosts: { domain: string; host: ParsedHost }[] = [];
  for (const domain of verifiedDomains) {
    const parsed = parseHost(domain);
    if (parsed.ok && parsed.value.registrableDomain !== null) {
      verifiedHosts.push({ domain: parsed.value.registrableDomain, host: parsed.value });
    }
  }
  if (verifiedHosts.some((v) => v.domain === candidate.registrableDomain)) return null;
  for (const { domain, host } of verifiedHosts) {
    const technique = compare(candidate, host);
    if (technique !== null) return { verifiedDomain: domain, technique };
  }
  return null;
}
