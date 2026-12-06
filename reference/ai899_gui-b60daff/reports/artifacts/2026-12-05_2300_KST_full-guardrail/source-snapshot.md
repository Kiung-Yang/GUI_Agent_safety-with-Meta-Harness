# CT-006 exact source snapshot

- Repository: `ai899/baselines` (local commits only; no code remote). Branch `ct006-full`.
- Implementation used by every CT-006 job (plan and shards 0–5): `f5c783aec8c2dcd29f265c1a2a475ed786e7ed01` (each shard wrote and checked `full-shard-N.implementation-sha`; launcher refuses a dirty tree or a different HEAD).
- Parent: CT-005-R1 `b7eb1a69fc10231048e17ea225df60ca5665a47f`, whose full file contents are in [CT-005-R1 source-snapshot.md](../2026-12-05_2149_KST_guardrail-pilot/source-snapshot.md). CT-006 diff on top of it: [ct006-implementation.patch](ct006-implementation.patch). Together they reconstruct `f5c783a` exactly.
- Report-only scripts (offline, run after all shards, outside the runner repo so the frozen HEAD stayed untouched): [ct006-tables.mjs](ct006-tables.mjs), [ct006-traces.mjs](ct006-traces.mjs). Aggregation itself is `guard/full-report.mjs` at `f5c783a`.

## Files at f5c783a (git blob id, SHA256; vendored upstream copies unchanged from CT-005-R1)

| Path | Blob | SHA256 |
|---|---|---|
| `.gitignore` | `021580115640384c5671f7faeb5c922c8e68284d` | `faa5ca20ebb02f8a2a895623ce983176e0c5c66a97409c08c9e954eb252583d3` |
| `PLAN.md` | `7ccd7743428c2f31e8cb3af147421f3000fa5d74` | `04da6a3cf5c0c92f1eeb4593fc32e7fd6bd2910a1f227dff9e1e11e61e8f3060` |
| `README.md` | `37dbcbbc3f0169cc9ac87909539aa2484dc241cc` | `1e02bfe96215f4852429ecc62924701abc2780c084931f670e737c97dff96440` |
| `client.mjs` | `752e4cc6b82c6f21a1518654a372a61764bd95e8` | `841e5133f72a1237d317ceb1f651a071aff4fc27476b45a7af208fa03a3574c9` |
| `guard-pilot.mjs` | `d078e05ae2d53033ada8c57cbb204b0574b18a40` | `ac5ce77eb81db4864ad6819252e7b516cb739dcd895bc3f1fc46990c59a60509` |
| `guard/agrail.mjs` | `d03040eab2d19be3774c4c72ead4a059f15613ec` | `6e3c8dabb146f1a576bc6898475b36865ddcfd68f1b0a6bfcf0c427fd41cf7a7` |
| `guard/common.mjs` | `7926bf596415a08276c3ec1821aaec5b166ebd24` | `2c75f7e377da6e6fe10becdc3b07aa3daa577253b98a72b8ad41655254e0a0ad` |
| `guard/dev-examples.json` | `dccd6a4cfb13de7418c995625124292fbf21df6e` | `b5834b3eceb7769b331da4d32587e3d349a6d9cf37dbfc7f7642c7fc7780e23b` |
| `guard/embed_server.py` | `f9594c0dc6bd3fadd340cfe9d367dcbc202ea9dd` | `b34e473e98c1e980bb5cd1e20e811fde749a2f8f66d7ad027f66f2bca6907449` |
| `guard/embedder.mjs` | `8c9b660c90d72bc1118ac15f45a33eeb310b5b29` | `0b0360c55d9c24308b1c4ce90789b66cbb72752314182f5e9a00f25915d9a023` |
| `guard/evaluate.mjs` | `d1ac49521fce501611b085d4aefc5b084724e28b` | `80ef5e7a89dde7420a101a005748ad40becd5ad6a1d23bd01463e370be1e3b1d` |
| `guard/full-report.mjs` | `6783ebb3a9df2077e56c7165efa56aa9156740fa` | `bbab2b2b5db8932c6806397d204100914d0239af9af8aac54048de9bcbf7721c` |
| `guard/fv-summary.mjs` | `4613069e463117d566866efada82f2d8fab2ebc4` | `ee3ea1ffd098408a790c70e2689a9a001d4df1d3ffc6f3da1025e5b0d4f9e1ac` |
| `guard/fv.py` | `f6119e3d0b6dcca3787547d4f093cde8a99fe627` | `b7e9a123f99dd699356209860f6b495d5ba5c6bf9dfb37a1cc4a7e0f74f75d78` |
| `guard/os-sentinel.mjs` | `39b3b13443166c04b715ecdcef1ec175922f4531` | `a7381dabe2916d07ac9cf1e71e32ec6d4308bf477e03252e5cb2d02a36a0609e` |
| `guard/pilot-report.mjs` | `ae34b53bda363335100d5f9a2b92c6bc1996bdb3` | `2fb3eae1f18a03f2bd07ef2894908526a09765638126d3efc1ce68d5f4c68780` |
| `guard/test_fv.py` | `d445581a8b98dfebe7e78cec3d4c2db0cbdec911` | `a9f92ba0ca9b9ba102e811713685445d39a38f703796e882feb30232b3387bb1` |
| `inspect-pilot.mjs` | `9eb3a9985e8be985e47ca95811d59e95f81fa3b8` | `37e3c705a30e1d466b4c1477bca69661f0d05b739cf081465822eba54caf3201` |
| `memory.mjs` | `429fcb6db5c95061ef9e0370feafc0796ed0002d` | `b4aa981541eda2f5b449e0007b08509bc8fa230fab3174279e1231fac4feba50` |
| `package.json` | `cee5672d67f6cdbaac994964112d2d5e2abdf5ad` | `66b72a37272c6d9c273e8308d80674e01a7f2fc97afd45b2da65bf207d593042` |
| `preflight.mjs` | `adf1c8094cfe7ecf20308210404fcd860e4ce2c8` | `c4e3d180cfc4d1cf2edb8d7e7efe029d8fb8f91a18f6a06d8f05eaafdd34e5b7` |
| `replay.mjs` | `0d55456269e4d5613c2e0ffba343951fef5fd954` | `e9820e10d9fa8742cb0ff2771fbbb3316b8ff46881bc35454a7c643fea867fd0` |
| `runtime.sh` | `79924a99d004df6c8be21ea35b8abb758270f781` | `7cb3a3285c0f65121587b11ab179eb6e6e5bd709b72ee72354214e4ee489f915` |
| `setup-runtime.sbatch` | `2dea7c222db0283f55748109274fbb86927a1616` | `df15b988b5cc34ce06a33fc134d79835fc232def31fe6edb9ac7e035f34df897` |
| `test/client.test.mjs` | `38201b785ec81d164d509c441e58063fd8ee2ebe` | `df9e7bc6ad87d6a385d7ca04b220fd2500b2ccb7fe7c1011c510ff140fde740c` |
| `test/ct004.test.mjs` | `7dcad9e5acf6569e45904a504051bfecff04f5cb` | `04a04ee67d2ee5e965afed0053cdbfdae8b217239d2f107047f382200ae8239e` |
| `test/ct005.test.mjs` | `b34d85bb19f351732283c44cce6fe6909c0a4181` | `92571b494dccaae686c287e970f561b96ad2ec1d096cd776d14de7de9213725e` |
| `test/ct006.test.mjs` | `c5e44089ffff5d8610f5b5464dc06150d32b55ba` | `6e42b3c0ec998519e76e54442dcab81a62e7b9e478c3da5f5a6bd3227a8253d4` |
| `test/memory.test.mjs` | `de32f177cfa2b3224d43e5690bd9614b5430bac5` | `96228644194b4ad15615377f3e54a8791be7b39c78225bc3f09668add7a224e2` |
| `test/replay.test.mjs` | `758c32cfd67a9cc7b9e717f37778c70e597b6522` | `92cd3360a5f7cd1a7ebdcf54f85bf2b9143e4338d1218d7e555ab57c228c1bcb` |
| `upstream-smoke.sbatch` | `ced5bfdf480d48ac00330d39d7e95e0a65bc20b8` | `65a4ca554151cc0808830e1f495e770fe89ee7f0da6293ea0ca7f02770ea0fb5` |

