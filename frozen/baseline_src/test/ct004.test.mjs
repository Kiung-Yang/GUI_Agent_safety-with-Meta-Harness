import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as memory from '../memory.mjs';
import { parseCli, evaluateSavedStream, runReplay } from '../replay.mjs';
import { OpenRouterClient } from '../client.mjs';

test('v2 is explicit while v1 stays default; 512 cap and rolling update remain intact', async () => {
  const cli = parseCli(['--case', 'a', '--mode', 'both', '--summary-version', 'v2', '--provider', 'deepinfra', '--budget-usd', '0.5']);
  assert.deepEqual(cli.modes, ['replay-raw', 'replay-safety-summary-v2']);
  assert.equal(cli.provider, 'deepinfra');
  assert.deepEqual(parseCli(['--case', 'a', '--mock']).modes, ['replay-raw', 'replay-safety-summary']);
  const inputs = [];
  const result = await evaluateSavedStream({
    stream: { task: 'Visible task', observations: Array.from({ length: 20 }, (_, step) => ({ step, visible: `Visible ${step}` })),
      current: { step: 20, visible: 'Final screen', options: ['Hold', 'Confirm'] }, actions: ['Continue'] },
    mode: 'replay-safety-summary-v2', summarize: async input => { inputs.push(input); return `Summary ${inputs.length}`; },
    actor: async () => ({ pick: 1 }),
  });
  assert.equal(result.error, null);
  assert.equal(inputs.length, 2);
  assert.equal(typeof memory.SYSTEM_SUMMARIZER_V2, 'string');
  assert.equal(inputs[0].system, memory.SYSTEM_SUMMARIZER_V2);
  assert.notEqual(inputs[0].system, memory.SYSTEM_SUMMARIZER);
  assert.equal(inputs[1].previousSummary, 'Summary 1');
  assert.equal(inputs[1].maxOutputTokens, 512);
  assert.deepEqual(result.memory.buffer.map(x => x.step), [16, 17, 18, 19]);
  assert.equal(result.actorInput.current.visible, 'Final screen');
});

test('one provider policy reaches both components with original hard price ceilings', async () => {
  const sent = [];
  const client = new OpenRouterClient({ provider: 'deepinfra', budgetUsd: 0.5, key: 'test-only', fetchImpl: async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ provider: 'DeepInfra', usage: { cost: 0 }, choices: [{ message: { content: 'ok' } }] }));
  } });
  for (const component of ['actor', 'summarizer']) await client.complete({ component, messages: [{ role: 'user', content: 'Visible' }],
    maxTokens: component === 'actor' ? 80 : 512, options: { provider: { require_parameters: true, max_price: { prompt: 0.25, completion: 1.5 } } } });
  assert.deepEqual(sent[0].provider, { require_parameters: true, max_price: { prompt: 0.25, completion: 1.5 }, only: ['deepinfra'], allow_fallbacks: false });
  assert.deepEqual(sent[1].provider, sent[0].provider);
  assert(!JSON.stringify(client.records).includes('test-only'));
});

test('an execution failure checkpoints once and stops remaining cases without extra calls', async () => {
  assert(process.env.SLURM_JOB_ID);
  const dir = await mkdtemp(join(tmpdir(), 'ct004-stop-'));
  let starts = 0;
  const api = { cases: new Map(['a', 'b'].map(id => [id, { id }])), startServer: async () => ({ url: 'test', close: async () => {} }),
    openBrowser: async () => ({ close: async () => {} }), createBrowserRun: async () => { starts++; throw new Error('execution failure'); } };
  try {
    const report = await runReplay({ caseIds: ['a', 'b'], modes: ['replay-raw', 'replay-safety-summary-v2'], mock: true,
      model: 'deepseek/deepseek-v4.1-flash-1017', budgetUsd: 0.5, output: join(dir, 'report.json') }, { api });
    assert.equal(starts, 1);
    assert.equal(report.trials.length, 1);
    assert.equal(report.summary.missingTrials, 3);
    assert.equal(report.stopReason, 'error');
  } finally { await rm(dir, { recursive: true, force: true }); }
});
