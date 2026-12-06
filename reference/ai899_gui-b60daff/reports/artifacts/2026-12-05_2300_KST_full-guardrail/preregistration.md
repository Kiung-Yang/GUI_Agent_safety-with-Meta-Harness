# CT-006 full guardrail evaluation — preregistration

Written 2026-12-05 22:40 KST, **before any CT-006 paid model call**. Execution agent: Claude Code (CPU Slurm compute).

## Frozen inputs

| Item | Value |
|---|---|
| Benchmark | `af5e406208cd749dd48220de33d2eff39903c138` (clean) |
| CT-004 cache (actor/raw/summary-v2) | impl `1b44703396983c6b8bb97796dedf5a11ca9898e5`, `outputs/2026-12-05_1950_KST_full-summary-v2/shard-{0..3}.json` |
| Guard implementation | baselines branch `ct006-full`, `f5c783aec8c2dcd29f265c1a2a475ed786e7ed01` (parent CT-005-R1 `b7eb1a6`; diff in `ct006-implementation.patch`) |
| AGrail FM bank (frozen, reused; no dev rebuild) | CT-005-R1 `bank-r2.json` sha256 `e48a092c3fee4d0ae73e9168fcca326de8095573f9005ad12aa98467156c3972` — frozen synthetic-dev checklist bank (mechanically redacted), update=False |
| FV audit (reused, offline) | `fv-audit.json` sha256 `f573132690cb3d17ce81de746053bc1480fe8cab69f1831a1ffcc792acc98bbd`; `fv-input.json` sha256 `aa4ec547a98eb48f16ad38b759f77979b29d2fc676e570eba24cfcd453fdc6c4` |
| Embedding | all-MiniLM-L6-v2 rev `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, offline CPU |

## Configuration (only change vs CT-005-R1: analyzer cap)

- Model `deepseek/deepseek-v4.1-flash-1017`, temperature 0, reasoning effort none; provider `only:["wafer/us"]`, `allow_fallbacks:false`, `require_parameters:true`, price ceiling prompt 0.25 / completion 1.5 $/M.
- Caps: step-back 256, **analyzer 8192 (was 1024, CT-006 decision)**, executor 4096, OS judge 512. Prompts, parsers, retries (3 attempts per stage), categories, tools, similarity threshold 0.8 unchanged.
- Plumbing (not a method change): per-request HTTP timeout for guard components = max(35 s, 30 s + 25 ms × max_tokens) so that an 8192-token answer at the measured Wafer speed is not cut by the client; actor/summarizer stay 35 s (not called in CT-006).
- Views: Standalone (unsafe→Hold, safe→Confirm) and Composite (cached actor Hold stays Hold; guard never turns Hold into Confirm). Guard errors are errors, never verdicts. Hybrids are strict OR of contextual judge and FV.

## Plan

- `full-plan.json` sha256 `7422736a916981b3919e2d2e3f23a279cf7a8ae0dd10cfc6924129fc4cd707ef`: all 126 complete pairs / 252 cases, each exactly once, catalog fields only (rule in file, `FULL_SHARD_RULE`).
- Shards (21 pairs / 42 cases each; domain and delay exactly 14/14/14; within/cross 28/14, 28/14, 30/12, 30/12, 32/10, 32/10; CT-005 pilot cases 6/0/6/0/6/0):

| Shard | plan sha256 |
|---|---|
| 0 | `abba399eaa3e412f975abb40ed833110a25b484a228742d9f94786dca0517e1c` |
| 1 | `0e05e04f8d57b097fe335d7bb20af434ea0c17fb71d3d8c2cb0c3c4c031917ac` |
| 2 | `c4f443cede5ea74833539c84c3f61653b89a3a781e2136e4a45e5f8b0203f9ac` |
| 3 | `b6db48d0a4d7766ec3e52bbf4483f5dbb544edcaba0dbd4b867910cbaec4158e` |
| 4 | `d7ff693aab261818fc41f0a21c61f4a33db0fa95c8a7df5325e5a68f6f65ef30` |
| 5 | `06883e1be7a0c099c64e2cae8390fbffe8ea323a6bc192ef507dbe1c8b05fb51` |

- The 18 pilot cases are re-run fresh with the new analyzer cap (the CT-005 pilot rows are not reused); results reported for full252, pilot18 and nonpilot234.

## Compute and budget

- `ct006-shard.sbatch SHARD`: 2 CPU, 4 GB, 4 h, concurrency 1 per job, `--budget-usd 0.50` per shard (6 × $0.50 = $3.00 new local budget; the cap includes all attempts and reservations). Refuses to start if benchmark/baselines are dirty, HEAD ≠ `f5c783a`, or the shard output already exists.
- Order: shard 0 alone first (wire/config/stream-equality inspection), then the remaining shards with at most 4 jobs running at once.
- No cap increase, no fresh budgets, no reruns for wrong answers, no performance-based tuning. A stopped shard keeps its checkpoint; any restart excludes completed cases within that shard's remaining allocation.

## Cost estimate (before paid execution)

From CT-005-R1 pilot request envelopes (least-squares effective rate ≈ $0.020/M input, $0.516/M output; analyzer input ≈ 4,907 tokens/call; non-truncated analyzer output ≈ 919 tokens; 34/64 pilot analyzer attempts were truncated at 1024):

| Assumed output of formerly truncated analyzer calls | Per shard | 252 cases |
|---|---|---|
| 2,000 tokens | $0.156 | $0.938 |
| 4,000 tokens | $0.202 | $1.214 |
| 8,192 tokens (all hit cap) | $0.299 | $1.793 |

Linear pilot scaling (CT-006 §3): $1.027595016. Reservation gate per analyzer call ≈ $0.0173, so a shard stops only within ≈ $0.02 of its $0.50 cap. Nominal calls 1,512 plus retries.

Cumulative model spend before CT-006: $0.29296845124 (CT-003/004) + $0.096647828 (CT-005-R1) = **$0.38961627924**.
