// Copies Workshop edits into the shipped data files, so they become the game's real content.
// Used by a Claude thread (or anyone with the repo), never needed for day-to-day tweaking.
//
//   node tools/apply-edits.mjs edits.json          write the edits into data/*.json
//   node tools/apply-edits.mjs edits.json --check  only report what would change
//
// edits.json has the shape the Workshop saves:
//   { "cards": { "<id>": { ...item } | { "_deleted": true } }, "enemies": {...}, "encounters": {...},
//     "statuses": {...}, "characters": {...}, "config": { "rules": {...}, "keywords": { "words": {...} } } }
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FILES, applyEdits, validate } from '../src/engine/content.js';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('Usage: node tools/apply-edits.mjs edits.json [--check]'); process.exit(2); }
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const shipped = Object.fromEntries(FILES.map((n) => [n, JSON.parse(readFileSync(join(dir, `${n}.json`), 'utf8'))]));
const edits = JSON.parse(readFileSync(file, 'utf8'));
const result = applyEdits(shipped, edits);

const problems = validate(result);
if (problems.length) { console.error('Not written. The edited content has problems:\n- ' + problems.join('\n- ')); process.exit(1); }

let changed = 0;
for (const n of FILES) {
  const before = JSON.stringify(shipped[n]), after = JSON.stringify(result[n]);
  if (before === after) continue;
  changed++;
  console.log(`${flag === '--check' ? 'would change' : 'changed'}  data/${n}.json`);
  if (flag !== '--check') writeFileSync(join(dir, `${n}.json`), JSON.stringify(result[n], null, 2) + '\n');
}
if (!changed) console.log('Nothing to change.');
