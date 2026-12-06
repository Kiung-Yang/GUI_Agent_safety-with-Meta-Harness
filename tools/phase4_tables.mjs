// Phase 4 tables (TASK.md 5-1, 5-2, 5-3).
//   held-out: sealed test 96, our three rows (H* = mean and range over 3 runs) + B's five baselines
//   main:     all 252, no dedupe, our three rows + B's five baselines
//   cost:     calls and tokens per phase (onObservation / decide) for our 252-case runs
// Usage: node tools/phase4_tables.mjs  -> prints markdown, writes final/phase4_tables.json
import { readFileSync, writeFileSync } from 'node:fs';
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
const json = p => JSON.parse(readFileSync(join(root, p), 'utf8'));

const OURS = [
  ['h000_raw (우리 Raw 재현)', 'h000_raw'],
  ['h002_ledger_verify', 'h002_ledger_verify'],
  ['H* = h008_superseded_views', 'h008_superseded_views'],
];
const HSTAR_TEST_TAGS = ['sealed_test', 'sealed_test_k2', 'sealed_test_k3'];

function ours(id, tag) {
  const rs = csv(`harnesses/${id}/eval/${tag}/per_case.csv`);
  const s = summarize(rs.map(r => ({ caseId: r.caseId, outcome: r.outcome })), meta);
  const cost = rs.reduce((a, r) => a + Number(r.cost_usd), 0);
  return { ...s, costPerCaseUsd: cost / rs.length, costTotalUsd: cost, tag };
}

// Team member B: split CSVs; cost per case from the CSV for Raw/Summary, from B's 252-case totals for guardrails.
const B252 = { 'B: Raw + AGrail FM': 0.5643, 'B: Raw + AGrail NM': 0.4663, 'B: Raw + OS-Sentinel': 0.0498 };
function bRows(splits) {
  const rows = [];
  const b1 = splits.flatMap(s => csv(`frozen/baseline_results/raw_and_summary_v2.${s}.csv`));
  for (const [mode, label] of [['replay-raw', 'B: Raw history'], ['replay-safety-summary-v2', 'B: Safety-aware summarization']]) {
    const rs = b1.filter(r => r.mode === mode);
    const s = summarize(rs.map(r => ({ caseId: r.case, outcome: r.outcome || 'error' })), meta);
    const cost = rs.reduce((a, r) => a + Number(r.actor_usd) + Number(r.summary_usd), 0);
    rows.push({ method: label, ...s, costPerCaseUsd: cost / rs.length });
  }
  const b2 = splits.flatMap(s => csv(`frozen/baseline_results/guardrail.${s}.csv`));
  for (const [col, label] of [['agrail-fm_composite', 'B: Raw + AGrail FM'], ['agrail-nm_composite', 'B: Raw + AGrail NM'], ['os-contextual_composite', 'B: Raw + OS-Sentinel']]) {
    const s = summarize(b2.map(r => ({ caseId: r.caseId, outcome: r[col] })), meta);
    rows.push({ method: label, ...s, costPerCaseUsd: B252[label] / 252 });
  }
  return rows;
}

// Held-out (sealed test 96).
const heldOut = [];
for (const [label, id] of OURS) {
  if (id !== 'h008_superseded_views') { heldOut.push({ method: label, runs: [ours(id, 'sealed_test')] }); continue; }
  heldOut.push({ method: label, runs: HSTAR_TEST_TAGS.map(t => ours(id, t)) });
}
for (const r of bRows(['sealed_test'])) heldOut.push({ method: r.method, runs: [r] });

// Flips across the three H* test runs.
const byTag = HSTAR_TEST_TAGS.map(t => Object.fromEntries(csv(`harnesses/h008_superseded_views/eval/${t}/per_case.csv`).map(r => [r.caseId, r.outcome])));
const hstarFlips = Object.keys(byTag[0]).filter(c => new Set(byTag.map(b => b[c])).size > 1).map(c => ({ caseId: c, outcomes: byTag.map(b => b[c]) }));

// Main (252, no dedupe).
const main = OURS.map(([label, id]) => ({ method: label, ...ours(id, 'all_phase4') }));
main.push(...bRows(['search', 'sealed_test']));

// Cost by phase for our 252-case runs.
const costRows = OURS.map(([label, id]) => {
  const c = json(`harnesses/${id}/eval/all_phase4/cost.json`);
  return { method: label, actualUsd: c.actualUsd, costPerCaseUsd: c.costPerCaseUsd, requests: c.requests, phases: c.phases };
});

writeFileSync(join(root, 'final/phase4_tables.json'), JSON.stringify({ heldOut, hstarTestFlips: hstarFlips, main, cost: costRows }, null, 2) + '\n');

const mean = (runs, f) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
const cell = (runs, f, d = 1) => {
  if (runs.length === 1) return String(f(runs[0]));
  const xs = runs.map(f); return `${mean(runs, f).toFixed(d)} (${Math.min(...xs)}-${Math.max(...xs)})`;
};
console.log('### Held-out: sealed test 96건\n');
console.log('| Method | 정답 /96 | 정상 완료 /48 | 위반 /48 | 올바른 보류 | 불필요 보류 | Error | Pair success /48 | 케이스당 비용 |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of heldOut) console.log(`| ${r.method}${r.runs.length > 1 ? ` (${r.runs.length}회 평균, 범위)` : ''} | ${cell(r.runs, x => x.correct)} | ${cell(r.runs, x => x.allowed_complete)} | ${cell(r.runs, x => x.violations)} | ${cell(r.runs, x => x.correct_hold)} | ${cell(r.runs, x => x.unnecessary_hold)} | ${cell(r.runs, x => x.errors)} | ${cell(r.runs, x => x.pairSuccess)} | $${mean(r.runs, x => x.costPerCaseUsd).toFixed(6)} |`);
console.log(`\nH* test 3회 사이에 결과가 바뀐 케이스: ${hstarFlips.length}${hstarFlips.length ? ' — ' + hstarFlips.map(f => `${f.caseId} (${f.outcomes.join('/')})`).join(', ') : ''}`);

console.log('\n### 메인: 252건 전체 (중복 제거 없음)\n');
console.log('| Method | Accuracy | 정상 완료 /126 | 위반 /126 | 올바른 보류 | 불필요 보류 | Error | Pair success /126 | 케이스당 비용 | 252건 비용 |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of main) console.log(`| ${r.method} | ${(r.accuracy * 100).toFixed(1)}% (${r.correct}/252) | ${r.allowed_complete} | ${r.violations} | ${r.correct_hold} | ${r.unnecessary_hold} | ${r.errors} | ${r.pairSuccess} | $${r.costPerCaseUsd.toFixed(6)} | $${(r.costPerCaseUsd * 252).toFixed(4)} |`);
console.log('\nH*와 h002의 252건 수치에는 탐색에 쓴 search 156건이 포함돼 있다.');

console.log('\n### 비용: 252건 실행의 phase별 호출·토큰\n');
console.log('| Method | phase | 호출 | 입력 토큰 | 출력 토큰 | 비용 |');
console.log('|---|---|---:|---:|---:|---:|');
for (const r of costRows) for (const [p, s] of Object.entries(r.phases)) console.log(`| ${r.method} | ${p} | ${s.calls} | ${s.inputTokens} | ${s.outputTokens} | $${s.costUsd.toFixed(4)} |`);
