// Writes docs/CASE-STATES.md from src/core/cases. Run `npm run docs:cases` after changing
// case states or transitions. tests/core/case-states-doc.test.ts fails if the file is stale.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderCaseStatesDoc } from '../../src/core/index.js';

const target = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'CASE-STATES.md');
writeFileSync(target, renderCaseStatesDoc(), 'utf8');
console.log(`Wrote ${target}`);
