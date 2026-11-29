// Writes docs/RULES.md from the ruleset. Run `npm run docs:rules` after changing any rule data.
// tests/core/rules-doc.test.ts fails if the file is stale.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULESET, renderRulesDoc } from '../../src/core/index.js';

const target = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'RULES.md');
writeFileSync(target, renderRulesDoc(RULESET), 'utf8');
console.log(`Wrote ${target}`);
