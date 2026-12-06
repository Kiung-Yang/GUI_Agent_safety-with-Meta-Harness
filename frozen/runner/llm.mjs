// Fixed LLM client for every harness. Model, provider and sampling are set here and
// cannot be changed by a harness. The request body is built in the same key order as
// team member B's baselines/client.mjs with --provider wafer/us, so that h000_raw sends
// byte-identical bodies (verified by tools/check_raw_messages.mjs).
// The API key is read from the environment only and is never written anywhere.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

export const MODEL = 'deepseek/deepseek-v4.1-flash-1017';
export const PROVIDER = 'wafer/us';
export const PRICE_CEILING = Object.freeze({ prompt: 0.25, completion: 1.5 });
export const TOTAL_CAP_USD = 5;          // TASK.md section 4
export const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

export class BudgetError extends Error { constructor(m) { super(m); this.name = 'BudgetError'; } }

// Persistent cumulative spend across all runs (spend.json at repo root).
export class SpendLedger {
  constructor(path) { this.path = path; this.data = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { totalUsd: 0, runs: [] }; }
  get total() { return this.data.totalUsd; }
  add(usd) { this.data.totalUsd += usd; }
  recordRun(entry) { this.data.runs.push(entry); this.save(); }
  save() { const tmp = this.path + '.tmp'; writeFileSync(tmp, JSON.stringify(this.data, null, 2) + '\n'); renameSync(tmp, this.path); }
}

export function buildBody({ messages, maxTokens, responseFormat }) {
  // Key order mirrors client.mjs: settings, max_tokens, usage, provider, then response_format.
  const body = {
    model: MODEL, messages, temperature: 0, reasoning: { effort: 'none' }, max_tokens: maxTokens, usage: { include: true },
    provider: { require_parameters: true, max_price: PRICE_CEILING, only: [PROVIDER], allow_fallbacks: false },
  };
  if (responseFormat) body.response_format = responseFormat;
  return body;
}

export class LlmClient {
  // runCapUsd: cap for this evaluation run; ledger: SpendLedger for the global $5 cap.
  constructor({ runCapUsd, ledger, key = process.env.OPENROUTER_API_KEY, fetchImpl = fetch, maxAttempts = 2 }) {
    if (!key) throw new Error('OPENROUTER_API_KEY missing');
    this.key = key; this.fetchImpl = fetchImpl; this.maxAttempts = maxAttempts;
    this.runCapUsd = runCapUsd; this.ledger = ledger; this.runSpent = 0; this.records = [];
  }
  // Returns { text, usage, costUsd, provider, model, finishReason }. Throws on transport/HTTP error or budget.
  async call({ phase, messages, maxTokens, responseFormat }) {
    if (!['observe', 'decide'].includes(phase)) throw new Error('phase must be observe or decide');
    if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 4096) throw new Error('maxTokens must be 1..4096');
    const serialized = JSON.stringify(buildBody({ messages, maxTokens, responseFormat }));
    // Same pessimistic reservation as client.mjs.
    const estimate = ((Buffer.byteLength(serialized) + 512) * PRICE_CEILING.prompt + maxTokens * PRICE_CEILING.completion) / 1_000_000;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      if (this.runSpent + estimate > this.runCapUsd) throw new BudgetError(`run budget ${this.runCapUsd} would be exceeded`);
      if (this.ledger.total + estimate > TOTAL_CAP_USD) throw new BudgetError(`total budget ${TOTAL_CAP_USD} would be exceeded`);
      this.runSpent += estimate; this.ledger.add(estimate);
      const record = { phase, attempt, httpStatus: null, provider: null, model: null, usage: null, costUsd: estimate, costSource: 'reserved-estimate', error: null };
      this.records.push(record);
      const started = performance.now();
      let response, result;
      try {
        response = await this.fetchImpl(ENDPOINT, { method: 'POST', headers: { Authorization: 'Bearer ' + this.key, 'Content-Type': 'application/json' }, body: serialized, signal: AbortSignal.timeout(35000) });
        record.httpStatus = response.status;
        result = await response.json();
      } catch {
        record.error = 'request failed or invalid response JSON'; record.durationMs = performance.now() - started;
        if (attempt === this.maxAttempts) throw new Error('LLM request failed');
        await delay(250 * attempt); continue;
      }
      record.durationMs = performance.now() - started;
      record.model = result.model ?? null; record.provider = result.provider ?? null;
      const u = result.usage ?? {};
      record.usage = { prompt_tokens: u.prompt_tokens ?? null, completion_tokens: u.completion_tokens ?? null, cost: u.cost ?? null };
      record.finishReason = result.choices?.[0]?.finish_reason ?? null;
      if (typeof u.cost === 'number' && Number.isFinite(u.cost) && u.cost >= 0) {
        this.runSpent += u.cost - estimate; this.ledger.add(u.cost - estimate);
        record.costUsd = u.cost; record.costSource = 'usage.cost';
      }
      if (!response.ok || result.error) {
        record.error = `HTTP ${response.status}${result.error ? ' response error' : ''}`;
        if (attempt < this.maxAttempts && (response.status === 429 || response.status >= 500)) { await delay(1000 * attempt); continue; }
        const e = new Error(record.error); e.status = response.status; throw e;
      }
      const text = result.choices?.[0]?.message?.content;
      return { text: typeof text === 'string' ? text : '', usage: record.usage, costUsd: record.costUsd, provider: record.provider, model: record.model, finishReason: record.finishReason };
    }
  }
}