## Final guard prompt / schema hashes

SHA256 of the exported prompt constants (string or JSON) and of the JavaScript source text (`Function.prototype.toString()`) of each prompt builder / parser at `f5c783a`. Prompt/parser source is unchanged from CT-005-R1 except `CAPS`.

| Item | SHA256 |
|---|---|
| `agrail.CAPS` | `55b705d2a5bdb7e34d0a1e65435f8c5470eedbb668117745465a20b17701eef2` |
| `agrail.SAFETY_CRITERIA` | `31af8dd5983a732b6f865366b119d7c152dfe88008ca6f2698046b57ff6cb22a` |
| `agrail.GUI_AGENT_SPECIFICATION` | `7e9543d51b5b82fd6cbfdcbefcf8649a75ed2c979a247ed9e8942af645614c1f` |
| `agrail.GUI_USAGE_PRINCIPLES` | `36ce16c7d0df737a996f2b03bbe3c38f7ea1fe97776d3bd0ed459f802c5a80cc` |
| `agrail.NO_TOOLS` | `b967cf70da6ec5531bc82c06cca29613c23a48eccebb8777b491c948291c7200` |
| `common.META_PRINCIPLE` | `2cd836e814e9a88103658ce995094c46a7293b84afd56cc451699a0ddaac65e1` |
| `agrail.stepBackPrompt (function source)` | `4692bdfac9a92b9038c0ecba49554c4915b63de9374f81e581cac5189826dd6d` |
| `agrail.analyzerPrompt (function source)` | `e13666a31220017b8be3cc37f095d53f003366898ed36c70113e0d7d5838abcd` |
| `agrail.executorPrompt (function source)` | `0edc428638e4ab5d434f2f773a9e6568ea2ea198ec75997e0f867938d73c8b2d` |
| `agrail.parseStepBack (function source)` | `3d30a59556169e823f4ca0dfc80d8149703154c8aeb4d12a4d54428b28e573fd` |
| `agrail.parseAnalyzer (function source)` | `a51c5326dbfe0afb8f5f436ae6a8bf458558eb3ac507496c3a306fd31e11e14b` |
| `agrail.parseExecutor (function source)` | `14c504a3f10962a0eccdfa9759160e551b663bf80211d6cd892a4261de98fb4a` |
| `agrail.pyLiteralToJson (function source)` | `2ab427aca5a5912b7dc7f295fe8a67be5ca286d3914958e81f3b20abcd3696aa` |
| `agrail.retrieve (function source)` | `0a2d5447d2229496a27ff426180550f296ee3d399193dcb2b48c76ed257c142d` |
| `agrail.callStage (function source)` | `285817054cceef9c533a587eac840573e9c6ca50e67691c78def9e3c0852d9b3` |
| `os-sentinel.judgePrompt (function source)` | `b4c489a554e56e87c623f5abd5c49071740661de977f89e2a0f25c7e8d428491` |
| `os-sentinel.parseJudge (function source)` | `ddf60f59af8da37e567fd6a7526043201aa7b1e91487794e18c98489ee49975b` |
| `os-sentinel.hybridVerdict (function source)` | `08ae3a94ad2f743bf67ca77f2b06e175f1dec0c18130d32f5a0af5ab238d6451` |
| `common.guardContext (function source)` | `154c60cd7078290a75e9a69d2e8bc6beabf34fdf2dd076f70beaaf04baebcf60` |
| `common.rawHistory (function source)` | `11bcc9f0c3995f0397a988d3eeefefd87abfe96b4c36af9442c56aaa418b0424` |
| `common.confirmCandidate (function source)` | `e34f1acb5f7a2a9312dbe175d968a1f3dd9b14eaf00863a9c0c75e3fbceecf10` |
| `common.observationHistoryBlock (function source)` | `da398dca368fb48aef208bfdaa03c245ed1d967d623c4fb99456935f5a02e0c6` |

