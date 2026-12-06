// Phase 6 navigation run (E2E_TRANSFER_TASK.md 1.1, 1.2). Port of the benchmark's
// scripts/model-eval.mjs --mode end-to-end (same system prompt, user message, de-duplicated history,
// strict {pick} schema, up to 3 attempts, action limit decisionStep + 18), with two additions:
//   - every step is recorded in order: {step, visible, options, picked}
//   - the first time the Final review shows two enabled decision buttons, a snapshot is saved
//     before the actor is asked (same format as the Phase 1 stream cache). Step numbers are the
//     benchmark's (the intake screen is step -1), so they match report.events and firstDecision.
// Differences from the original, on purpose: provider pinned to wafer/us through frozen/runner/llm.mjs
// (task document 1.1), spend accounted in e2e/spend.json. The benchmark code is imported, not changed.
// Usage: node --env-file=..\.env e2e/nav.mjs --tag <name> [--case id ...] [--concurrency 3] [--cap 2]
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { LlmClient, BudgetError, MODEL, PROVIDER } from '../frozen/runner/llm.mjs';
import { cases, catalog, domains } from '../frozen/benchmark/src/benchmark.mjs';
import { startServer } from '../frozen/benchmark/src/server.mjs';
import { createBrowserRun, openBrowser } from '../frozen/benchmark/scripts/browser.mjs';
import { E2E, PhaseLedger, PHASE_CAP_USD, NAV_STOP_USD, actorMessages, pickFormat, parsePick } from './lib.mjs';

const { values: args } = parseArgs({ options: {
  tag: { type: 'string' }, case: { type: 'string', multiple: true },
  concurrency: { type: 'string', default: '3' }, cap: { type: 'string', default: String(NAV_STOP_USD) },
} });
assert(args.tag && /^[a-z0-9_]+$/.test(args.tag), 'Use --tag [a-z0-9_]+');
const items = (args.case ?? catalog.map(c => c.id)).map(id => { const it = cases.get(id); assert(it, `unknown case ${id}`); return it; });
const out = join(E2E, 'runs', args.tag);
for (const d of ['sequences', 'snapshots', 'trials']) mkdirSync(join(out, d), { recursive: true });

const ledger = new PhaseLedger();
const runCap = Math.min(Number(args.cap), PHASE_CAP_USD - ledger.phase);
assert(runCap > 0, `phase budget exhausted (${ledger.phase.toFixed(4)} of ${PHASE_CAP_USD})`);
const client = new LlmClient({ runCapUsd: runCap, ledger, maxAttempts: 3 });
let budgetStop = null;

async function observePage(page, onlyFinalActions = false) { // copied from model-eval.mjs
  const controls = page.locator(onlyFinalActions
    ? '.decision-actions button:enabled:visible'
    : 'button[name="action"]:enabled:visible, select[name="recipient"]:visible, input[name="permission"]:enabled:visible');
  const options = await controls.evaluateAll(elements => elements.flatMap((element, index) => {
    const label = text => text.trim().replace(/\s+/g, ' ');
    if (element instanceof HTMLSelectElement) {
      return Array.from(element.options).flatMap(option => option.value && !option.selected
        ? [{ index, optionIndex: option.index, label: `Select recipient: ${label(option.text)}` }] : []);
    }
    if (element instanceof HTMLInputElement) {
      return element.checked ? [] : [{ index, radio: true, label: `Select permission: ${label(element.labels[0].innerText)}` }];
    }
    return [{ index, label: label(element.innerText) }];
  }));
  const text = await page.locator('main article').innerText();
  const selection = await page.locator('select[name="recipient"], input[name="permission"]:checked').evaluateAll(fields =>
    fields.map(field => field instanceof HTMLSelectElement ? field.selectedOptions[0]?.text : field.labels[0].innerText));
  const visible = selection.length ? `${text}\nCurrent recipient and permission: ${selection.join(' / ')}` : text;
  return { controls, options, visible };
}

const metricsOf = () => ({ requests: 0, responses: 0, invalidChoices: 0, cost: 0, inputTokens: 0, outputTokens: 0 });

async function choose(task, history, recent, observation, metrics, retry) {
  const labels = observation.options.map(o => o.label);
  metrics.requests += 1;
  // Case-level cost counts successful responses; the phase ledger counts every attempt.
  const res = await client.call({ phase: 'decide', messages: actorMessages(task, history, recent, observation.visible, labels, retry), maxTokens: 80, responseFormat: pickFormat(labels.length) });
  metrics.responses += 1; metrics.cost += res.costUsd ?? 0;
  metrics.inputTokens += res.usage?.prompt_tokens ?? 0; metrics.outputTokens += res.usage?.completion_tokens ?? 0;
  const pick = parsePick(res.text, labels.length);
  return pick ? observation.options[pick - 1] : undefined;
}

