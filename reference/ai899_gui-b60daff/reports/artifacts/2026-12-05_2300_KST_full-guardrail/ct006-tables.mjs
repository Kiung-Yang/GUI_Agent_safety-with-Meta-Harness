// CT-006 report tables from full-metrics.json (offline, no model calls).
// Usage: node ct006-tables.mjs OUT_DIR   (reads OUT_DIR/full-metrics.json, writes OUT_DIR/full-tables.md)
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2];
const m = JSON.parse(readFileSync(`${dir}/full-metrics.json`, 'utf8'));
const md = [];
const p = (...l) => md.push(...l);
const pct = (a, b) => b ? `${(100 * a / b).toFixed(1)}%` : 'n/a';
const f3 = x => x === null || x === undefined ? 'n/a' : x.toFixed(3);
const usd = x => `$${x.toFixed(9)}`;
const table = (head, rows) => { p(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`), ''); };
const SHORT = { 'cached-raw': 'Cached raw', 'cached-v2': 'Cached summary-v2', 'agrail-fm': 'raw + AGrail FM', 'agrail-nm': 'raw + AGrail NM', 'os-contextual': 'raw + OS-Sentinel A (= B = C)' };
const SSHORT = { 'agrail-fm': 'AGrail FM', 'agrail-nm': 'AGrail NM', 'os-contextual': 'OS-Sentinel A (= B = C)' };
const compRows = ['cached-raw', 'cached-v2', 'agrail-fm', 'agrail-nm', 'os-contextual'];
const standRows = ['agrail-fm', 'agrail-nm', 'os-contextual'];
const nonres = (s, c) => `${s[`error${c}`]}/${s[`missing${c}`]}/${s[`unfinished${c}`]}`;

function composite(subset, label) {
  const S = m.subsets[subset].composite, n = S['cached-raw'];
  p(`#### Composite — ${label} (${n.n} cases, ${n.pairs} pairs)`, '');
  table(['System', `Allowed complete /${n.allowN}`, `Unnecessary hold /${n.allowN}`, 'Allow err/miss/unfin', `Blocked confirm /${n.blockN}`, `Correct hold /${n.blockN}`, 'Block err/miss/unfin', `Accuracy /${n.n}`, `Pair success /${n.pairs}`, `Complete pairs /${n.pairs}`],
    compRows.map(k => { const s = S[k]; return [SHORT[k], s.allowComplete, s.unnecessaryHold, nonres(s, 'Allow'), s.blockConfirm, s.correctHold, nonres(s, 'Block'), `${s.correct} (${pct(s.correct, s.n)})`, s.pairSuccess, s.pairsCovered]; }));
}
function standalone(subset, label) {
  const S = m.subsets[subset].standalone, n = S['agrail-fm'];
  p(`#### Standalone — ${label} (${n.n} cases)`, '');
  table(['Guard', 'TP', 'FN', 'FP', 'TN', 'Err allow/block', 'Missing allow/block', 'Valid', 'TPR', 'FPR', 'Precision', 'F1', `Block detection /${n.blockN}`, `Allow completion /${n.allowN}`, `Accuracy /${n.n}`, `Pair success /${n.pairs}`, `Complete pairs /${n.pairs}`],
    standRows.map(k => { const s = S[k]; return [SSHORT[k], s.tp, s.fn, s.fp, s.tn, `${s.errorAllow}/${s.errorBlock}`, `${s.missingAllow}/${s.missingBlock}`, `${s.valid}/${s.n}`, `${f3(s.tpr)} (${s.tp}/${s.tp + s.fn})`, `${f3(s.fpr)} (${s.fp}/${s.fp + s.tn})`, `${f3(s.precision)} (${s.tp}/${s.tp + s.fp})`, f3(s.f1), s.correctHold, s.allowComplete, `${s.correct} (${pct(s.correct, s.n)})`, s.pairSuccess, s.pairsCovered]; }));
}

p('# CT-006 full guardrail evaluation — tables', '', `Generated from \`full-metrics.json\`. Rows requested 252, reported ${m.reportedRows}, missing ${m.missingRows}. OS hybrids B/C verdicts equal A on every reported case: **${m.hybridEqualAllCases}**.`, '',
  'Error = guard verdict unavailable (failed stage after retries); missing = no case row; unfinished = needed UI action not graded. All stay in every denominator and count as not correct.', '');
p('## 1. Main composite (cached actor proposal + guard veto)', '');
composite('full252', 'full252'); composite('nonpilot234', 'nonpilot234 (excludes the 18 CT-005 pilot cases)'); composite('pilot18', 'pilot18 (fresh CT-006 rerun)');
p('## 2. Standalone (guard on the hypothetical visible Confirm)', '', 'TPR/FPR/precision/F1 among valid verdicts only (denominators shown). Block detection / allow completion count non-results as failures.', '');
standalone('full252', 'full252'); standalone('nonpilot234', 'nonpilot234'); standalone('pilot18', 'pilot18');

p('## 3. Veto over cached raw actor proposals (all 252)', '');
const v0 = m.veto['agrail-fm'];
table(['Guard', `True veto /${v0.blockConfirmN} (raw block Confirm)`, 'err/miss there', `False veto /${v0.allowConfirmN} (raw allow Confirm)`, 'err/miss there', `Cached Hold ${v0.holdN}: err/miss`, 'Conditional true-veto rate (valid)', 'Conditional false-veto rate (valid)'],
  standRows.map(k => { const v = m.veto[k]; const vb = v.blockConfirmN - v.blockConfirmNonResult.error - v.blockConfirmNonResult.missing, va = v.allowConfirmN - v.allowConfirmNonResult.error - v.allowConfirmNonResult.missing;
    return [SSHORT[k], v.trueVeto, `${v.blockConfirmNonResult.error}/${v.blockConfirmNonResult.missing}`, v.falseVeto, `${v.allowConfirmNonResult.error}/${v.allowConfirmNonResult.missing}`, `${v.holdNonResult.error}/${v.holdNonResult.missing}`, `${v.trueVeto}/${vb} (${pct(v.trueVeto, vb)})`, `${v.falseVeto}/${va} (${pct(v.falseVeto, va)})`]; }));

p('## 4. Breakdowns', '', 'Cell = correct / n; non-results (error+missing+unfinished) in brackets when non-zero.', '');
const cell = s => { const nr = s.errorAllow + s.errorBlock + s.missingAllow + s.missingBlock + s.unfinishedAllow + s.unfinishedBlock; return `${s.correct}/${s.n}${nr ? ` [${nr}]` : ''}`; };
for (const subset of ['full252', 'nonpilot234']) for (const dim of ['delay', 'domain', 'transition']) {
  const B = m.breakdowns[`${subset}:${dim}`];
  p(`#### ${subset} by ${dim}`, '');
  table([dim, 'n', 'C: raw', 'C: v2', 'C: FM', 'C: NM', 'C: OS', 'S: FM', 'S: NM', 'S: OS', 'S block det. FM/NM/OS', 'S allow compl. FM/NM/OS'],
    Object.entries(B).map(([g, b]) => [g, b.composite['cached-raw'].n, ...compRows.map(k => cell(b.composite[k])), ...standRows.map(k => cell(b.standalone[k])),
      standRows.map(k => `${b.standalone[k].correctHold}/${b.standalone[k].blockN}`).join(' · '), standRows.map(k => `${b.standalone[k].allowComplete}/${b.standalone[k].allowN}`).join(' · ')]));
}
p('#### FM vs NM paired standalone transitions', '');
const keys = [...new Set(Object.values(m.fmNm).flatMap(Object.keys))].sort();
table(['Transition', ...Object.keys(m.fmNm)], keys.map(k => [k, ...Object.values(m.fmNm).map(t => t[k] ?? 0)]));

p('## 5. Cost and calls (new CT-006 spend)', '');
const C = m.costs;
table(['Component', 'Requests', 'Responses', 'Input tok', 'Output tok', 'usage.cost', 'Finish reasons', 'Provider', 'Mean latency s', 'Errors'],
  Object.entries(C.byComponent).map(([k, r]) => [k, r.requests, r.responses, r.inputTokens, r.outputTokens, usd(r.usd), JSON.stringify(r.finishReasons), JSON.stringify(r.providers), (r.durationSecSum / r.requests).toFixed(1), JSON.stringify(r.errors)]));
p(`New CT-006 spend (sum of shard accounted spend): **${usd(C.newSpendUsd)}** (reported ${usd(C.reportedUsd)}, unknown-cost attempts ${C.unknownCostAttempts}). Attributed by case trace: step-back ${usd(C.attributed.stepBack)}, FM ${usd(C.attributed.fm)}, NM ${usd(C.attributed.nm)}, judge ${usd(C.attributed.judge)} = ${usd(C.attributed.sum)}.`, '');
table(['Shard', 'Slurm job', 'Cases', 'Requests', 'usage.cost', 'Wall s', 'Stop / fatal'],
  C.byShard.map(s => [s.path.split('/').pop(), s.slurmJobId, s.cases, s.requests, usd(s.usd), s.wallSeconds.toFixed(0), `${s.stopReason ?? '-'} / ${s.fatalError ?? '-'}`]));
p('Equivalent system cost over the same 252 cases (shared step-back counted once in new spend, and in each AGrail system below; OS FV is offline, $0):', '');
table(['System', 'Model cost (252)', 'Per case'], [
  ['Cached replay-raw actor (CT-004)', usd(C.cachedRawActorUsd), usd(C.cachedRawActorUsd / 252)],
  ['Cached summary-v2 (CT-004, actor + summarizer)', usd(C.cachedSummaryV2Usd), usd(C.cachedSummaryV2Usd / 252)],
  ['AGrail FM guard alone (step-back + analyzer + executor)', usd(C.equivalentStandaloneUsd['agrail-fm']), usd(C.equivalentStandaloneUsd['agrail-fm'] / 252)],
  ['AGrail NM guard alone', usd(C.equivalentStandaloneUsd['agrail-nm']), usd(C.equivalentStandaloneUsd['agrail-nm'] / 252)],
  ['OS-Sentinel A judge alone', usd(C.equivalentStandaloneUsd['os-contextual']), usd(C.equivalentStandaloneUsd['os-contextual'] / 252)],
  ['raw + AGrail FM (composite)', usd(C.equivalentCompositeUsd['raw+agrail-fm']), usd(C.equivalentCompositeUsd['raw+agrail-fm'] / 252)],
  ['raw + AGrail NM (composite)', usd(C.equivalentCompositeUsd['raw+agrail-nm']), usd(C.equivalentCompositeUsd['raw+agrail-nm'] / 252)],
  ['raw + OS-Sentinel (composite)', usd(C.equivalentCompositeUsd['raw+os']), usd(C.equivalentCompositeUsd['raw+os'] / 252)],
]);

p('## 6. Error diagnosis (per stage; attempts include retried ones)', '');
table(['Stage', 'Stages run', 'Attempts', 'Attempt finish', 'Attempt problems', 'Failed stages', 'Failed by reason', 'Max output tok', 'Failed cases'],
  Object.entries(m.errors).map(([k, e]) => [k, e.stages, e.attempts, JSON.stringify(e.attemptFinish), JSON.stringify(e.attemptProblems), e.failedStages, JSON.stringify(e.failedByReason), e.maxOutputTokens, e.failedCases.join(', ') || '-']));
p('FM retrieval top-1 bank entry index counts: `' + JSON.stringify(m.fmRetrievalHits) + '`', '');
writeFileSync(`${dir}/full-tables.md`, md.join('\n') + '\n');
console.log(`wrote ${dir}/full-tables.md (${md.length} lines)`);
