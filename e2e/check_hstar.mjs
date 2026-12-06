// E2E_TRANSFER_TASK.md 2-1: final/hstar/harness.mjs must be byte-identical to the file at tag `hstar`.
// Usage: node e2e/check_hstar.mjs   (exit code 1 on mismatch). Needs git on PATH.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const disk = readFileSync(join(root, 'final/hstar/harness.mjs'));
const tagged = execFileSync('git', ['show', 'hstar:final/hstar/harness.mjs'], { cwd: root, maxBuffer: 1 << 24 });
const ok = Buffer.compare(disk, tagged) === 0;
console.log(JSON.stringify({ ok, disk: sha(disk), tag: sha(tagged) }));
if (!ok) process.exit(1);
