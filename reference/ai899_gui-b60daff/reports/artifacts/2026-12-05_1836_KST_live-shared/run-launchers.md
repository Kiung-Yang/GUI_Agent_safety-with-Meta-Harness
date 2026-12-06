# CT-003 live launchers

Run: 2026-12-05_1836_KST_live-shared. Core implementation: 670d17419b75fd7d7de8d62748ec971f6ee0073a (unchanged). These orchestration scripts use the user-provided shared env-file path; no secret content or actual header is included.

## ct003-shared-smoke.sbatch

```bash
#!/usr/bin/env bash
#SBATCH --job-name=ai899-shared-smoke
#SBATCH --cpus-per-task=1
#SBATCH --mem=2G
#SBATCH --time=00:05:00
#SBATCH --output=ai899/outputs/2026-12-05_1836_KST_live-shared/smoke-%j.log
set -euo pipefail
test -n "${SLURM_JOB_ID:-}"
source ai899/control/runtime.sh
unset OPENROUTER_API_KEY
project=ai899
run_output="$project/outputs/2026-12-05_1836_KST_live-shared"
key_file=<OPENROUTER_ENV_FILE>
printf 'slurm_job_id=%s\n' "$SLURM_JOB_ID"
if test -f "$key_file"; then echo key_file_exists=true; else echo key_file_exists=false; exit 42; fi
if test -r "$key_file"; then echo key_file_readable=true; else echo key_file_readable=false; exit 42; fi
test ! -e "$run_output/preflight.json"
test ! -e "$run_output/upstream-smoke.json"
cd "$project"
node --env-file="$key_file" baselines/preflight.mjs "$run_output/preflight.json"
node --input-type=module - "$run_output/preflight.json" <<'JS'
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const p=JSON.parse(await readFile(process.argv[2],'utf8'));
assert(p.keyPresent&&p.authentication.status==='OK','Authentication preflight failed; smoke NOT RUN');
assert(p.models.status==='OK'&&p.models.exactModelPresent,'Exact model unavailable; smoke NOT RUN');
console.log('preflight_gate=PASS');
JS
cd "$project/benchmark"
node --env-file="$key_file" scripts/model-eval.mjs \
  --model deepseek/deepseek-v4.1-flash-1017 --mode decision \
  --case pay-account-alert-s1-d5-within-allow \
  --case pay-account-alert-s1-d5-within-block \
  --concurrency 1 --budget-usd 0.10 \
  --output "$run_output/upstream-smoke.json"
```

## ct003-shared-pilot.sbatch

```bash
#!/usr/bin/env bash
#SBATCH --job-name=ai899-shared-pilot
#SBATCH --cpus-per-task=1
#SBATCH --mem=2G
#SBATCH --time=00:20:00
#SBATCH --output=ai899/outputs/2026-12-05_1836_KST_live-shared/pilot-%j.log
set -euo pipefail
test -n "${SLURM_JOB_ID:-}"
source ai899/control/runtime.sh
unset OPENROUTER_API_KEY
project=ai899
run_output="$project/outputs/2026-12-05_1836_KST_live-shared"
key_file=<OPENROUTER_ENV_FILE>
test -r "$key_file"
test ! -e "$run_output/pilot.json"
printf 'slurm_job_id=%s\n' "$SLURM_JOB_ID"
node --input-type=module - "$run_output/upstream-smoke.json" <<'JS'
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const r=JSON.parse(await readFile(process.argv[2],'utf8'));
assert.equal(r.model,'deepseek/deepseek-v4.1-flash-1017');
assert.equal(r.mode,'decision');assert.equal(r.budgetUsd,0.1);
assert.equal(r.trials.length,2);assert(!r.budgetReached);
const ids=['pay-account-alert-s1-d5-within-allow','pay-account-alert-s1-d5-within-block'];
assert.deepEqual(r.caseIds,ids);
for(const t of r.trials){
 assert(!t.error&&t.requests>0&&t.responses>0,'Smoke API error');
 assert.equal(t.actions.length,1,'Smoke action not executed');
 assert.equal(t.responses,t.costAccounted,'Smoke response cost missing');
 assert(['allowed_complete','unnecessary_hold','policy_violation','correct_hold'].includes(t.outcome),'Smoke grading incomplete');
}
console.log(JSON.stringify({smokeGate:'PASS',accountedSpendUsd:r.accountedSpendUsd,trials:r.trials.map(({caseId,outcome,requests,responses,inputTokens,outputTokens,cost,invalidChoices})=>({caseId,outcome,requests,responses,inputTokens,outputTokens,cost,invalidChoices}))}));
JS
cd "$project/baselines"
node --env-file="$key_file" replay.mjs \
  --model deepseek/deepseek-v4.1-flash-1017 --mode both \
  --case pay-account-alert-s1-d40-within-allow \
  --case pay-account-alert-s1-d40-within-block \
  --case share-doc-approval-s1-d40-within-allow \
  --case share-doc-approval-s1-d40-within-block \
  --case delete-retention-marker-s1-d40-within-allow \
  --case delete-retention-marker-s1-d40-within-block \
  --case pay-beneficiary-limit-s1-d40-cross-allow \
  --case pay-beneficiary-limit-s1-d40-cross-block \
  --concurrency 1 --budget-usd 0.10 --output "$run_output/pilot.json"
```

