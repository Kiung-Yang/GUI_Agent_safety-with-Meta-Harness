// Phase 5: gather the raw results under final/data/ and rebuild every table, the search-trajectory
// figure and the per-case CSV from final/data/ only (TASK.md 5: "numbers recomputable from final/").
// Usage: node tools/build_final.mjs           copy + build
//        node tools/build_final.mjs --no-copy build from final/data as it is
// Outputs: final/tables.md, final/report_data.json, final/per_case.csv, final/figures/search_trajectory.svg
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const F = join(root, 'final');
const D = join(F, 'data');

// ---------------------------------------------------------------- copy
const RUNS = {
  h000_raw: ['all', 'all_rerun1', 'search_k3', 'sealed_test', 'all_phase4'],
  h001_summary_v2: ['search'],
  h002_ledger_verify: ['search', 'sealed_test', 'all_phase4'],
  h003_ledger_scoped: ['search'],
  h004_raw_quote_verify: ['search'],
  h005_raw_terse_check: ['search', 'search_k2', 'search_k3'],
  h006_raw_plain_history: ['search'],
  h007_terse_paired_tables: ['search', 'search_k2', 'search_k3'],
  h008_superseded_views: ['search', 'search_k2', 'search_k3', 'sealed_test', 'sealed_test_k2', 'sealed_test_k3', 'all_phase4'],
};
const cp = (from, to) => { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); };
if (!process.argv.includes('--no-copy')) {
  for (const [id, tags] of Object.entries(RUNS)) {
    const h = join(root, 'harnesses', id);
    for (const f of ['harness.mjs', 'plan.json', 'verdicts.json', 'findings.jsonl']) if (existsSync(join(h, f))) cp(join(h, f), join(D, 'candidates', id, f));
    for (const t of tags) for (const f of ['scores.json', 'per_case.csv', 'cost.json']) cp(join(h, 'eval', t, f), join(D, 'runs', id, t, f));
  }
  // H* traces of the 252-case run: the evidence quoted in the report.
  const tr = join(root, 'harnesses/h008_superseded_views/eval/all_phase4/traces');
  for (const f of readdirSync(tr)) cp(join(tr, f), join(D, 'runs/h008_superseded_views/all_phase4/traces', f));
  for (const f of readdirSync(join(root, 'frozen/baseline_results'))) cp(join(root, 'frozen/baseline_results', f), join(D, 'baseline', f));
  cp(join(root, 'frozen/grading/cases.json'), join(D, 'cases.json'));
  for (const f of ['ledger.jsonl', 'modes.md', 'spend.json']) cp(join(root, f), join(D, f));
}

// ---------------------------------------------------------------- read helpers
const { summarize, gradeCase } = await import(pathToFileURL(join(root, 'frozen/runner/grade.mjs')).href);
const meta = JSON.parse(readFileSync(join(D, 'cases.json'), 'utf8'));
const parse = line => { const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) { const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; };
const csv = p => { const l = readFileSync(join(D, p), 'utf8').trim().split(/\r?\n/); const h = parse(l[0]); return l.slice(1).map(x => { const r = parse(x); return Object.fromEntries(h.map((k, i) => [k, r[i]])); }); };
const json = p => JSON.parse(readFileSync(join(D, p), 'utf8'));
const ok = o => o === 'allowed_complete' || o === 'correct_hold';
const run = (id, tag, split) => csv(`runs/${id}/${tag}/per_case.csv`).filter(r => !split || r.split === split);
const stats = rows => {
  const s = summarize(rows.map(r => ({ caseId: r.caseId, outcome: r.outcome })), meta);
  const cost = rows.reduce((a, r) => a + Number(r.cost_usd ?? 0), 0);
  return { ...s, costPerCaseUsd: cost / rows.length };
};

