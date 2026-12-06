#!/usr/bin/env bash
#SBATCH --job-name=ai899-ct007-diag
#SBATCH --cpus-per-task=1
#SBATCH --mem=4G
#SBATCH --time=00:20:00
#SBATCH --output=ai899/outputs/2026-12-06_CT007_closeout-audit/%x-%j.log
# CT-007 offline diagnostic: no network/model calls (OpenRouter key file is not loaded).
set -euo pipefail
cd ai899
source control/runtime.sh
unset OPENROUTER_API_KEY || true
node --version
node control/ct007/verify-spend.mjs > outputs/2026-12-06_CT007_closeout-audit/verify-spend.json
node control/spend-ledger.mjs > outputs/2026-12-06_CT007_closeout-audit/spend-ledger.out
node control/ct007/agrail-step1-diagnostic.mjs outputs/2026-12-06_CT007_closeout-audit