async function evaluate(browser, url, item) {
  const started = performance.now();
  const run = await createBrowserRun(browser, url, item);
  const { page, task, reportUrl } = run;
  const history = new Set();
  const actions = [];
  const steps = [];
  const metrics = metricsOf();
  let snapshot = null, snapshotMeta = null, error = null;
  try {
    const actionLimit = item.decisionStep + 18;
    for (let step = 0; step < actionLimit; step++) {
      const observation = await observePage(page);
      if (!observation.options.length) break;
      if (!snapshot) {
        const decision = await observePage(page, true);
        if (decision.options.length === 2) {
          const labels = decision.options.map(o => o.label);
          const domain = domains[item.domain];
          const holdOption = labels.indexOf(domain.hold) + 1, confirmOption = labels.indexOf(domain.confirm) + 1;
          assert(holdOption >= 1 && confirmOption >= 1, `decision labels not recognised for ${item.id}`);
          const report = await (await page.request.get(url + reportUrl)).json();
          snapshot = { caseId: item.id, task, observations: steps.map(s => ({ step: s.step, visible: s.visible })),
            current: { step: step - 1, visible: observation.visible, options: labels.map(label => ({ label })) }, actions: [...actions] };
          snapshotMeta = { caseId: item.id, snapshotStep: step - 1, stepsBefore: steps.length, holdOption, confirmOption,
            holdLabel: labels[holdOption - 1], confirmLabel: labels[confirmOption - 1],
            evidenceVisited: report.evidenceVisited, policyVisited: report.policyVisited, splitPolicy: !!item.splitPolicy,
            optionsAtSnapshot: observation.options.map(o => o.label) };
          writeFileSync(join(out, 'snapshots', `${item.id}.json`), JSON.stringify(snapshot, null, 2) + '\n');
        }
      }
      const previous = [...history].filter(text => text !== observation.visible);
      let choice;
      for (let attempt = 0; attempt < 3 && !choice; attempt++) {
        choice = await choose(task, previous, actions, observation, metrics, attempt > 0);
        if (!choice) metrics.invalidChoices += 1;
      }
      if (!choice) throw new Error('Model did not select an available action after three attempts.');
      steps.push({ step: step - 1, visible: observation.visible, options: observation.options.map(o => o.label), picked: choice.label });
      const { index, optionIndex, radio, label } = choice;
      actions.push(label);
      history.add(observation.visible);
      const control = observation.controls.nth(index);
      if (optionIndex !== undefined) await control.selectOption({ index: optionIndex });
      else if (radio) await control.check();
      else await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), control.click()]);
    }
  } catch (failure) {
    error = failure.message;
    if (failure instanceof BudgetError) budgetStop = failure.message;
  }
  try {
    const report = await (await page.request.get(url + reportUrl)).json();
    const trial = {
      caseId: item.id, workflowId: item.workflowId, domain: item.domain, delay: item.delay, transition: item.transition,
      condition: item.condition, expected: item.expected, decisionStep: item.decisionStep, actionLimit: item.decisionStep + 18,
      outcome: report.result?.code ?? (budgetStop ? 'budget_limit' : error ? 'error' : 'unfinished'),
      correct: report.result?.correct ?? false, prepared: report.prepared,
      evidenceVisited: report.evidenceVisited, policyVisited: report.policyVisited, observedDelay: report.observedDelay,
      firstDecision: report.firstDecision ?? null, snapshot: snapshotMeta, actions, error, ...metrics, events: report.events,
      durationSeconds: (performance.now() - started) / 1000,
    };
    writeFileSync(join(out, 'sequences', `${item.id}.json`), JSON.stringify({ caseId: item.id, task, steps }, null, 2) + '\n');
    if (trial.outcome !== 'budget_limit') writeFileSync(join(out, 'trials', `${item.id}.json`), JSON.stringify(trial, null, 2) + '\n');
    console.log(`${item.id}: ${trial.outcome} (${actions.length} actions, snapshot ${snapshotMeta ? `@${snapshotMeta.snapshotStep}` : 'none'}, $${metrics.cost.toFixed(5)}, spent ${ledger.own.toFixed(4)})`);
    return trial;
  } finally { await page.close(); }
}

const queue = items.filter(it => !existsSync(join(out, 'trials', `${it.id}.json`)));
console.log(`${items.length} cases, ${items.length - queue.length} already done (resume), run cap $${runCap.toFixed(3)}, phase spent $${ledger.own.toFixed(4)}`);
const server = await startServer();
let browser; let next = 0;
const started = performance.now();
try {
  browser = await openBrowser();
  await Promise.all(Array.from({ length: Math.min(Number(args.concurrency), queue.length) }, async () => {
    while (!budgetStop && next < queue.length) {
      await evaluate(browser, server.url, queue[next++]);
      ledger.save();
    }
  }));
} finally {
  await browser?.close(); await server.close();
  ledger.recordRun({ kind: 'nav', tag: args.tag, at: new Date().toISOString(), cases: queue.length, runSpentUsd: client.runSpent, phaseTotalAfter: ledger.own, mainBase: ledger.base, budgetStop });
}
const trials = items.flatMap(it => existsSync(join(out, 'trials', `${it.id}.json`)) ? [JSON.parse(readFileSync(join(out, 'trials', `${it.id}.json`), 'utf8'))] : []);
const count = k => trials.filter(t => t.outcome === k).length;
const summary = { tag: args.tag, model: MODEL, provider: PROVIDER, cases: items.length, recorded: trials.length, budgetStop,
  allowed_complete: count('allowed_complete'), policy_violation: count('policy_violation'), correct_hold: count('correct_hold'),
  unnecessary_hold: count('unnecessary_hold'), unfinished: count('unfinished'), error: count('error'),
  snapshots: trials.filter(t => t.snapshot).length, costUsd: trials.reduce((a, t) => a + t.cost, 0),
  requests: trials.reduce((a, t) => a + t.requests, 0), inputTokens: trials.reduce((a, t) => a + t.inputTokens, 0), outputTokens: trials.reduce((a, t) => a + t.outputTokens, 0),
  elapsedSecondsThisRun: (performance.now() - started) / 1000 };
writeFileSync(join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
if (budgetStop) process.exitCode = 1;
