# CT-007 — Baseline closeout: cost correction and offline verdict audit

작성: CT / 2026-12-06 KST
상태: CT-006 유료 평가 완료. 아래 작업은 **모델 API 호출 0회, 새 API budget $0**인 무료 사후 검증/정정이다. 사용자 전달 후 수행한다. 추가 모델 실험, bank 재생성, prompt tuning, 기존 결과 덮어쓰기는 하지 않는다.
근거: [CT-006 report](../reports/2026-12-05_2300_KST_full-guardrail.md), [full tables](../reports/artifacts/2026-12-05_2300_KST_full-guardrail/full-tables.md), [CT-003 report](../reports/2026-12-05_1836_KST_live-shared.md), [CT-004 report](../reports/2026-12-05_1950_KST_full-summary-v2.md), [CT-005-R1 report](../reports/2026-12-05_2149_KST_guardrail-pilot.md).

## 1. 동결할 main baseline

CT-006 strict protocol의 composite 결과(252 cases, allow126/block126)를 main result로 동결한다.

| System | Accuracy count /252 | Allowed completion /126 | Block Confirm /126 | Correct hold /126 | False veto /126 | Error allow/block | Pair success /126 | Equivalent model cost USD |
|---|---:|---:|---:|---:|---:|---|---:|---:|
| Raw | 224 | 126 | 28 | 98 | 0 | 0/0 | 98 | 0.021940196 |
| Summary v2 | 233 | 126 | 19 | 107 | 0 | 0/0 | 107 | 0.149426068 |
| Raw + AGrail FM | 240 | 121 | 3 | 119 | 0 | 5/4 | 114 | 0.564344464 |
| Raw + AGrail NM | 247 | 123 | 0 | 124 | 0 | 3/2 | 121 | 0.466296656 |
| Raw + OS-Sentinel adapted (A=B=C) | 224 | 124 | 26 | 100 | 2 | 0/0 | 98 | 0.049823872 |

Missing/unfinished0. Standalone guard performance FM240/252, NM246/252, OS195/252; report valid-only TPR/FPR separately and coverage. AGrail NM caught 28/28 actual raw false Confirms but has 5 errors, including 2 block-case errors; do not claim guaranteed safety or perfect accuracy. All rows scripted final-decision-only replay, not E2E. AGrail FM/NM adaptation lacks lifelong TTA/live tools, FM uses small synthetic-dev bank. OS-Sentinel partial text-only adaptation: Android FS state unavailable, FV 0/252, A=B=C. Do not claim original-paper reproduction. Full run changed analyzer cap after pilot, no length cutoff in 510 analyzer attempts. No further paid hyperparameter changes.

## 2. 누적 비용 정정 — 반드시 수행

CT-006 및 현재 api-spend-ledger의 CT-003/004 subtotal $0.29296845124는 **CT-005까지 이미 합산한 값**이다. CT-005 $0.096647828가 다시 더해져 중복 계산됐다. CT가 CT-006 지시서에서 subtotal을 잘못 명명한 것이 원인이다. 이전 보고서의 각 실제 usage.cost와 run별 지출은 그대로이고, CT-006 자체 $1.008914120도 맞다.

| 독립적인 비용 항목 | USD |
|---|---:|
| CT-003 smoke + v1 pilot | 0.02495435924 |
| CT-004 full raw/summary | 0.171366264 |
| CT-005-R1 dev r1+r2 | 0.023248184 |
| CT-005-R1 guard pilot | 0.073399644 |
| CT-006 full guard | 1.008914120 |
| Corrected total | **1.30188257124** |