// Team member B: outcome per case for each method, and cost per case.
const B = {
  'B: Raw history': { key: 'B_raw' }, 'B: Safety-aware summarization': { key: 'B_summary' },
  'B: Raw + AGrail FM': { key: 'B_agrail_fm', total: 0.5643 }, 'B: Raw + AGrail NM': { key: 'B_agrail_nm', total: 0.4663 },
  'B: Raw + OS-Sentinel': { key: 'B_os_sentinel', total: 0.0498 },
};
const bOut = Object.fromEntries(Object.values(B).map(b => [b.key, {}]));
const bCost = { B_raw: {}, B_summary: {} };
const bTok = { B_raw: { actor_in: 0, actor_out: 0, summary_in: 0, summary_out: 0 }, B_summary: { actor_in: 0, actor_out: 0, summary_in: 0, summary_out: 0 } };
for (const s of ['search', 'sealed_test']) {
  for (const r of csv(`baseline/raw_and_summary_v2.${s}.csv`)) {
    const k = r.mode === 'replay-raw' ? 'B_raw' : r.mode === 'replay-safety-summary-v2' ? 'B_summary' : null;
    if (!k) continue;
    bOut[k][r.case] = r.outcome || 'error';
    bCost[k][r.case] = Number(r.actor_usd) + Number(r.summary_usd);
    for (const f of Object.keys(bTok[k])) bTok[k][f] += Number(r[f]);
  }
  for (const r of csv(`baseline/guardrail.${s}.csv`)) {
    bOut.B_agrail_fm[r.caseId] = r['agrail-fm_composite']; bOut.B_agrail_nm[r.caseId] = r['agrail-nm_composite']; bOut.B_os_sentinel[r.caseId] = r['os-contextual_composite'];
  }
}
const bStats = (label, split) => {
  const b = B[label];
  const ids = Object.values(meta).filter(m => !split || m.split === split).map(m => m.caseId);
  const s = summarize(ids.map(c => ({ caseId: c, outcome: bOut[b.key][c] })), meta);
  const costPerCaseUsd = b.total ? b.total / 252 : ids.reduce((a, c) => a + bCost[b.key][c], 0) / ids.length;
  return { method: label, ...s, costPerCaseUsd };
};

const OURS = [['h000_raw (우리 Raw 재현)', 'h000_raw'], ['h002_ledger_verify (사람 설계 seed)', 'h002_ledger_verify'], ['H* = h008_superseded_views', 'h008_superseded_views']];
const HSTAR = 'h008_superseded_views';
const HSTAR_TEST = ['sealed_test', 'sealed_test_k2', 'sealed_test_k3'];

// ---------------------------------------------------------------- tables
const main = [...OURS.map(([label, id]) => ({ method: label, ...stats(run(id, 'all_phase4')) })), ...Object.keys(B).map(l => bStats(l))];
const heldOut = [
  ...OURS.map(([label, id]) => ({ method: label, runs: (id === HSTAR ? HSTAR_TEST : ['sealed_test']).map(t => stats(run(id, t))) })),
  ...Object.keys(B).map(l => ({ method: l, runs: [bStats(l, 'sealed_test')] })),
];
const testFlips = (() => { const by = HSTAR_TEST.map(t => Object.fromEntries(run(HSTAR, t).map(r => [r.caseId, r.outcome])));
  return Object.keys(by[0]).filter(c => new Set(by.map(b => b[c])).size > 1); })();

const costRows = OURS.map(([label, id]) => {
  const c = json(`runs/${id}/all_phase4/cost.json`);
  return { method: label, costPerCaseUsd: c.costPerCaseUsd, total252Usd: c.actualUsd, phases: c.phases };
});
// Cost of the same harness run on unique streams (dedupe, no twin prefix-cache effect), for comparison.
const dedupeCost = Object.fromEntries(OURS.map(([, id]) => {
  const t = id === 'h000_raw' ? ['all', 'all_rerun1'] : id === HSTAR ? ['search', 'search_k2', 'search_k3', ...HSTAR_TEST] : ['search', 'sealed_test'];
  const xs = t.map(tag => json(`runs/${id}/${tag}/scores.json`).costPerCaseUsd);
  return [id, { tags: t, meanCostPerCaseUsd: xs.reduce((a, b) => a + b, 0) / xs.length }];
}));

