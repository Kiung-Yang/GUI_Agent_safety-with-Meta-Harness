// CT-007: verify project model spend from the raw run files (no API calls).
// Each billed run is one checkpoint file with its own Slurm job id; derived/aggregate files are not counted.
// Usage: node verify-spend.mjs   (prints per-run accounted spend, unknown-cost attempts, groups and total as JSON)
import { readFileSync, existsSync } from 'node:fs';
const O = 'ai899/outputs';
const RUNS = [
  { group: 'CT-003 smoke + v1 pilot', id: 'CT-003 upstream smoke', file: '2026-12-05_1836_KST_live-shared/upstream-smoke.json' },
  { group: 'CT-003 smoke + v1 pilot', id: 'CT-003 shared pilot', file: '2026-12-05_1836_KST_live-shared/pilot.json' },
  ...[0, 1, 2, 3].map(i => ({ group: 'CT-004 full raw/summary', id: `CT-004 shard ${i}`, file: `2026-12-05_1950_KST_full-summary-v2/shard-${i}.json` })),
  { group: 'CT-005-R1 dev r1+r2', id: 'CT-005-R1 dev r1', file: '2026-12-05_CT005-R1_guardrail-pilot/dev.json' },
  { group: 'CT-005-R1 dev r1+r2', id: 'CT-005-R1 dev r2', file: '2026-12-05_CT005-R1_guardrail-pilot/dev-r2.json' },
  { group: 'CT-005-R1 guard pilot', id: 'CT-005-R1 pilot r2', file: '2026-12-05_CT005-R1_guardrail-pilot/pilot-r2.json' },
  ...[0, 1, 2, 3, 4, 5].map(i => ({ group: 'CT-006 full guard', id: `CT-006 shard ${i}`, file: `2026-12-05_CT006_full-guardrail/full-shard-${i}.json` })),
];
const rows = RUNS.map(r => {
  const path = `${O}/${r.file}`;
  if (!existsSync(path)) return { ...r, missing: true, usd: 0 };
  const j = JSON.parse(readFileSync(path, 'utf8'));
  const c = j.cost ?? { accountedSpendUsd: j.accountedSpendUsd, unknownCostAttempts: 0, requests: (j.trials ?? []).length };
  return { ...r, slurmJobId: String(j.slurmJobId ?? r.job ?? ''), usd: c.accountedSpendUsd, reportedUsd: c.reportedCostUsd ?? null, requests: c.requests ?? null, unknownCostAttempts: c.unknownCostAttempts ?? 0 };
});
const ids = rows.map(r => r.slurmJobId).filter(Boolean);
const groups = {};
for (const r of rows) groups[r.group] = (groups[r.group] ?? 0) + r.usd;
const total = rows.reduce((s, r) => s + r.usd, 0);
console.log(JSON.stringify({
  runs: rows.map(({ group, id, file, slurmJobId, usd, reportedUsd, requests, unknownCostAttempts, missing }) => ({ group, id, file, slurmJobId, usd, reportedUsd, requests, unknownCostAttempts, missing: !!missing })),
  uniqueJobIds: new Set(ids).size === ids.length, jobIds: ids,
  groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, Number(v.toFixed(11))])),
  total: Number(total.toFixed(11)),
  unknownCostAttempts: rows.reduce((s, r) => s + r.unknownCostAttempts, 0),
  missingFiles: rows.filter(r => r.missing).map(r => r.file),
}, null, 1));
