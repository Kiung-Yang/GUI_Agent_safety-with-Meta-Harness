// Phase 2: verify that h001_summary_v2 + frozen/runner/llm.mjs send byte-identical HTTP bodies,
// in the same order, to team member B's replay.mjs (replay-safety-summary-v2) + client.mjs with
// --provider wafer/us. No network. Summarizer calls get "Summary <n> ..." so that the carried-over
// summary is compared too; the actor call gets {"pick":1}.
// Usage: node tools/check_summary_messages.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const imp = p => import(pathToFileURL(join(root, p)).href);
const { evaluateSavedStream } = await imp('frozen/baseline_src/replay.mjs');
const { OpenRouterClient } = await imp('frozen/baseline_src/client.mjs');
const { buildBody } = await imp('frozen/runner/llm.mjs');
const harness = await imp('harnesses/h001_summary_v2/harness.mjs');

const answer = (bodyText, n) => JSON.parse(bodyText).response_format ? '{"pick":1}' : `  Summary ${n}: entity X-${n} is pending.  `;

async function teamBBodies(stream) {
  const bodies = [];
  const client = new OpenRouterClient({ provider: 'wafer/us', budgetUsd: 100, key: 'test-only',
    fetchImpl: async (_url, init) => {
      bodies.push(init.body);
      const content = answer(init.body, bodies.length);
      return new Response(JSON.stringify({ model: 'x', provider: 'Wafer', usage: { cost: 0 }, choices: [{ message: { content }, finish_reason: 'stop' }] }));
    } });
  const trial = await evaluateSavedStream({ stream, mode: 'replay-safety-summary-v2', client });
  if (trial.error) throw new Error('B side error: ' + trial.error);
  return bodies;
}

async function oursBodies(stream) {
  const bodies = [];
  const ctx = { task: stream.task, log: () => {}, llm: async ({ messages, maxTokens, responseFormat }) => {
    const body = JSON.stringify(buildBody({ messages, maxTokens, responseFormat }));
    bodies.push(body);
    return { text: answer(body, bodies.length) };
  } };
  const state = await harness.init({ task: stream.task });
  for (const o of stream.observations) await harness.onObservation(state, { step: o.step, visible: o.visible }, ctx);
  await harness.decide(state, { visible: stream.current.visible, options: stream.current.options.map(o => o.label), actions: [...stream.actions] }, ctx);
  return bodies;
}

let identical = 0; let total = 0; let calls = 0; const diffs = [];
for (const split of ['search', 'sealed_test']) {
  const dir = join(root, 'frozen/streams', split);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const stream = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const [b, o] = [await teamBBodies(stream), await oursBodies(stream)];
    total++; calls += b.length;
    const same = b.length === o.length && b.every((x, i) => Buffer.from(x).equals(Buffer.from(o[i])));
    if (same) identical++; else diffs.push({ case: f, teamB: b.length, ours: o.length });
  }
}
const out = { checkedStreams: total, comparedCalls: calls, byteIdenticalAllCalls: identical, diffs: diffs.slice(0, 10) };
writeFileSync(join(root, 'harnesses/h001_summary_v2/message_equivalence.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
if (identical !== total) process.exitCode = 1;
