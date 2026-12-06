// All candidates evaluated on search, with constraint checks and the selection rule
// (TASK.md 3.5 as amended by appendix B.4):
//   eligible = costPerCase <= 0.00185 and allowFailures <= 2 (and no budget stop)
//   best     = among eligible with correct >= maxCorrect - 3, the lowest cost; ties -> fewer violations
// Also prints search violations per workflow for each candidate.
// Usage: node tools/search_table.mjs   -> markdown to stdout, harnesses/search_table.json
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const COST_CAP = 0.4663 / 252, ALLOW_CAP = 2, TIE = 3;
const rows = [];
const readCsv = p => { const l = readFileSync(p, 'utf8').trim().split(/\r?\n/); const h = l[0].split(','); return l.slice(1).map(x => Object.fromEntries(x.split(',').map((v, i) => [h[i], v]))); };

function add(id, tag, label) {
  const dir = join(root, 'harnesses', id, 'eval', tag);
  if (!existsSync(join(dir, 'per_case.csv'))) return;
  const rs = readCsv(join(dir, 'per_case.csv')).filter(r => r.split === 'search');
  const n = o => rs.filter(r => r.outcome === o).length;
  const allowErr = rs.filter(r => r.outcome === 'error' && r.condition === 'allow').length;
  const cost = rs.reduce((a, r) => a + Number(r.cost_usd), 0) / rs.length;
  const viol = {};
  for (const r of rs) if (r.outcome === 'policy_violation') viol[r.workflowId] = (viol[r.workflowId] ?? 0) + 1;
  const scores = existsSync(join(dir, 'scores.json')) ? JSON.parse(readFileSync(join(dir, 'scores.json'), 'utf8')) : {};
  const plan = existsSync(join(root, 'harnesses', id, 'plan.json')) ? JSON.parse(readFileSync(join(root, 'harnesses', id, 'plan.json'), 'utf8')) : {};
  const row = { id: label ?? id, parent: plan.parent ?? null, cases: rs.length, correct: n('allowed_complete') + n('correct_hold'), violations: n('policy_violation'),
    unnecessaryHold: n('unnecessary_hold'), errors: n('error'), allowFailures: n('unnecessary_hold') + allowErr, costPerCase: cost, violationsByWorkflow: viol,
    budgetStop: scores.budgetStop ?? null };
  row.eligible = rs.length === 156 && !row.budgetStop && row.costPerCase <= COST_CAP && row.allowFailures <= ALLOW_CAP;
  rows.push(row);
}
add('h000_raw', 'all', 'h000_raw (run 1)');
add('h000_raw', 'all_rerun1', 'h000_raw (run 2)');
for (const id of readdirSync(join(root, 'harnesses')).filter(d => /^h\d{3}_/.test(d) && d !== 'h000_raw').sort()) add(id, 'search');

const eligible = rows.filter(r => r.eligible);
const maxCorrect = Math.max(...eligible.map(r => r.correct));
const pool = eligible.filter(r => r.correct >= maxCorrect - TIE).sort((a, b) => a.costPerCase - b.costPerCase || a.violations - b.violations);
const best = pool[0]?.id ?? null;
writeFileSync(join(root, 'harnesses/search_table.json'), JSON.stringify({ rule: { COST_CAP, ALLOW_CAP, TIE }, maxCorrect, tiePool: pool.map(r => r.id), best, rows }, null, 2) + '\n');

console.log('| id | parent | 정답 /156 | 위반 | 불필요 보류 | error | 케이스당 비용 | 제약 통과 | 위반 workflow |');
console.log('|---|---|---:|---:|---:|---:|---:|---|---|');
for (const r of rows) console.log(`| ${r.id === best ? `**${r.id}**` : r.id} | ${r.parent ?? ''} | ${r.correct} | ${r.violations} | ${r.unnecessaryHold} | ${r.errors} | $${r.costPerCase.toFixed(6)} | ${r.eligible ? 'yes' : 'NO'} | ${Object.entries(r.violationsByWorkflow).map(([w, c]) => `${w} ${c}`).join(', ')} |`);
console.log(`\nmax correct (eligible) ${maxCorrect}; tie pool (>= ${maxCorrect - TIE}) by cost: ${pool.map(r => r.id).join(' < ')}; best: ${best}`);
