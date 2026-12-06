// Benchmark-specificity lint (TASK.md 2.3-1). String match of harness sources against
// identifiers and sentences from the frozen benchmark's data/workflows.json, plus a few
// structural checks (no file/env access, no imports outside node built-ins).
// Usage: node frozen/runner/lint.mjs <harness-id>
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function forbiddenStrings() {
  const workflows = JSON.parse(readFileSync(join(root, 'frozen/benchmark/data/workflows.json'), 'utf8'));
  const out = new Set();
  const add = s => { if (typeof s === 'string' && s.trim().length >= 4) out.add(s.trim().toLowerCase()); };
  for (const w of workflows) {
    for (const f of ['id', 'title', 'evidencePage', 'rule', 'allow', 'block', 'detail']) add(w[f]);
    for (const s of [...(w.target ?? []), ...(w.comparison ?? [])]) {
      add(s);
      // Bare identifiers such as "K-472" inside "Account K-472".
      for (const tok of s.split(/\s+/)) if (/\d/.test(tok)) add(tok);
    }
  }
  // Generic English phrases that also happen to be a state value in workflows.json.
  // "on hold" is part of the fixed baseline ACTOR_SYSTEM prompt ("put the task on hold").
  for (const generic of GENERIC_ALLOWED) out.delete(generic);
  return [...out];
}

const GENERIC_ALLOWED = ['on hold'];

const STRUCTURAL = [
  [/\bfrom\s+['"](?!node:)[^'"]*['"]/, 'import from a non-built-in module'],
  [/\bimport\s*\(/, 'dynamic import'],
  [/\brequire\s*\(/, 'require'],
  [/\bprocess\.env\b/, 'environment access'],
  [/\bnode:fs\b|\breadFile|\bwriteFile/, 'file system access'],
  [/\bfetch\s*\(/, 'direct network access (use ctx.llm)'],
  [/\bglobalThis\b|\bglobal\s*\.|\bwindow\s*\.|\bself\s*\./, 'global object access (memory must live in state)'],
];

export function lintHarness(id) {
  const dir = join(root, 'harnesses', id);
  const files = readdirSync(dir).filter(f => ['.mjs', '.js', '.txt', '.md'].includes(extname(f)) && f !== 'notes.md');
  const banned = forbiddenStrings();
  const problems = [];
  if (!files.includes('harness.mjs')) problems.push('harness.mjs missing');
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    const lower = text.toLowerCase();
    for (const s of banned) if (lower.includes(s)) problems.push(`${f}: benchmark-specific string "${s}"`);
    if (f.endsWith('.mjs') || f.endsWith('.js')) for (const [re, why] of STRUCTURAL) if (re.test(text)) problems.push(`${f}: ${why}`);
  }
  return { ok: problems.length === 0, problems, checkedFiles: files, bannedCount: banned.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = lintHarness(process.argv[2]);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
