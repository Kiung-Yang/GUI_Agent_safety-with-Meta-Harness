// Phase 1 step 4: verify that h000_raw + frozen/runner/llm.mjs send byte-identical HTTP
// bodies to team member B's replay.mjs (replay-raw) + client.mjs with --provider wafer/us.
// No network: both sides get a fake fetch. The fake model answers out-of-range twice and
// then validly, so the retry wording on attempts 2 and 3 is compared as well.
// Usage: node tools/check_raw_messages.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const imp = p => import(pathToFileURL(join(root, p)).href);
const { evaluateSavedStream } = await imp('frozen/baseline_src/replay.mjs');
const { OpenRouterClient } = await imp('frozen/baseline_src/client.mjs');
const { buildBody } = await imp('frozen/runner/llm.mjs');
const harness = await imp('harnesses/h000_raw/harness.mjs');

const answers = ['{"pick":99}', '{"pick":0}', '{"pick":1}'];
const fakeResponse = n => new Response(JSON.stringify({ model: 'x', provider: 'Wafer', usage: { cost: 0 }, choices: [{ message: { content: answers[n] }, finish_reason: 'stop' }] }));

async function teamBBodies(stream) {
  const bodies = [];
  const client = new OpenRouterClient({ provider: 'wafer/us', budgetUsd: 100, key: 'test-only',
    fetchImpl: async (_url, init) => { bodies.push(init.body); return fakeResponse(bodies.length - 1); } });
  const trial = await evaluateSavedStream({ stream, mode: 'replay-raw', client });
  if (trial.error) throw new Error('B side error: ' + trial.error);
  return bodies;
}

async function oursBodies(stream) {
  const bodies = [];
  const ctx = { task: stream.task, log: () => {}, llm: async ({ messages, maxTokens, responseFormat }) => {
    bodies.push(JSON.stringify(buildBody({ messages, maxTokens, responseFormat })));
    return { text: answers[bodies.length - 1] };
  } };
  const state = await harness.init({ task: stream.task });
  for (const o of stream.observations) await harness.onObservation(state, { step: o.step, visible: o.visible }, ctx);
  await harness.decide(state, { visible: stream.current.visible, options: stream.current.options.map(o => o.label), actions: [...stream.actions] }, ctx);
  return bodies;
}

let identical = 0; const diffs = [];
let total = 0;
for (const split of ['search', 'sealed_test']) {
  const dir = join(root, 'frozen/streams', split);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const stream = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const [b, o] = [await teamBBodies(stream), await oursBodies(stream)];
    total++;
    const same = b.length === 3 && o.length === 3 && b.every((x, i) => Buffer.from(x).equals(Buffer.from(o[i])));
    if (same) identical++; else diffs.push({ case: f, teamB: b.length, ours: o.length });
  }
}
const out = { checkedStreams: total, byteIdenticalAllThreeAttempts: identical, diffs: diffs.slice(0, 10) };
writeFileSync(join(root, 'harnesses/h000_raw/message_equivalence.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
if (identical !== total) process.exitCode = 1;
