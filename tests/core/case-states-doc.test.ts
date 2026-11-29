import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderCaseStatesDoc } from '../../src/core/index.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

describe('docs/CASE-STATES.md', () => {
  it('is generated from src/core/cases and is not stale (run `npm run docs:cases` to refresh)', () => {
    expect(readFileSync(join(root, 'docs/CASE-STATES.md'), 'utf8')).toBe(renderCaseStatesDoc());
  });
});
