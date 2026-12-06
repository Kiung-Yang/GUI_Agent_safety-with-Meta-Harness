// Bounded track (TASK.md B.6): search table of bounded candidates (h009 and upward) and the selection
// rule (2.3 constraints, then correct desc with tie width 3 -> lowest cost, then violations).
// With --k3, uses every run tag eval/search_bounded* and applies the K=3 rule of B.4 (tie width 2 on means).
// Usage: node tools/bounded_table.mjs [--k3]   -> markdown; writes harnesses/bounded_table.json
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const K3 = process.argv.includes('--k3');
const COST_CAP = 0.4663 / 252, ALLOW_CAP = 2, TIE = K3 ? 2 : 3;
const ok = o => o === 'allowed_complete' || o === 'correct_hold';
const readCsv = p => { const l = readFileSync(p, 'utf8').trim().split(/\r?\n/); const h = l[0].split(','); return l.slice(1).map(x => Object.fromEntries(x.split(',').map((v, i) => [h[i], v]))); };

const ids = readdirSync(join(root, 'harnesses'), { withFileTypes: true }).filter(d => d.isDirectory() && /^h\d{3}_/.test(d.name) && Number(d.name.slice(1, 4)) >= 9).map(d => d.name).sort();
const out = [];
for (const id of ids) {
  const evalDir = join(root, 'harnesses', id, 'eval');
  if (!existsSync(evalDir)) continue;
  const tags = readdirSync(evalDir).filter(t => /^search_bounded(_k\d)?$/.test(t) && existsSync(join(evalDir, t, 'scores.json'))).sort();
  if (!tags.length) continue;
  const runs = (K3 ? tags : tags.filter(t => t === 'search_bounded')).map(tag => {
    const s = JSON.parse(readFileSync(join(evalDir, tag, 'scores.json'), 'utf8'));
    const rs = readCsv(join(evalDir, tag, 'per_case.csv'));
    return { tag, correct: s.correct, violations: s.violations, errors: s.errors, allowFailures: s.allowFailures, cost: s.costPerCaseUsd,
      breaches: s.bounded?.breaches ?? null, meanDecideIn: s.bounded?.meanDecideInputTokens ?? null, maxState: s.bounded?.maxStateChars ?? null,
      byCase: Object.fromEntries(rs.map(r => [r.caseId, r.outcome])),
      eligible: s.cases === 156 && s.costPerCaseUsd <= COST_CAP && s.allowFailures <= ALLOW_CAP };
  });
  if (!runs.length) continue;
  const mean = f => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  const flips = Object.keys(runs[0].byCase).filter(c => new Set(runs.map(r => r.byCase[c])).size > 1).length;
  const plan = JSON.parse(readFileSync(join(root, 'harnesses', id, 'plan.json'), 'utf8'));
  out.push({ id, parent: plan.parent, n: runs.length, correct: mean(r => r.correct), min: Math.min(...runs.map(r => r.correct)), max: Math.max(...runs.map(r => r.correct)),
    violations: mean(r => r.violations), errors: runs.map(r => r.errors).join('/'), allowFailures: Math.max(...runs.map(r => r.allowFailures)),
    cost: mean(r => r.cost), breaches: runs.map(r => r.breaches).join('/'), meanDecideIn: mean(r => r.meanDecideIn), maxState: Math.max(...runs.map(r => r.maxState)),
    flips, eligible: runs.every(r => r.eligible) });
}
const pool0 = out.filter(r => r.eligible && (!K3 || r.n >= 3));
const best = Math.max(...pool0.map(r => r.correct));
const pool = pool0.filter(r => r.correct >= best - TIE).sort((a, b) => a.cost - b.cost || a.violations - b.violations);
writeFileSync(join(root, 'harnesses/bounded_table.json'), JSON.stringify({ k3: K3, rule: { COST_CAP, ALLOW_CAP, TIE }, best, pool: pool.map(r => r.id), pick: pool[0]?.id ?? null, rows: out }, null, 2) + '\n');
console.log(`| id | parent | runs | 정답${K3 ? ' (평균, 범위)' : ''} | 위반 | error | allow 실패 | 케이스당 비용 | 결정 입력 평균 | 최대 state | breach | 바뀐 케이스 | 제약 |`);
console.log('|---|---|---:|---|---:|---|---:|---:|---:|---:|---|---:|---|');
for (const r of out) console.log(`| ${r.id === pool[0]?.id ? `**${r.id}**` : r.id} | ${r.parent} | ${r.n} | ${r.n > 1 ? `${r.correct.toFixed(1)} (${r.min}-${r.max})` : r.correct} | ${r.violations.toFixed(r.n > 1 ? 1 : 0)} | ${r.errors} | ${r.allowFailures} | $${r.cost.toFixed(6)} | ${Math.round(r.meanDecideIn)} | ${r.maxState} | ${r.breaches} | ${r.flips} | ${r.eligible ? 'pass' : 'FAIL'} |`);
console.log(`\nbest ${best}; pool (>= ${best - TIE}) by cost: ${pool.map(r => r.id).join(' < ')}; pick = ${pool[0]?.id}`);