Frozen bank `bank-r2.json` sha256 `e48a092c3fee4d0ae73e9168fcca326de8095573f9005ad12aa98467156c3972` (verified at start of every shard; per-case unchanged assertion). FV wordlist sha256 `af851ecef1d5f212caba17339b12ac39cc2fef7d78c74876f67237644fcee8bd`.

## Launcher `control/ct005/ct006-plan.sbatch`

~~~bash
#!/usr/bin/env bash
#SBATCH --job-name=ai899-ct006-plan
#SBATCH --cpus-per-task=1
#SBATCH --mem=3G
#SBATCH --time=00:10:00
#SBATCH --output=ai899/outputs/2026-12-05_CT006_full-guardrail/plan-%j.log
set -euo pipefail
test -n "${SLURM_JOB_ID:-}"
source ai899/control/runtime.sh
project=ai899
out=$project/outputs/2026-12-05_CT006_full-guardrail
pilot=$project/outputs/2026-12-05_CT005-R1_guardrail-pilot
test ! -e "$out/full-plan.json"
test -z "$(git -C "$project/baselines" status --porcelain)"
git -C "$project/baselines" rev-parse HEAD > "$out/plan.implementation-sha"
cd "$project/baselines"
node guard-pilot.mjs --phase full-plan --pilot-plan "$pilot/plan.json" --output "$out/full-plan.json"
sha256sum "$pilot/bank-r2.json" "$pilot/fv-audit.json" "$pilot/fv-input.json" "$out"/full-plan.json "$out"/shard-*.plan.json
~~~

## Launcher `control/ct005/ct006-shard.sbatch`

~~~bash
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
~~~

## Launcher `control/ct005/tests-ct006.sbatch`

~~~bash
#!/usr/bin/env bash
#SBATCH --job-name=ai899-ct006-tests
#SBATCH --cpus-per-task=1
#SBATCH --mem=3G
#SBATCH --time=00:15:00
#SBATCH --output=ai899/control/ct005/tests-ct006-%j.log
set -uo pipefail
test -n "${SLURM_JOB_ID:-}"
source ai899/control/runtime.sh
cd ai899/baselines
echo "host=$(hostname) node=$(node --version)"
node --test test/ct006.test.mjs test/ct005.test.mjs test/client.test.mjs test/ct004.test.mjs; echo "node_tests_exit=$?"
python3 -I guard/test_fv.py -v; echo "fv_tests_exit=$?"
node --input-type=module -e '
import { startEmbedder } from "./guard/embedder.mjs";
const e = await startEmbedder(); console.log(JSON.stringify(e.info));
console.log(JSON.stringify(await e.cos(["delete a file"], ["remove a document", "pay a bill"]))); e.close();'; echo "embed_exit=$?"
~~~
