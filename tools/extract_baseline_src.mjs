// Restore client.mjs / memory.mjs / replay.mjs / package.json from team member B's
// source-snapshot.md, using the byte ranges and SHA-256 digests in manifest.json.
// Usage: node tools/extract_baseline_src.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(root, 'reference/ai899_gui-b60daff/reports/artifacts/2026-12-05_1950_KST_full-summary-v2');
const manifest = JSON.parse(readFileSync(join(art, 'manifest.json'), 'utf8'));
const snap = manifest.snapshots.find(s => s.filename === 'source-snapshot.md');
const bytes = readFileSync(join(art, snap.filename));
const sha = b => createHash('sha256').update(b).digest('hex');

console.log(`snapshot bytes ${bytes.length} (manifest ${snap.bytes}), sha ok=${sha(bytes) === snap.sha256}`);
let ok = true;
for (const f of snap.files) {
  const slice = bytes.subarray(f.startByte, f.endByte);
  const good = slice.length === f.bytes && sha(slice) === f.sha256;
  ok &&= good;
  console.log(`${f.path}: bytes ${slice.length}/${f.bytes} sha ${good ? 'OK' : 'MISMATCH'}`);
  if (!good) continue;
  const out = join(root, 'frozen/baseline_src', f.path.replace(/^baselines\//, ''));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, slice);
}
if (!ok) process.exitCode = 1;
