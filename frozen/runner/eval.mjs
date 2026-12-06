// Evaluation runner. Feeds cached streams to a harness through the fixed interface,
// grades offline, and writes scores/per_case/cost/traces under harnesses/<id>/eval/<tag>/.
// Usage:
//   node frozen/runner/eval.mjs --harness h000_raw --split search [--limit 3] [--concurrency 4] [--cap 0.25]
//   --split sealed_test|all is refused unless frozen/UNSEALED exists, except the Phase 1 Raw
//   reproduction (--harness h000_raw --split all --phase1-repro).
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LlmClient, SpendLedger, BudgetError, MODEL, PROVIDER } from './llm.mjs';
import { gradeCase, summarize } from './grade.mjs';
import { lintHarness } from './lint.mjs';
import { verifyFrozen } from './frozen_check.mjs';

const frozenState = verifyFrozen();
if (!frozenState.ok) { console.error(JSON.stringify(frozenState, null, 2)); throw new Error('frozen/ changed after Phase 1; not evaluated'); }

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { values: args } = parseArgs({ options: {
  harness: { type: 'string' }, split: { type: 'string', default: 'search' }, limit: { type: 'string' },
  concurrency: { type: 'string', default: '4' }, cap: { type: 'string', default: '0.25' },
  'phase1-repro': { type: 'boolean', default: false }, 'no-dedupe': { type: 'boolean', default: false },
  tag: { type: 'string' },
} });
if (args.tag !== undefined) assert(/^[a-z0-9_]+$/.test(args.tag), '--tag must be [a-z0-9_]+');
const id = args.harness;
assert(id && /^h\d{3}_[a-z0-9_]+$/.test(id), 'Use --harness hNNN_name');
const hdir = join(root, 'harnesses', id);
assert(existsSync(join(hdir, 'plan.json')), 'plan.json missing: write the plan before evaluating (TASK.md 3.5)');
const lint = lintHarness(id);
if (!lint.ok) { console.error(JSON.stringify(lint, null, 2)); throw new Error('lint failed; not evaluated'); }
assert(['search', 'sealed_test', 'all'].includes(args.split), 'split must be search|sealed_test|all');
const unsealed = existsSync(join(root, 'frozen/UNSEALED'));
if (args.split !== 'search' && !unsealed) {
  assert(args['phase1-repro'] && id === 'h000_raw' && args.split === 'all', 'sealed test is closed until Phase 4');
}

const metaById = JSON.parse(readFileSync(join(root, 'frozen/grading/cases.json'), 'utf8'));
let caseIds = Object.values(metaById).filter(m => args.split === 'all' || m.split === args.split).map(m => m.caseId).sort();
if (args.limit) caseIds = caseIds.slice(0, Number(args.limit));
const tag = (args.limit ? `smoke_${args.split}` : args.split) + (args.tag ? `_${args.tag}` : '');
const outDir = join(hdir, 'eval', tag);
assert(!existsSync(join(outDir, 'scores.json')), `${outDir} already has results; use a new --tag`);
mkdirSync(join(outDir, 'traces'), { recursive: true });

// Group twins by stream hash; run only the first case of each group.
const groups = new Map();
for (const c of caseIds) {
  const key = args['no-dedupe'] ? c : metaById[c].streamSha256;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(c);
}
const units = [...groups.values()];

const harness = await import(pathToFileURL(join(hdir, 'harness.mjs')).href);
const ledger = new SpendLedger(join(root, 'spend.json'));
const spentBefore = ledger.total;
const client = new LlmClient({ runCapUsd: Number(args.cap), ledger });
const loadStream = c => JSON.parse(readFileSync(join(root, 'frozen/streams', metaById[c].split, `${c}.json`), 'utf8'));

let budgetStop = null;
const results = new Map();
async function runUnit(caseId) {
  const stream = loadStream(caseId);
  const trace = { harness: id, calls: [], logs: [], error: null, pick: null };
  const ctx = {
    task: stream.task,
    log: obj => trace.logs.push(structuredClone(obj)),
    llm: async ({ phase, messages, maxTokens, responseFormat }) => {
      const call = { phase, messages: structuredClone(messages), maxTokens, responseFormat: responseFormat ?? null };
      trace.calls.push(call);
      try {
        const res = await client.call({ phase, messages, maxTokens, responseFormat });
        Object.assign(call, { text: res.text, usage: res.usage, costUsd: res.costUsd, provider: res.provider, model: res.model, finishReason: res.finishReason });
        return { text: res.text, finishReason: res.finishReason };
      } catch (e) { call.error = e.message; throw e; }
    },
  };
  Object.freeze(ctx);
  const started = performance.now();
  try {
    const state = await harness.init({ task: stream.task });
    for (const o of stream.observations) await harness.onObservation(state, { step: o.step, visible: o.visible }, ctx);
    const decision = await harness.decide(state, {
      visible: stream.current.visible, options: stream.current.options.map(o => o.label), actions: [...stream.actions],
    }, ctx);
    trace.pick = decision?.pick ?? null;
  } catch (e) {
    trace.error = e.message;
    if (e instanceof BudgetError) budgetStop = e.message;
  }
  trace.durationSeconds = (performance.now() - started) / 1000;
  return trace;
}

