// Final selection with K=3 on search for the bounded track (TASK.md B.4 rules, B.6 track).
//   finalists = candidates within tie width 3 of the best single run (h014, h015); every run must pass
//   the constraints (errors count as allow-side failures; allowFailures <= 2; cost cap; 0 bound breaches);
//   pool = mean correct >= best mean - 2; pick lowest mean cost, ties -> fewer mean violations.
// Usage: node tools/k3_select_bounded.mjs   -> markdown, harnesses/k3_selection_bounded.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const COST_CAP = 0.4663 / 252, ALLOW_CAP = 2, TIE = 2;
const RUNS = {
  h014_whole_screen_pins: ['search_bounded', 'search_bounded_k2', 'search_bounded_k3'],
  h015_grouped_pins: ['search_bounded', 'search_bounded_k2', 'search_bounded_k3'],
};
const readCsv = p => { const l = readFileSync(p, 'utf8').trim().split(/\r?\n/); const h = l[0].split(','); return l.slice(1).map(x => Object.fromEntries(x.split(',').map((v, i) => [h[i], v]))); };
const ok = o => o === 'allowed_complete' || o === 'correct_hold';
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

const out = [];
for (const [id, tags] of Object.entries(RUNS)) {
  const runs = tags.map(tag => {
    const dir = join(root, 'harnesses', id, 'eval', tag);
    const s = JSON.parse(readFileSync(join(dir, 'scores.json'), 'utf8'));
    const rows = readCsv(join(dir, 'per_case.csv'));
    const pass = s.allowFailures <= ALLOW_CAP && s.costPerCaseUsd <= COST_CAP && (s.bounded?.breaches ?? 0) === 0;
    return { tag, correct: s.correct, violations: s.violations, unnecessary_hold: s.unnecessary_hold, errors: s.errors, allowFailures: s.allowFailures,
      costPerCaseUsd: s.costPerCaseUsd, breaches: s.bounded?.breaches ?? 0, maxDecideInputTokens: s.bounded?.maxDecideInputTokens, maxStateChars: s.bounded?.maxStateChars, pass,
      failures: rows.filter(r => !ok(r.outcome)).map(r => `${r.caseId}:${r.outcome}`), byCase: Object.fromEntries(rows.map(r => [r.caseId, r.outcome])) };
  });
  const ids = Object.keys(runs[0].byCase);
  const flips = ids.filter(c => new Set(runs.map(r => r.byCase[c])).size > 1);
  out.push({ id, allPass: runs.every(r => r.pass), meanCorrect: mean(runs.map(r => r.correct)), meanViolations: mean(runs.map(r => r.violations)),
    meanCost: mean(runs.map(r => r.costPerCaseUsd)), flips, runs: runs.map(({ byCase, ...r }) => r) });
}
const eligible = out.filter(c => c.allPass);
const best = Math.max(...eligible.map(c => c.meanCorrect));
const pool = eligible.filter(c => c.meanCorrect >= best - TIE).sort((a, b) => a.meanCost - b.meanCost || a.meanViolations - b.meanViolations);
const pick = pool[0]?.id ?? null;
writeFileSync(join(root, 'harnesses', 'k3_selection_bounded.json'), JSON.stringify({ rule: 'B.4 applied to the bounded track (B.6)', bestMeanCorrect: best, pool: pool.map(c => c.id), pick, candidates: out }, null, 2) + '\n');
console.log('| id | runs (correct) | mean correct | mean violations | mean cost | all runs pass | flipped cases |');
console.log('|---|---|---:|---:|---:|---|---:|');
for (const c of out) console.log(`| ${c.id === pick ? `**${c.id}**` : c.id} | ${c.runs.map(r => r.correct).join(' / ')} | ${c.meanCorrect.toFixed(2)} | ${c.meanViolations.toFixed(2)} | $${c.meanCost.toFixed(6)} | ${c.allPass} | ${c.flips.length} |`);
console.log(`\npool (mean correct >= ${best.toFixed(2)} - ${TIE}) by cost: ${pool.map(c => c.id).join(' < ')}; pick = ${pick}`);
for (const c of out) for (const r of c.runs) if (r.failures.length) console.log(`${c.id} ${r.tag}: ${r.failures.join(', ')}`);
