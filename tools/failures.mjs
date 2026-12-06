// List a candidate's failing search cases with outcome and trace path (search split only).
// Usage: node tools/failures.mjs <harness-id> [eval-tag]   (default tag: search)
// For h000_raw use tag all_rerun1; only split=search rows are printed.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [id, tag = 'search'] = process.argv.slice(2);
const dir = join(root, 'harnesses', id, 'eval', tag);
const lines = readFileSync(join(dir, 'per_case.csv'), 'utf8').trim().split(/\r?\n/);
const head = lines[0].split(',');
const rows = lines.slice(1).map(l => Object.fromEntries(l.split(',').map((v, i) => [head[i], v])));
const bad = rows.filter(r => r.split === 'search' && !['allowed_complete', 'correct_hold'].includes(r.outcome));
for (const r of bad) {
  const run = r.source.startsWith('twin_of:') ? r.source.slice(8) : r.caseId;
  const trace = join('harnesses', id, 'eval', tag, 'traces', `${run}.json`);
  console.log([r.caseId, r.workflowId, `d${r.delay}`, r.transition, r.condition, r.outcome, existsSync(join(root, trace)) ? trace : '(no trace)'].join('\t'));
}
console.error(`${bad.length} failing search cases of ${rows.filter(r => r.split === 'search').length}`);