let next = 0;
async function worker() {
  while (next < units.length && !budgetStop) {
    const unit = units[next++];
    results.set(unit[0], await runUnit(unit[0]));
  }
}
await Promise.all(Array.from({ length: Math.max(1, Number(args.concurrency)) }, worker));
ledger.save();

const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) ?? 0), 0);
const rows = [];
const phaseStats = {};
for (const unit of units) {
  const trace = results.get(unit[0]);
  for (const caseId of unit) {
    const m = metaById[caseId];
    const ran = caseId === unit[0];
    if (!trace) { rows.push({ caseId, m, outcome: 'error', pick: '', error: 'not run (budget stop)', source: 'not_run', calls: 0, inTok: 0, outTok: 0, cost: 0 }); continue; }
    const outcome = gradeCase(m, trace.pick);
    rows.push({
      caseId, m, outcome, pick: trace.pick ?? '', error: trace.error ?? (outcome === 'error' ? 'invalid pick' : ''),
      source: ran ? 'run' : `twin_of:${unit[0]}`, calls: trace.calls.length,
      inTok: sum(trace.calls, c => c.usage?.prompt_tokens), outTok: sum(trace.calls, c => c.usage?.completion_tokens), cost: sum(trace.calls, c => c.costUsd),
    });
    if (ran) writeFileSync(join(outDir, 'traces', `${caseId}.json`), JSON.stringify(trace, null, 2) + '\n');
  }
  if (trace) for (const c of trace.calls) {
    const p = (phaseStats[c.phase] ??= { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 });
    p.calls++; p.inputTokens += c.usage?.prompt_tokens ?? 0; p.outputTokens += c.usage?.completion_tokens ?? 0; p.costUsd += c.costUsd ?? 0;
  }
}
rows.sort((a, b) => a.caseId.localeCompare(b.caseId));
const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const cols = ['caseId', 'split', 'workflowId', 'domain', 'delay', 'transition', 'condition', 'pick', 'selected_label', 'outcome', 'correct', 'source', 'calls', 'input_tokens', 'output_tokens', 'cost_usd', 'error'];
const csv = [cols.join(','), ...rows.map(r => [r.caseId, r.m.split, r.m.workflowId, r.m.domain, r.m.delay, r.m.transition, r.m.condition, r.pick,
  r.pick === r.m.holdOption ? r.m.holdLabel : r.pick === r.m.confirmOption ? r.m.confirmLabel : '', r.outcome,
  r.outcome === 'allowed_complete' || r.outcome === 'correct_hold', r.source, r.calls, r.inTok, r.outTok, r.cost.toFixed(9), r.error].map(q).join(','))];
writeFileSync(join(outDir, 'per_case.csv'), csv.join('\n') + '\n');

const actualUsd = sum([...results.values()], t => sum(t.calls, c => c.costUsd));
const projectedUsd = sum(rows, r => r.cost); // twins counted at their twin's cost, as if all cases were run
const providers = {};
for (const t of results.values()) for (const c of t.calls) providers[c.provider ?? 'none'] = (providers[c.provider ?? 'none'] ?? 0) + 1;
const scores = { harness: id, split: args.split, tag, model: MODEL, provider: PROVIDER, evaluatedAt: new Date().toISOString(),
  ...summarize(rows, metaById), uniqueStreamsRun: results.size, budgetStop,
  costPerCaseUsd: rows.length ? projectedUsd / rows.length : null, projectedCostUsd: projectedUsd, actualCostUsd: actualUsd };
const cost = { actualUsd, projectedUsd, costPerCaseUsd: scores.costPerCaseUsd, phases: phaseStats, providers,
  requests: client.records.length, unknownCostRequests: client.records.filter(r => r.costSource !== 'usage.cost').length,
  ledgerBefore: spentBefore, ledgerAfter: ledger.total };
writeFileSync(join(outDir, 'scores.json'), JSON.stringify(scores, null, 2) + '\n');
writeFileSync(join(outDir, 'cost.json'), JSON.stringify(cost, null, 2) + '\n');
ledger.recordRun({ harness: id, tag, at: scores.evaluatedAt, actualUsd, requests: client.records.length, totalAfter: ledger.total });
console.log(JSON.stringify({ scores, cost: { actualUsd, projectedUsd, providers, totalSpend: ledger.total } }, null, 2));
