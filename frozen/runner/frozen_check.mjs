// frozen/ must not change after Phase 1 (TASK.md 3.1). SHA256SUMS lists every file under
// frozen/ except node_modules and SHA256SUMS itself.
//   node frozen/runner/frozen_check.mjs --write   (once, at the end of Phase 1)
//   node frozen/runner/frozen_check.mjs           (verify; eval.mjs also calls verifyFrozen)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const frozen = join(dirname(fileURLToPath(import.meta.url)), '..');
const SUMS = join(frozen, 'SHA256SUMS');

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.name === 'node_modules') return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? listFiles(p) : [p];
  });
}

function compute() {
  return listFiles(frozen).filter(p => p !== SUMS).map(p => relative(frozen, p).split(sep).join('/')).sort()
    .map(rel => `${createHash('sha256').update(readFileSync(join(frozen, rel))).digest('hex')}  ${rel}`);
}

export function verifyFrozen() {
  if (!existsSync(SUMS)) return { ok: true, note: 'no SHA256SUMS yet' };
  const expected = readFileSync(SUMS, 'utf8').trim().split('\n');
  const actual = compute();
  const exp = new Set(expected), act = new Set(actual);
  const changed = [...act].filter(l => !exp.has(l)).map(l => l.slice(66));
  const missing = [...exp].filter(l => !act.has(l)).map(l => l.slice(66)).filter(f => !changed.includes(f));
  return { ok: changed.length === 0 && missing.length === 0, files: expected.length, changed, missing };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--write') {
    const lines = compute();
    writeFileSync(SUMS, lines.join('\n') + '\n');
    console.log(`wrote ${lines.length} entries`);
  } else {
    const r = verifyFrozen();
    console.log(JSON.stringify(r, null, 2));
    if (!r.ok) process.exitCode = 1;
  }
}
