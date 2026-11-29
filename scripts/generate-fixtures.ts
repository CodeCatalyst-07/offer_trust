// Writes the synthetic fixture letters and their labels to fixtures/.
// Imports only src/shared (through scripts/lib), so labels cannot come from running src/core.
// Everything is deterministic: running it twice gives identical files.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixtures, renderFixtureFiles } from './lib/fixtures/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

for (const folder of ['letters', 'labels']) {
  mkdirSync(join(root, folder), { recursive: true });
  for (const name of readdirSync(join(root, folder))) rmSync(join(root, folder, name));
}

const files = renderFixtureFiles(buildFixtures());
for (const file of files) writeFileSync(join(root, file.path), file.content, 'utf8');
console.log(`Wrote ${files.length / 2} fixtures to ${root}`);
