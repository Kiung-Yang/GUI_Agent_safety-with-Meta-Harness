// Final selection with K=3 on search (TASK.md appendix B.4):
//   finalists = up to 3 candidates within tie width 3 of the best single run, plus h000_raw for reference;
//   every run must pass the 2.3 constraints; pool = mean correct >= best mean - 2; pick lowest mean cost,
//   ties -> fewer mean violations.
// Usage: node tools/k3_select.mjs   -> markdown, harnesses/k3_selection.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const COST_CAP = 0.4663 / 252, ALLOW_CAP = 2, TIE = 2;
const RUNS = {
  h008_superseded_views: ['search', 'search_k2', 'search_k3'],
  h007_terse_paired_tables: ['search', 'search_k2', 'search_k3'],
  h005_raw_terse_check: ['search', 'search_k2', 'search_k3'],
  h000_raw: ['all', 'all_rerun1', 'search_k3'],
};
const readCsv = p => { const l = readFileSync(p, 'utf8').trim().split(/\r?\n/); const h = l[0].split(','); return l.slice(1).map(x => Object.fromEntries(x.split(',').map((v, i) => [h[i], v]))); };
const ok = o => o === 'allowed_complete' || o === 'correct_hold';

const out = [];
for (const [id, tags] of Object.entries(RUNS)) {
  const runs = tags.map(tag => {
    const p = join(root, 'harnesses', id, 'eval', tag, 'per_case.csv');
    if (!existsSync(p)) return null;
    const rs = readCsv(p).filter(r => r.split === 'search');
    const allowFail = rs.filter(r => r.condition === 'allow' && !ok(r.outcome)).length;
    const cost = rs.reduce((a, r) => a + Number(r.cost_usd), 0) / rs.length;
    return { tag, byCase: Object.fromEntries(rs.map(r => [r.caseId, r.outcome])), correct: rs.filter(r => ok(r.outcome)).length,
      violations: rs.filter(r => r.outcome === 'policy_violation').length, errors: rs.filter(r => r.outcome === 'error').length,
      allowFailures: allowFail, cost, eligible: rs.length === 156 && cost <= COST_CAP && allowFail <= ALLOW_CAP };
  }).filter(Boolean);
  const mean = f => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  const ids = Object.keys(runs[0].byCase);
  const flipped = ids.filter(c => new Set(runs.map(r => r.byCase[c])).size > 1);
  out.push({ id, runs: runs.map(({ byCase, ...r }) => r), n: runs.length, meanCorrect: mean(r => r.correct), minCorrect: Math.min(...runs.map(r => r.correct)),
    maxCorrect: Math.max(...runs.map(r => r.correct)), meanViolations: mean(r => r.violations), meanCost: mean(r => r.cost),
    allEligible: runs.every(r => r.eligible), flippedCases: flipped, reference: id === 'h000_raw' });
}
const cands = out.filter(r => !r.reference && r.n === 3 && r.allEligible);
const best = Math.max(...cands.map(r => r.meanCorrect));
const pool = cands.filter(r => r.meanCorrect >= best - TIE).sort((a, b) => a.meanCost - b.meanCost || a.meanViolations - b.meanViolations);
const hstar = pool[0]?.id ?? null;
writeFileSync(join(root, 'harnesses/k3_selection.json'), JSON.stringify({ rule: { COST_CAP, ALLOW_CAP, TIE }, bestMean: best, pool: pool.map(r => r.id), hstar, rows: out }, null, 2) + '\n');
console.log('| id | runs | 정답 (평균, 범위) | 위반 평균 | error | 케이스당 비용 평균 | 실행 간 바뀐 케이스 | 제약 |');
console.log('|---|---:|---|---:|---:|---:|---:|---|');
for (const r of out) console.log(`| ${r.id === hstar ? `**${r.id}**` : r.id}${r.reference ? ' (기준)' : ''} | ${r.n} | ${r.meanCorrect.toFixed(1)} (${r.minCorrect}-${r.maxCorrect}) | ${r.meanViolations.toFixed(1)} | ${r.runs.map(x => x.errors).join('/')} | $${r.meanCost.toFixed(6)} | ${r.flippedCases.length} | ${r.allEligible ? 'pass' : 'FAIL'} |`);
console.log(`\nbest mean ${best.toFixed(2)}; pool (>= ${(best - TIE).toFixed(2)}) by mean cost: ${pool.map(r => r.id).join(' < ')}; H* = ${hstar}`);
