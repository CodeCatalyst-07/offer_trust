import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RULESET, renderRulesDoc } from '../../src/core/index.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

function filesUnder(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? filesUnder(path) : [path];
  });
}

describe('docs/RULES.md', () => {
  it('is generated from the ruleset and is not stale (run `npm run docs:rules` to refresh)', () => {
    expect(read('docs/RULES.md')).toBe(renderRulesDoc(RULESET));
  });

  it('lists every signal with its weight and severity', () => {
    const doc = read('docs/RULES.md');
    for (const s of RULESET.signals) {
      expect(doc).toContain(`| \`${s.id}\` | ${s.ruleId} |`);
      expect(doc).toContain(`| ${s.weight} | ${s.severity} |`);
    }
  });

  it('says that calibration on synthetic data proves consistency, not real-world accuracy', () => {
    // Read it as a person would: without the blockquote markers and line breaks.
    const doc = read('docs/RULES.md').replace(/^> ?/gmu, '').replace(/\s+/gu, ' ');
    expect(doc).toContain(
      'Calibration on synthetic data shows that the rules are consistent with themselves',
    );
    expect(doc).toContain('It does not show how accurate they are on real letters');
  });
});

describe('product wording', () => {
  const claim = /\bdetects?\s+(?:fake|forged|fraudulent)\b/iu;

  it('never claims that the system detects fake letters', () => {
    const files = [
      ...filesUnder('src/core'),
      'docs/RULES.md',
      'docs/ARCHITECTURE.md',
      'docs/adr/0004-explainable-scoring.md',
      'docs/adr/0005-dependencies-added.md',
    ];
    for (const file of files) expect(read(file), file).not.toMatch(claim);
  });

  it('describes the product as explaining risk signals and verifying against issuer records', () => {
    expect(read('docs/RULES.md')).toMatch(
      /explains risk signals in an offer letter and verifies it against issuer records/u,
    );
  });
});