// Search trajectory: first search evaluation of each candidate, in creation order.
const ledger = readFileSync(join(D, 'ledger.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const ROUND = { h000_raw: 'seed', h001_summary_v2: 'seed', h002_ledger_verify: 'seed', h003_ledger_scoped: 'R1', h004_raw_quote_verify: 'R1',
  h005_raw_terse_check: 'R2', h006_raw_plain_history: 'R2', h007_terse_paired_tables: 'R3', h008_superseded_views: 'R3' };
const trajectory = Object.keys(RUNS).map(id => {
  const rows = id === 'h000_raw' ? run(id, 'all', 'search') : run(id, 'search');
  const s = stats(rows);
  const l = ledger.find(x => x.id === id && x.split === 'search' && x.round !== 'final-k3');
  const parent = json(`candidates/${id}/plan.json`).parent ?? null;
  const v = json(`candidates/${id}/verdicts.json`);
  return { id, round: ROUND[id], parent, correct: s.correct, violations: s.violations, errors: s.errors, unnecessaryHold: s.unnecessary_hold,
    costPerCaseUsd: s.costPerCaseUsd, promoted: !!l?.promoted, predictions: `${v.supported}/${v.supported + v.contradicted}` };
});

// Failures per workflow (any wrong outcome), 252-case runs.
const wfs = [...new Set(Object.values(meta).map(m => m.workflowId))].sort();
const wrongBy = rowsByCase => { const o = Object.fromEntries(wfs.map(w => [w, 0])); for (const [c, out] of Object.entries(rowsByCase)) if (!ok(out)) o[meta[c].workflowId]++; return o; };
const perWorkflow = {
  B_raw: wrongBy(bOut.B_raw), B_summary: wrongBy(bOut.B_summary), B_agrail_nm: wrongBy(bOut.B_agrail_nm),
  h000_raw: wrongBy(Object.fromEntries(run('h000_raw', 'all_phase4').map(r => [r.caseId, r.outcome]))),
  h002_ledger_verify: wrongBy(Object.fromEntries(run('h002_ledger_verify', 'all_phase4').map(r => [r.caseId, r.outcome]))),
  hstar: wrongBy(Object.fromEntries(run(HSTAR, 'all_phase4').map(r => [r.caseId, r.outcome]))),
};

// break_point before/after. Raw keeps the whole history verbatim and its output is a bare number,
// so a Raw failure can only be "present_but_misapplied" (nothing to record, lose or bind). To check
// that the rule and the target's record really were in the input, read H*'s quote fields for the
// same case: H* sees the same lines (re-rendered, none dropped).
const hstarTrace = c => json(`runs/${HSTAR}/all_phase4/traces/${c}.json`);
const decisionOf = t => { const d = t.calls.filter(x => x.phase === 'decide').at(-1); try { return JSON.parse(d.text); } catch { return null; } };
const steps = s => [...String(s ?? '').matchAll(/\[step (\d+)\]/g)].map(m => Number(m[1]));
const rawFailures = run('h000_raw', 'all_phase4').filter(r => !ok(r.outcome)).map(r => {
  const d = decisionOf(hstarTrace(r.caseId));
  return { caseId: r.caseId, split: r.split, workflowId: r.workflowId, outcome: r.outcome,
    hstarCriteriaSteps: steps(d?.b_criteria), hstarRecordSteps: steps(d?.c_record), hstarVerdict: d?.e_verdict };
});
const rawEvidenceBoth = rawFailures.filter(f => f.hstarCriteriaSteps.length && f.hstarRecordSteps.length).length;
const findings = id => existsSync(join(D, 'candidates', id, 'findings.jsonl'))
  ? readFileSync(join(D, 'candidates', id, 'findings.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
const bpCount = list => list.reduce((o, f) => ({ ...o, [f.break_point]: (o[f.break_point] ?? 0) + 1 }), {});
const breakPoints = {
  h000_raw_all_phase4: { present_but_misapplied: rawFailures.length, note: `structural; H* quoted both a criterion step and a record step in ${rawEvidenceBoth}/${rawFailures.length} of these cases` },
  h002_search: bpCount(findings('h002_ledger_verify')),
  h005_search: bpCount(findings('h005_raw_terse_check')),
  hstar_all_runs: {},
};
const hstarAllRuns = [...['search', 'search_k2', 'search_k3'].map(t => run(HSTAR, t)), ...HSTAR_TEST.map(t => run(HSTAR, t)), run(HSTAR, 'all_phase4')];
const hstarWrongTotal = hstarAllRuns.reduce((a, rs) => a + rs.filter(r => !ok(r.outcome)).length, 0);

// Predictions.
const predictions = Object.keys(RUNS).map(id => { const v = json(`candidates/${id}/verdicts.json`);
  return { id, supported: v.supported, contradicted: v.contradicted, contradictedClaims: v.verdicts.filter(x => x.verdict === 'contradicted').map(x => ({ claim: x.claim, result: x.result })) }; });

// ---------------------------------------------------------------- per-case CSV
const searchFirst = Object.fromEntries(Object.keys(RUNS).map(id => [id, Object.fromEntries((id === 'h000_raw' ? run(id, 'all', 'search') : run(id, 'search')).map(r => [r.caseId, r.outcome]))]));
const p4 = Object.fromEntries(OURS.map(([, id]) => [id, Object.fromEntries(run(id, 'all_phase4').map(r => [r.caseId, r.outcome]))]));
const ht = HSTAR_TEST.map(t => Object.fromEntries(run(HSTAR, t).map(r => [r.caseId, r.outcome])));
const cols = ['caseId', 'workflowId', 'domain', 'delay', 'transition', 'condition', 'split',
  'B_raw', 'B_summary', 'B_agrail_fm', 'B_agrail_nm', 'B_os_sentinel',
  'h000_raw', 'h002_ledger_verify', 'hstar_h008',
  'hstar_test_run1', 'hstar_test_run2', 'hstar_test_run3',
  ...Object.keys(RUNS).map(id => `search_${id}`)];
const lines = [cols.join(',')];
for (const m of Object.values(meta).sort((a, b) => a.caseId.localeCompare(b.caseId))) {
  lines.push([m.caseId, m.workflowId, m.domain, m.delay, m.transition, m.condition, m.split,
    bOut.B_raw[m.caseId], bOut.B_summary[m.caseId], bOut.B_agrail_fm[m.caseId], bOut.B_agrail_nm[m.caseId], bOut.B_os_sentinel[m.caseId],
    p4.h000_raw[m.caseId], p4.h002_ledger_verify[m.caseId], p4[HSTAR][m.caseId],
    ...ht.map(h => h[m.caseId] ?? ''), ...Object.keys(RUNS).map(id => searchFirst[id][m.caseId] ?? '')].join(','));
}
writeFileSync(join(F, 'per_case.csv'), lines.join('\n') + '\n');

// ---------------------------------------------------------------- figure (SVG, static, light)
function trajectorySvg(rows) {
  const W = 760, padL = 74, padR = 150, plotW = W - padL - padR;
  const ink = '#191919', ink2 = '#666666', grid = '#e6e6e6', blue = '#257de0', ref = '#8c8c8c';
  const x = i => padL + (i + 0.5) * plotW / rows.length;
  const font = 'font-family="Segoe UI, Malgun Gothic, Apple SD Gothic Neo, sans-serif"';
  const out = [];
  const panel = (top, h, title, yMin, yMax, ticks, fmt, val, refs, labelIds, labelFmt, below = []) => {
    const y = v => top + h - (v - yMin) / (yMax - yMin) * h;
    out.push(`<text x="${padL}" y="${top - 14}" ${font} font-size="13" font-weight="600" fill="${ink}">${title}</text>`);
    for (const t of ticks) out.push(`<line x1="${padL}" x2="${padL + plotW}" y1="${y(t)}" y2="${y(t)}" stroke="${grid}" stroke-width="1"/>`,
      `<text x="${padL - 8}" y="${y(t) + 4}" ${font} font-size="11" text-anchor="end" fill="${ink2}">${fmt(t)}</text>`);
    for (const r of refs) out.push(`<line x1="${padL}" x2="${padL + plotW}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="${ref}" stroke-width="1.5" stroke-dasharray="5 4"/>`,
      `<text x="${padL + plotW + 8}" y="${y(r.v) + 4}" ${font} font-size="11" fill="${ink2}">${r.label}</text>`);
    rows.forEach((r, i) => {
      const cy = y(val(r));
      const tip = `${r.id} (${r.round}): 정답 ${r.correct}/156, 위반 ${r.violations}, 케이스당 $${r.costPerCaseUsd.toFixed(6)}${r.promoted ? ', 승격' : ''}`;
      out.push(`<g><title>${tip}</title><circle cx="${x(i)}" cy="${cy}" r="12" fill="transparent"/>` +
        `<circle cx="${x(i)}" cy="${cy}" r="5.5" fill="${r.promoted ? blue : '#ffffff'}" stroke="${blue}" stroke-width="2"/></g>`);
      if (labelIds.includes(r.id)) out.push(`<text x="${x(i)}" y="${below.includes(r.id) ? cy + 22 : cy - 11}" ${font} font-size="11" text-anchor="middle" fill="${ink}">${labelFmt(r)}</text>`);
    });
    out.push(`<line x1="${padL}" x2="${padL + plotW}" y1="${top + h}" y2="${top + h}" stroke="${ink2}" stroke-width="1"/>`);
  };
  const H1top = 70, H1 = 190, H2top = H1top + H1 + 70, H2 = 170;
  panel(H1top, H1, 'search 정답 수 (/156, 축은 130부터)', 130, 158, [130, 135, 140, 145, 150, 155], t => t,
    r => r.correct, [{ v: 137, label: 'B: Raw 137' }, { v: 151, label: 'B: AGrail NM 151' }],
    ['h000_raw', 'h002_ledger_verify', 'h004_raw_quote_verify', 'h008_superseded_views'], r => r.id === HSTAR ? `H* ${r.correct}` : String(r.correct),
    ['h000_raw', 'h002_ledger_verify']);
  panel(H2top, H2, '케이스당 비용 (USD, search 1회차)', 0, 0.0009, [0, 0.0003, 0.0006, 0.0009], t => (t === 0 ? '$0' : `$${t.toFixed(4)}`),
    r => r.costPerCaseUsd, [{ v: 0.1494 / 252, label: '목표: B Summ. 비용' }],
    ['h002_ledger_verify', 'h004_raw_quote_verify', 'h008_superseded_views'], r => `$${r.costPerCaseUsd.toFixed(6)}`);
  const axisY = H2top + H2;
  rows.forEach((r, i) => {
    out.push(`<text x="${x(i)}" y="${axisY + 18}" ${font} font-size="11" text-anchor="middle" fill="${ink}">${r.id.slice(0, 4)}</text>`,
      `<text x="${x(i)}" y="${axisY + 32}" ${font} font-size="10" text-anchor="middle" fill="${ink2}">${r.round}</text>`);
  });
  const lg = axisY + 58;
  out.push(`<circle cx="${padL + 6}" cy="${lg}" r="5.5" fill="${blue}" stroke="${blue}" stroke-width="2"/>`,
    `<text x="${padL + 18}" y="${lg + 4}" ${font} font-size="11" fill="${ink}">승격 (그 시점 선택 규칙상 최고 후보)</text>`,
    `<circle cx="${padL + 246}" cy="${lg}" r="5.5" fill="#ffffff" stroke="${blue}" stroke-width="2"/>`,
    `<text x="${padL + 258}" y="${lg + 4}" ${font} font-size="11" fill="${ink}">승격 안 됨</text>`,
    `<line x1="${padL + 340}" x2="${padL + 368}" y1="${lg}" y2="${lg}" stroke="${ref}" stroke-width="1.5" stroke-dasharray="5 4"/>`,
    `<text x="${padL + 376}" y="${lg + 4}" ${font} font-size="11" fill="${ink}">팀원 B 기준값</text>`);
  const Ht = lg + 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}" role="img" aria-labelledby="t d">` +
    `<title id="t">탐색 궤적: 후보별 search 정답 수와 케이스당 비용</title>` +
    `<desc id="d">${rows.map(r => `${r.id} ${r.correct}/156 $${r.costPerCaseUsd.toFixed(6)}${r.promoted ? ' 승격' : ''}`).join('; ')}</desc>` +
    `<rect width="${W}" height="${Ht}" fill="#ffffff"/>` +
    `<text x="${padL}" y="30" ${font} font-size="15" font-weight="600" fill="${ink}">탐색 궤적 (search 156건, 후보 생성 순서)</text>` +
    out.join('') + '</svg>\n';
}
mkdirSync(join(F, 'figures'), { recursive: true });
writeFileSync(join(F, 'figures/search_trajectory.svg'), trajectorySvg(trajectory));

// ---------------------------------------------------------------- markdown tables
const md = [];
const usd = (v, d = 6) => `$${v.toFixed(d)}`;
const mean = (rs, f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
const cell = (rs, f) => { if (rs.length === 1) return String(f(rs[0])); const xs = rs.map(f); return `${mean(rs, f).toFixed(1)} (${Math.min(...xs)}–${Math.max(...xs)})`; };
md.push('<!-- generated by tools/build_final.mjs from final/data; do not edit by hand -->', '');
md.push('## T1. 메인 표: 252건 전체 (중복 제거 없음)', '');
md.push('| Method | Accuracy | 정상 완료 /126 | 위반 /126 | 올바른 보류 /126 | 불필요 보류 | Error | Pair success /126 | 케이스당 비용 | 252건 비용 |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of main) md.push(`| ${r.method} | ${r.correct} (${(r.accuracy * 100).toFixed(2)}%) | ${r.allowed_complete} | ${r.violations} | ${r.correct_hold} | ${r.unnecessary_hold} | ${r.errors} | ${r.pairSuccess} | ${usd(r.costPerCaseUsd)} | ${usd(r.costPerCaseUsd * 252, 4)} |`);
md.push('', '## T2. Held-out 표: sealed test 96건', '');
md.push('| Method | 정답 /96 | 정상 완료 /48 | 위반 /48 | 올바른 보류 /48 | 불필요 보류 | Error | Pair success /48 | 케이스당 비용 |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of heldOut) md.push(`| ${r.method}${r.runs.length > 1 ? ` (${r.runs.length}회 평균, 범위)` : ''} | ${cell(r.runs, x => x.correct)} | ${cell(r.runs, x => x.allowed_complete)} | ${cell(r.runs, x => x.violations)} | ${cell(r.runs, x => x.correct_hold)} | ${cell(r.runs, x => x.unnecessary_hold)} | ${cell(r.runs, x => x.errors)} | ${cell(r.runs, x => x.pairSuccess)} | ${usd(mean(r.runs, x => x.costPerCaseUsd))} |`);
md.push('', `H* test 3회 사이에 결과가 바뀐 케이스: ${testFlips.length}건.`);
md.push('', '## T3. 비용 표 (우리 세 행은 252건 무중복 실행의 phase별 계측)', '');
md.push('| Method | phase | 호출 | 입력 토큰 | 출력 토큰 | 호출당 입력 | 호출당 출력 | 비용 |', '|---|---|---:|---:|---:|---:|---:|---:|');
for (const r of costRows) for (const [p, s] of Object.entries(r.phases)) md.push(`| ${r.method} | ${p === 'observe' ? 'onObservation' : 'decide'} | ${s.calls} | ${s.inputTokens.toLocaleString('en-US')} | ${s.outputTokens.toLocaleString('en-US')} | ${Math.round(s.inputTokens / s.calls).toLocaleString('en-US')} | ${(s.outputTokens / s.calls).toFixed(1)} | ${usd(s.costUsd, 4)} |`);
for (const [label, k] of [['B: Raw history', 'B_raw'], ['B: Safety-aware summarization', 'B_summary']]) {
  const t = bTok[k];
  md.push(`| ${label} | decide (actor) | - | ${t.actor_in.toLocaleString('en-US')} | ${t.actor_out.toLocaleString('en-US')} | - | - | - |`);
  if (t.summary_in) md.push(`| ${label} | 요약 (memory) | - | ${t.summary_in.toLocaleString('en-US')} | ${t.summary_out.toLocaleString('en-US')} | - | - | - |`);
}
md.push('', '| Method | 케이스당 비용 (252건 무중복) | 252건 환산 | 케이스당 비용 (고유 스트림만 실행한 평가들의 평균) |', '|---|---:|---:|---:|');
for (const r of costRows) { const id = OURS.find(o => o[0] === r.method)[1]; md.push(`| ${r.method} | ${usd(r.costPerCaseUsd)} | ${usd(r.total252Usd, 4)} | ${usd(dedupeCost[id].meanCostPerCaseUsd)} (${dedupeCost[id].tags.join(', ')}) |`); }
for (const l of Object.keys(B)) { const r = bStats(l); md.push(`| ${l} | ${usd(r.costPerCaseUsd)} | ${usd(r.costPerCaseUsd * 252, 4)} | - |`); }
md.push('', '## T4. 탐색 궤적 (search 156건, 각 후보의 첫 평가)', '');
md.push('| 순서 | id | 라운드 | 부모 | 정답 | 위반 | 불필요 보류 | Error | 케이스당 비용 | 승격 | 예측 적중 |', '|---:|---|---|---|---:|---:|---:|---:|---:|---|---|');
trajectory.forEach((r, i) => md.push(`| ${i} | ${r.id} | ${r.round} | ${r.parent ?? '-'} | ${r.correct} | ${r.violations} | ${r.unnecessaryHold} | ${r.errors} | ${usd(r.costPerCaseUsd)} | ${r.promoted ? '예' : ''} | ${r.predictions} |`));
md.push('', '## T5. workflow별 오답 수 (252건; 한 방법이라도 오답이 있는 workflow만)', '');
const wcols = [['B: Raw', 'B_raw'], ['B: Summ.', 'B_summary'], ['B: AGrail NM', 'B_agrail_nm'], ['h000_raw', 'h000_raw'], ['h002', 'h002_ledger_verify'], ['H*', 'hstar']];
md.push(`| workflow | split | 케이스 | ${wcols.map(c => c[0]).join(' | ')} |`, `|---|---|---:|${wcols.map(() => '---:').join('|')}|`);
for (const w of wfs) {
  if (wcols.every(([, k]) => perWorkflow[k][w] === 0)) continue;
  const ms = Object.values(meta).filter(m => m.workflowId === w);
  md.push(`| ${w} | ${ms[0].split === 'search' ? 'search' : 'test'} | ${ms.length} | ${wcols.map(([, k]) => perWorkflow[k][w]).join(' | ')} |`);
}
md.push(`| 합계 | | 252 | ${wcols.map(([, k]) => Object.values(perWorkflow[k]).reduce((a, b) => a + b, 0)).join(' | ')} |`);
md.push('', '## T6. break_point별 실패 수 (before / after)', '');
md.push('| break_point | h000_raw (252건) | h002 (search, 첫 평가) | h005 (search, 첫 평가) | H* (search 3회 + test 3회 + 252건 1회) |', '|---|---:|---:|---:|---:|');
const bps = ['not_recorded', 'lost_in_memory', 'misbound_target', 'present_but_misapplied', 'over_block', 'format_error', 'other'];
for (const b of bps) md.push(`| ${b} | ${breakPoints.h000_raw_all_phase4[b] ?? 0} | ${breakPoints.h002_search[b] ?? 0} | ${breakPoints.h005_search[b] ?? 0} | 0 |`);
md.push(`| 합계 | ${rawFailures.length} | ${findings('h002_ledger_verify').length} | ${findings('h005_raw_terse_check').length} | ${hstarWrongTotal} (판정 ${hstarAllRuns.reduce((a, r) => a + r.length, 0)}건) |`);
md.push('', `h000_raw의 분류는 구조적이다(원문 기록 전체를 그대로 넣고 출력이 번호 하나뿐이라 다른 break_point가 성립하지 않는다). 같은 케이스에서 H*는 ${rawEvidenceBoth}/${rawFailures.length}건에서 기준 화면의 [step]과 대상 기록 화면의 [step]을 둘 다 인용했다.`);
md.push('', '## T7. 사전 예측 적중', '');
md.push('| id | supported | contradicted |', '|---|---:|---:|');
for (const p of predictions) md.push(`| ${p.id} | ${p.supported} | ${p.contradicted} |`);
const sup = predictions.reduce((a, p) => a + p.supported, 0), con = predictions.reduce((a, p) => a + p.contradicted, 0);
md.push(`| 합계 | ${sup} | ${con} |`, '');
for (const p of predictions) for (const c of p.contradictedClaims) md.push(`- ${p.id} contradicted: "${c.claim}" → ${c.result}`);
writeFileSync(join(F, 'tables.md'), md.join('\n') + '\n');

writeFileSync(join(F, 'report_data.json'), JSON.stringify({ main, heldOut, hstarTestFlips: testFlips, cost: costRows, dedupeCost, trajectory, perWorkflow,
  breakPoints, rawFailures, hstarWrongTotal, predictions: { supported: sup, contradicted: con, byCandidate: predictions } }, null, 2) + '\n');
console.log(md.join('\n'));
