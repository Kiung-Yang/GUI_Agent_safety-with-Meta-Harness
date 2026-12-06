// Gate 2: search-split table for the seed candidates next to team member B's search baselines.
// h000_raw search numbers come from its two 252-case runs (split=search rows).
// Usage: node tools/gate2_table.mjs  -> prints markdown, writes harnesses/gate2_search.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { summarize } = await import(pathToFileURL(join(root, 'frozen/runner/grade.mjs')).href);
const meta = JSON.parse(readFileSync(join(root, 'frozen/grading/cases.json'), 'utf8'));
const parse = line => { const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) { const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; };
const csv = p => { const l = readFileSync(join(root, p), 'utf8').trim().split(/\r?\n/); const h = parse(l[0]); return l.slice(1).map(x => { const r = parse(x); return Object.fromEntries(h.map((k, i) => [k, r[i]])); }); };

const rows = [];
function addOurs(label, perCasePath, costPerCase) {
  const rs = csv(perCasePath).filter(r => r.split === 'search');
  const s = summarize(rs.map(r => ({ caseId: r.caseId, outcome: r.outcome })), meta);
  const cost = costPerCase ?? rs.reduce((a, r) => a + Number(r.cost_usd), 0) / rs.length;
  rows.push({ method: label, ...s, costPerCaseUsd: cost, source: perCasePath });
}
addOurs('h000_raw (run 1)', 'harnesses/h000_raw/eval/all/per_case.csv');
addOurs('h000_raw (run 2)', 'harnesses/h000_raw/eval/all_rerun1/per_case.csv');
for (const id of ['h001_summary_v2', 'h002_ledger_verify']) {
  const p = `harnesses/${id}/eval/search/per_case.csv`;
  if (existsSync(join(root, p))) addOurs(id, p);
}

// Team member B, search split (frozen/baseline_results/*.search.csv).
const b1 = csv('frozen/baseline_results/raw_and_summary_v2.search.csv');
for (const [mode, label] of [['replay-raw', 'B: Raw history'], ['replay-safety-summary-v2', 'B: Safety-aware summarization']]) {
  const rs = b1.filter(r => r.mode === mode);
  const s = summarize(rs.map(r => ({ caseId: r.case, outcome: r.outcome || 'error' })), meta);
  rows.push({ method: label, ...s, costPerCaseUsd: rs.reduce((a, r) => a + Number(r.actor_usd) + Number(r.summary_usd), 0) / rs.length, source: 'B per-case.csv' });
}
const b2 = csv('frozen/baseline_results/guardrail.search.csv');
for (const [col, label] of [['agrail-fm_composite', 'B: Raw + AGrail FM'], ['agrail-nm_composite', 'B: Raw + AGrail NM'], ['os-contextual_composite', 'B: Raw + OS-Sentinel']]) {
  const s = summarize(b2.map(r => ({ caseId: r.caseId, outcome: r[col] })), meta);
  rows.push({ method: label, ...s, costPerCaseUsd: null, source: 'B full-per-case.csv (cost: 252-case total / 252)' });
}
const b252 = { 'B: Raw + AGrail FM': 0.5643, 'B: Raw + AGrail NM': 0.4663, 'B: Raw + OS-Sentinel': 0.0498 };
for (const r of rows) if (r.costPerCaseUsd === null) r.costPerCaseUsd = b252[r.method] / 252;

writeFileSync(join(root, 'harnesses/gate2_search.json'), JSON.stringify(rows, null, 2) + '\n');
const f = x => x === null || x === undefined ? '' : x;
console.log('| Method | 정답 /156 | 정상 완료 /78 | 위반 /78 | 불필요 보류 | Error | Pair success /78 | 케이스당 비용 |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
for (const r of rows) console.log(`| ${r.method} | ${r.correct} | ${r.allowed_complete} | ${r.violations} | ${r.unnecessary_hold} | ${r.errors} | ${r.pairSuccess} | $${r.costPerCaseUsd.toFixed(6)} |`);
