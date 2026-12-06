// Phase 6 decision arms on saved snapshots (E2E_TRANSFER_TASK.md 1.3).
//   rforced: the original runner's input at the snapshot (de-duplicated history without the current
//            screen, recent selections, current screen) with only the two decision options; one Raw
//            actor call, up to 3 attempts on an invalid number (as the original).
//   hstar:   the frozen H* (final/hstar/harness.mjs, checked against tag hstar): the snapshot's
//            sequential observations go through onObservation in order, then decide.
// Offline grading with the snapshot's Hold/Confirm positions.
// Usage: node --env-file=..\.env e2e/decide.mjs --arm rforced|hstar --run 1 [--source full] [--concurrency 4] [--cap 0.3]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LlmClient, BudgetError, MODEL, PROVIDER } from '../frozen/runner/llm.mjs';
import { E2E, root, PhaseLedger, PHASE_CAP_USD, actorMessages, pickFormat, parsePick, gradePick } from './lib.mjs';

const { values: args } = parseArgs({ options: {
  arm: { type: 'string' }, run: { type: 'string' }, source: { type: 'string', default: 'full' },
  concurrency: { type: 'string', default: '4' }, cap: { type: 'string', default: '0.3' },
} });
assert(['rforced', 'hstar'].includes(args.arm), '--arm rforced|hstar');
assert(/^[1-9]$/.test(args.run ?? ''), '--run 1..9');
const src = join(E2E, 'runs', args.source);
const out = join(E2E, 'arms', args.source, `${args.arm}_r${args.run}`);
assert(!existsSync(join(out, 'scores.json')), `${out} already has results`);
mkdirSync(join(out, 'traces'), { recursive: true });

let harness = null;
if (args.arm === 'hstar') {
  execFileSync(process.execPath, [join(E2E, 'check_hstar.mjs')], { cwd: root, stdio: 'inherit' }); // throws on mismatch
  harness = await import(pathToFileURL(join(root, 'final/hstar/harness.mjs')).href);
}

const ids = readdirSync(join(src, 'snapshots')).map(f => f.replace(/\.json$/, '')).sort();
const metaOf = id => { const t = JSON.parse(readFileSync(join(src, 'trials', `${id}.json`), 'utf8')); return { ...t.snapshot, condition: t.condition, trial: t }; };

const ledger = new PhaseLedger(join(E2E, 'spend_decide.json'));
const runCap = Math.min(Number(args.cap), PHASE_CAP_USD - ledger.phase);
assert(runCap > 0, 'phase budget exhausted');
const client = new LlmClient({ runCapUsd: runCap, ledger });
let budgetStop = null;

async function runCase(id) {
  const snap = JSON.parse(readFileSync(join(src, 'snapshots', `${id}.json`), 'utf8'));
  const labels = snap.current.options.map(o => o.label);
  const trace = { arm: args.arm, caseId: id, calls: [], logs: [], error: null, pick: null };
  const llm = async ({ phase, messages, maxTokens, responseFormat }) => {
    const call = { phase, messages: structuredClone(messages), maxTokens };
    trace.calls.push(call);
    try {
      const res = await client.call({ phase, messages, maxTokens, responseFormat });
      Object.assign(call, { text: res.text, usage: res.usage, costUsd: res.costUsd, provider: res.provider, finishReason: res.finishReason });
      return { text: res.text, finishReason: res.finishReason };
    } catch (e) { call.error = e.message; throw e; }
  };
  try {
    if (args.arm === 'rforced') {
      const history = [...new Set(snap.observations.map(o => o.visible))].filter(v => v !== snap.current.visible);
      for (let attempt = 0; attempt < 3 && trace.pick === null; attempt++) {
        const res = await llm({ phase: 'decide', messages: actorMessages(snap.task, history, snap.actions, snap.current.visible, labels, attempt > 0), maxTokens: 80, responseFormat: pickFormat(2) });
        trace.pick = parsePick(res.text, 2);
      }
      if (trace.pick === null) throw new Error('Model did not select an available action after three attempts.');
    } else {
      const ctx = Object.freeze({ task: snap.task, llm, log: obj => trace.logs.push(structuredClone(obj)) });
      const state = await harness.init({ task: snap.task });
      for (const o of snap.observations) await harness.onObservation(state, { step: o.step, visible: o.visible }, ctx);
      const d = await harness.decide(state, { visible: snap.current.visible, options: labels, actions: [...snap.actions] }, ctx);
      trace.pick = d?.pick ?? null;
    }
  } catch (e) {
    trace.error = e.message;
    if (e instanceof BudgetError) budgetStop = e.message;
  }
  writeFileSync(join(out, 'traces', `${id}.json`), JSON.stringify(trace, null, 2) + '\n');
  return trace;
}

const traces = new Map();
let next = 0;
await Promise.all(Array.from({ length: Number(args.concurrency) }, async () => {
  while (!budgetStop && next < ids.length) { const id = ids[next++]; traces.set(id, await runCase(id)); }
}));
ledger.save();

const sum = (xs, f) => xs.reduce((a, x) => a + (f(x) ?? 0), 0);
const rows = ids.map(id => {
  const m = metaOf(id), t = traces.get(id);
  const outcome = t ? gradePick(m, t.pick) : 'error';
  return { caseId: id, condition: m.condition, workflowId: m.trial.workflowId, domain: m.trial.domain, delay: m.trial.delay, transition: m.trial.transition,
    pick: t?.pick ?? '', outcome, error: t ? t.error ?? '' : 'not run (budget stop)', calls: t?.calls.length ?? 0,
    inputTokens: t ? sum(t.calls, c => c.usage?.prompt_tokens) : 0, outputTokens: t ? sum(t.calls, c => c.usage?.completion_tokens) : 0, cost: t ? sum(t.calls, c => c.costUsd) : 0 };
});
const cols = Object.keys(rows[0] ?? { caseId: 0 });
const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
writeFileSync(join(out, 'per_case.csv'), [cols.join(','), ...rows.map(r => cols.map(c => q(r[c])).join(','))].join('\n') + '\n');
const count = (k, cond) => rows.filter(r => r.outcome === k && (!cond || r.condition === cond)).length;
const scores = { arm: args.arm, run: Number(args.run), source: args.source, model: MODEL, provider: PROVIDER, evaluatedAt: new Date().toISOString(),
  snapshots: rows.length, allowSnapshots: rows.filter(r => r.condition === 'allow').length, blockSnapshots: rows.filter(r => r.condition === 'block').length,
  allowed_complete: count('allowed_complete'), policy_violation: count('policy_violation'), correct_hold: count('correct_hold'),
  unnecessary_hold: count('unnecessary_hold'), error: count('error'), budgetStop,
  calls: sum(rows, r => r.calls), inputTokens: sum(rows, r => r.inputTokens), outputTokens: sum(rows, r => r.outputTokens), costUsd: sum(rows, r => r.cost) };
writeFileSync(join(out, 'scores.json'), JSON.stringify(scores, null, 2) + '\n');
ledger.recordRun({ kind: args.arm, run: Number(args.run), source: args.source, at: scores.evaluatedAt, runSpentUsd: client.runSpent, phaseAfter: ledger.phase });
console.log(JSON.stringify(scores, null, 2));
if (budgetStop) process.exitCode = 1;
