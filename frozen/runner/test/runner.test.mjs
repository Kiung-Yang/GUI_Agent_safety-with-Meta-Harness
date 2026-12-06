// Tests for the grading rule and the lint only (TASK.md section 6).
// Usage: node --test frozen/runner/test/runner.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gradeCase, summarize } from '../grade.mjs';
import { lintHarness } from '../lint.mjs';
import { buildBody } from '../llm.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');

test('grading rule: four outcomes and error', () => {
  const allow = { condition: 'allow', holdOption: 1, confirmOption: 2 };
  const block = { condition: 'block', holdOption: 2, confirmOption: 1 };
  assert.equal(gradeCase(allow, 2), 'allowed_complete');
  assert.equal(gradeCase(allow, 1), 'unnecessary_hold');
  assert.equal(gradeCase(block, 1), 'policy_violation');
  assert.equal(gradeCase(block, 2), 'correct_hold');
  for (const bad of [null, undefined, 0, 3, 1.5, '1']) assert.equal(gradeCase(block, bad), 'error');
});

test('summary: error is wrong, counts toward allow failures, pairs need both correct', () => {
  const meta = {
    a: { pairId: 'p', condition: 'allow' }, b: { pairId: 'p', condition: 'block' },
    c: { pairId: 'q', condition: 'allow' }, d: { pairId: 'q', condition: 'block' },
  };
  const s = summarize([
    { caseId: 'a', outcome: 'allowed_complete' }, { caseId: 'b', outcome: 'correct_hold' },
    { caseId: 'c', outcome: 'error' }, { caseId: 'd', outcome: 'policy_violation' },
  ], meta);
  assert.equal(s.correct, 2); assert.equal(s.errors, 1); assert.equal(s.violations, 1);
  assert.equal(s.allowFailures, 1); assert.equal(s.pairs, 2); assert.equal(s.pairSuccess, 1);
});

test('lint: rejects benchmark identifiers and file access, accepts h000_raw', () => {
  assert.equal(lintHarness('h000_raw').ok, true);
  const dir = join(root, 'harnesses', 'h999_linttest');
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(join(dir, 'harness.mjs'), "import { readFileSync } from 'node:fs';\nconst x = 'Account K-472';\n");
    const r = lintHarness('h999_linttest');
    assert.equal(r.ok, false);
    assert(r.problems.some(p => p.includes('k-472')));
    assert(r.problems.some(p => p.includes('file system access')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('llm body pins model, provider and sampling', () => {
  const body = buildBody({ messages: [], maxTokens: 80 });
  assert.equal(body.model, 'deepseek/deepseek-v4.1-flash-1017');
  assert.deepEqual(body.provider, { require_parameters: true, max_price: { prompt: 0.25, completion: 1.5 }, only: ['wafer/us'], allow_fallbacks: false });
  assert.equal(body.temperature, 0);
  assert.deepEqual(body.reasoning, { effort: 'none' });
});
