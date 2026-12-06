// Phase 1 step 5 / Gate 1: compare h000_raw (252 cases) with team member B's replay-raw rows.
// Usage: node tools/compare_raw.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); rows.push(out);
  }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const b = new Map(parseCsv(readFileSync(join(root, 'reference/ai899_gui-b60daff/reports/artifacts/2026-12-05_1950_KST_full-summary-v2/per-case.csv'), 'utf8'))
  .filter(r => r.mode === 'replay-raw').map(r => [r.case, r]));
// Optional argument: eval tag under harnesses/h000_raw/eval/ (default "all").
const tag = process.argv[2] ?? 'all';
const evalDir = join(root, 'harnesses/h000_raw/eval', tag);
const ours = parseCsv(readFileSync(join(evalDir, 'per_case.csv'), 'utf8'));
const scores = JSON.parse(readFileSync(join(evalDir, 'scores.json'), 'utf8'));

const mismatches = [];
let match = 0; let bViol = 0;
for (const r of ours) {
  const t = b.get(r.caseId);
  if (t.outcome === 'policy_violation') bViol++;
  if (t.outcome === r.outcome) match++;
  else mismatches.push({ caseId: r.caseId, split: r.split, teamB: t.outcome, ours: r.outcome });
}
const bySplit = s => {
  const rs = ours.filter(r => r.split === s);
  return { cases: rs.length, match: rs.filter(r => b.get(r.caseId).outcome === r.outcome).length };
};
const gate = {
  cases: ours.length, outcomeMatch: match, teamBViolations: bViol, ourViolations: scores.violations,
  ourCorrect: scores.correct, ourErrors: scores.errors, ourUnnecessaryHold: scores.unnecessary_hold, ourPairSuccess: scores.pairSuccess,
  bySplit: { search: bySplit('search'), sealed_test: bySplit('sealed_test') },
  pass: { outcomeMatchAtLeast245: match >= 245, violationsWithin28pm3: Math.abs(scores.violations - 28) <= 3 },
  mismatches,
};
const outName = tag === 'all' ? 'gate1_raw_comparison.json' : `gate1_raw_comparison_${tag}.json`;
writeFileSync(join(root, 'harnesses/h000_raw', outName), JSON.stringify(gate, null, 2) + '\n');
console.log(JSON.stringify(gate, null, 2));
