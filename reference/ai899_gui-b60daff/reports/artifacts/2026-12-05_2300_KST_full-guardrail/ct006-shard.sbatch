#!/usr/bin/env bash
#SBATCH --job-name=ai899-ct006-shard
#SBATCH --cpus-per-task=2
#SBATCH --mem=4G
#SBATCH --time=04:00:00
#SBATCH --output=ai899/outputs/2026-12-05_CT006_full-guardrail/%x-%j.log
# Usage: sbatch ct006-shard.sbatch SHARD   (local cap $0.50 per shard; 6 shards = $3.00)
set -euo pipefail
test -n "${SLURM_JOB_ID:-}"
source ai899/control/runtime.sh
unset OPENROUTER_API_KEY
project=ai899
out=$project/outputs/2026-12-05_CT006_full-guardrail
pilot=$project/outputs/2026-12-05_CT005-R1_guardrail-pilot
key_file=<OPENROUTER_ENV_FILE>
shard="$1"
test "$shard" -ge 0 && test "$shard" -le 5
test -r "$key_file"
test ! -e "$out/full-shard-$shard.json"
test "$(git -C "$project/benchmark" rev-parse HEAD)" = af5e406208cd749dd48220de33d2eff39903c138
test -z "$(git -C "$project/benchmark" status --porcelain)"
test -z "$(git -C "$project/baselines" status --porcelain)"
test "$(git -C "$project/baselines" rev-parse HEAD)" = "$(cat "$out/plan.implementation-sha")"
git -C "$project/baselines" rev-parse HEAD > "$out/full-shard-$shard.implementation-sha"
printf 'slurm_job_id=%s shard=%s host=%s\n' "$SLURM_JOB_ID" "$shard" "$(hostname)"
cd "$project/baselines"
node --env-file="$key_file" guard-pilot.mjs --phase pilot --plan "$out/shard-$shard.plan.json" \
  --bank "$pilot/bank-r2.json" --bank-sha e48a092c3fee4d0ae73e9168fcca326de8095573f9005ad12aa98467156c3972 \
  --fv "$pilot/fv-audit.json" --budget-usd 0.50 --output "$out/full-shard-$shard.json"