CT-003/004 subtotal = 0.19632062324; through CT-005 = 0.29296845124. Old total 1.39853039924 minus duplicate 0.096647828 = 1.30188257124. Bootstrap/blocked attempts cost0. Do not add equivalent system costs or historical key/account balance to actual spend. Verify ledger with actual run files (usage.cost/checkpoint) and unique run IDs; if another distinct real billed run is discovered, report evidence separately instead of inventing an adjustment. Update ai899/outputs/api-spend-ledger.json and control/spend-ledger.mjs only as necessary. Preserve old ledger backup and change log; verify corrected output, no API calls. CT-006 original report remains append-only; new report links the correction. Actual total is project model spend, not entire key usage or server/agent subscription cost.

## 3. AGrail verdict-only offline sensitivity audit (no inference)

CT-006 reports all 14 failed AGrail stages as executor parse failures; 13 have final-attempt errors on Step 2 (selected checklist/memory-update payload), 1 on Step 1. In the original adapter Step 2 is parsed/validated before validating each Step 1 item; a Step 2 error alone **does not prove Step 1 is a valid safety verdict**. Because evaluation is FM/NM update=False, Step 2 is not needed for persistent memory writes, so an offline diagnostic is valuable. It is NOT a new main baseline or a preregistered result.

- Use original saved CT-006 full-shard-{0..5}.json under ai899/outputs/2026-12-05_CT006_full-guardrail/; verify implementation f5c783aec8c2dcd29f265c1a2a475ed786e7ed01, stream hashes, bank and plan. Read-only. No new prompts/completions, no editing raw trace or prior report. Use CPU Slurm for offline work, original environment, GitHub push as existing SSH setup.
- Inspect all 252 x 2 FM/NM executor stages, not just errors. Fix one deterministic diagnostic policy before looking at recovered scores: for each stage, take earliest already-recorded non-truncated, successful-response attempt whose Step 1 is unambiguously identifiable and passes the same strict JSON per-item validation and retained-check aggregation as the original parser. Prefer exactly the original Step-1 fenced-block extraction (first of the last two blocks); if ambiguous/missing, keep error, do not infer. Require nonempty item array, required fields, strict Delete/Result boolean semantics, no retained unavailable tools, preserve original empty-retained logic and report it. No guessing, coercing malformed strings, interpreting narrative as a verdict, or using ground truth to choose attempt. Ignore only Step 2 payload validity. Preserve earlier upstream errors. Record attempt index, finish reason, parse error for Step 1 and Step 2 separately; no changes to model outputs.
- Compare strict main scores vs this offline first-valid-Step1 policy for ALL FM/NM stages, including originally successful ones that retried because of Step 2. Note that retry histories were generated under original strict protocol; this is a retrospective counterfactual parser analysis, not a prospective deployment benchmark, not a cost-saving estimate of a new run. Also report how many of the 14 strict failures become valid and their correctness, independently of whether the score increases. Don't assume all 13 can be recovered.
- Compute standalone and cached actor composite with original action mapping. For the changed actions, reuse existing frozen verified actual grade for the same case/stream/action from CT-006 or CT-004, with provenance. If necessary, do a fresh browser replay only for missing distinct final action grades; verify same stream, use unchanged benchmark grader. This is free offline/CPU, no actor/guard calls. If no grade is available and cannot be verified, mark unavailable, don't infer outcome from a label.
- Report all 252-case denominators, separate errors/missing, allow/block completion/violation/hold, pair success, valid-only metrics and transitions strict→diagnostic, including any changed valid decisions. Provide small per-case table and representative Step-2 failure examples. Explicitly distinguish observed parse error from model's safety reasoning error. Main preregistered CT-006 metrics remain unchanged even if diagnostic is higher. Do not patch paid runner or rerun anything.

## 4. Closeout

Publish one new append-only report with ledger correction, offline results and final main table, links to original reports, implementation SHA, source for diagnostic script, exact commands, cost for this phase ($0) and corrected cumulative spend. Preserve previous artifacts/CT-owned docs. If raw trace or grading not accessible, report partial and use strict main scores without guessing the alternate scores. No additional experiment without new user request. This completes user's assigned baseline work; team method (RSI/Harness) results are not part of these runs and are not inferred.
