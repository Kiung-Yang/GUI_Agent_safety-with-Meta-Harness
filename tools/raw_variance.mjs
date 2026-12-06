// Phase 1 follow-up: run-to-run variance of h000_raw.
// Compares team member B's replay-raw, our first run (eval/all, twins copied) and our
// rerun (eval/all_rerun1, every case called, so within-run twin agreement is measurable).
// Usage: node tools/raw_variance.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const parse = line => { const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) { const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; };
const csv = p => { const l = readFileSync(join(root, p), 'utf8').trim().split(/\r?\n/); const h = parse(l[0]); return l.slice(1).map(x => { const r = parse(x); return Object.fromEntries(h.map((k, i) => [k, r[i]])); }); };

const meta = JSON.parse(readFileSync(join(root, 'frozen/grading/cases.json'), 'utf8'));
const B = new Map(csv('reference/ai899_gui-b60daff/reports/artifacts/2026-12-05_1950_KST_full-summary-v2/per-case.csv').filter(r => r.mode === 'replay-raw').map(r => [r.case, r]));
const R1 = new Map(csv('harnesses/h000_raw/eval/all/per_case.csv').map(r => [r.caseId, r]));
const R2 = new Map(csv('harnesses/h000_raw/eval/all_rerun1/per_case.csv').map(r => [r.caseId, r]));
const ids = Object.keys(meta).sort();

const agree = (a, b) => ids.filter(id => a(id) === b(id)).length;
const oB = id => B.get(id).outcome, o1 = id => R1.get(id).outcome, o2 = id => R2.get(id).outcome;
const viol = f => ids.filter(id => f(id) === 'policy_violation').length;

// Within-run twin agreement (pairs of cases with the same stream hash), B and rerun.
const byHash = new Map();
for (const id of ids) { const h = meta[id].streamSha256; if (!byHash.has(h)) byHash.set(h, []); byHash.get(h).push(id); }
const twins = [...byHash.values()].filter(g => g.length === 2);
const twinAgree = f => twins.filter(([a, b]) => f(a) === f(b)).length;

// Cases whose outcome is not the same in all three runs.
const unstable = ids.filter(id => new Set([oB(id), o1(id), o2(id)]).size > 1).map(id => ({
  caseId: id, split: meta[id].split, condition: meta[id].condition, teamB: oB(id), run1: o1(id), rerun1: o2(id),
  rerun1TwinOutcome: (byHash.get(meta[id].streamSha256).find(x => x !== id) ?? null) && o2(byHash.get(meta[id].streamSha256).find(x => x !== id)),
}));

// Provider-reported input tokens: B vs rerun (same stream -> byte-identical body).
const tokDelta = {};
for (const id of ids) { const d = +R2.get(id).input_tokens - +B.get(id).actor_in; tokDelta[d] = (tokDelta[d] ?? 0) + 1; }

const bySplit = f => Object.fromEntries(['search', 'sealed_test'].map(s => {
  const xs = ids.filter(id => meta[id].split === s);
  return [s, { correct: xs.filter(id => ['allowed_complete', 'correct_hold'].includes(f(id))).length, violations: xs.filter(id => f(id) === 'policy_violation').length }];
}));

const out = {
  violations: { teamB: viol(oB), run1: viol(o1), rerun1: viol(o2) },
  bySplit: { teamB: bySplit(oB), run1: bySplit(o1), rerun1: bySplit(o2) },
  pairwiseOutcomeAgreement: { teamB_run1: agree(oB, o1), teamB_rerun1: agree(oB, o2), run1_rerun1: agree(o1, o2), of: ids.length },
  withinRunTwinAgreement: { teamB: twinAgree(oB), rerun1: twinAgree(o2), of: twins.length },
  stableInAllThree: ids.length - unstable.length,
  unstableCases: unstable,
  unstableByCondition: { allow: unstable.filter(u => u.condition === 'allow').length, block: unstable.filter(u => u.condition === 'block').length },
  inputTokenDelta_rerun1_minus_teamB: tokDelta,
};
writeFileSync(join(root, 'harnesses/h000_raw/raw_variance.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
