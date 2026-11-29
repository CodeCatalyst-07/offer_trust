// Writes docs/OUTCOMES.md from the action tables. Run `npm run docs:outcomes` after changing
// the action tables, the hard stops or the verification results.
// tests/core/outcomes.test.ts fails if the file is stale.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderOutcomesDoc } from '../../src/core/index.js';

const target = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'OUTCOMES.md');
writeFileSync(target, renderOutcomesDoc(), 'utf8');
console.log(`Wrote ${target}`);
