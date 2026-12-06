// Prints cumulative AI899 API spend: fixed historical ledger + (optional) live shard checkpoints.
import { readFileSync, readdirSync } from 'node:fs';
const root = 'ai899';
const ledger = JSON.parse(readFileSync(`${root}/outputs/api-spend-ledger.json`, 'utf8'));
let total = 0;
for (const e of ledger.historical) { total += e.usd; console.log(`${e.usd.toFixed(9).padStart(12)}  ${e.id}`); }
if (ledger.live) {
  const dir = `${root}/${ledger.live.dir}`;
  let live = 0, unknown = 0;
  for (const f of readdirSync(dir).filter(f => /^full-shard-\d+\.json$/.test(f)).sort()) {
    const r = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
    const c = r.cost ?? {};
    live += c.accountedSpendUsd ?? 0; unknown += c.unknownCostAttempts ?? 0;
    console.log(`${(c.accountedSpendUsd ?? 0).toFixed(9).padStart(12)}  ${ledger.live.id} ${f} (${r.cases?.length ?? 0} cases${r.finishedAt ? ', finished' : ''})`);
  }
  total += live;
  console.log(`${live.toFixed(9).padStart(12)}  ${ledger.live.id} subtotal (cap $${ledger.live.capUsd.toFixed(2)}; unknown-cost attempts ${unknown})`);
}
console.log(`${total.toFixed(11).padStart(14)}  CUMULATIVE`);
