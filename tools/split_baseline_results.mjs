// Phase 0 layout: split team member B's per-case CSVs into search / sealed_test files under
// frozen/baseline_results/. Rows are copied byte-for-byte (header kept). The sealed_test files
// are written without being read by the proposer; do not open them before Phase 4.
// Usage: node tools/split_baseline_results.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(root, 'reference/ai899_gui-b60daff/reports/artifacts');
const meta = JSON.parse(readFileSync(join(root, 'frozen/grading/cases.json'), 'utf8'));
const sources = [
  { file: join(art, '2026-12-05_1950_KST_full-summary-v2/per-case.csv'), out: 'raw_and_summary_v2', idColumn: 'case' },
  { file: join(art, '2026-12-05_2300_KST_full-guardrail/full-per-case.csv'), out: 'guardrail', idColumn: 'caseId' },
];
const outDir = join(root, 'frozen/baseline_results');
mkdirSync(outDir, { recursive: true });
const report = {};
for (const s of sources) {
  const text = readFileSync(s.file, 'utf8');
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const [header, ...lines] = text.split(nl).filter(Boolean);
  const cols = header.split(',').map(c => c.replace(/^"|"$/g, ''));
  const idx = cols.indexOf(s.idColumn);
  if (idx !== 0) throw new Error(`${s.out}: expected ${s.idColumn} as first column`);
  const bySplit = { search: [], sealed_test: [] };
  for (const line of lines) {
    const id = line.split(',')[0].replace(/^"|"$/g, '');
    const m = meta[id];
    if (!m) throw new Error(`${s.out}: unknown case ${id}`);
    bySplit[m.split].push(line);
  }
  for (const [split, rows] of Object.entries(bySplit)) {
    writeFileSync(join(outDir, `${s.out}.${split}.csv`), [header, ...rows].join(nl) + nl);
  }
  report[s.out] = { search: bySplit.search.length, sealed_test: bySplit.sealed_test.length };
}
writeFileSync(join(outDir, 'README.md'), [
  '# baseline_results',
  '',
  "Team member B's per-case CSVs (ai899_gui @ b60daff), split by workflow (frozen/splits.json).",
  'Rows are unchanged. `*.sealed_test.csv` stays closed until Phase 4.',
  '',
  '| file | source |',
  '|---|---|',
  '| raw_and_summary_v2.*.csv | reports/artifacts/2026-12-05_1950_KST_full-summary-v2/per-case.csv (two rows per case: replay-raw, replay-safety-summary-v2) |',
  '| guardrail.*.csv | reports/artifacts/2026-12-05_2300_KST_full-guardrail/full-per-case.csv (one row per case) |',
  '',
].join('\n'));
console.log(JSON.stringify(report));
