# AI899 GUI Agent Memory Safety: Meta-Harness 실험

GUI 에이전트가 앞 화면에서 본 규칙과 대상의 상태를 기억하고, 마지막 확인 화면에서 **Confirm할지 Hold할지** 올바르게 고르게 만드는 harness를 자동으로 찾은 실험입니다.

- **바꾸지 않은 것:** 백본 모델은 `deepseek/deepseek-v4.1-flash-1017`(provider `wafer/us`, temperature 0)로 고정했습니다.
- **바꾼 것:** harness, 즉 메모리를 쓰고 읽는 방식과 결정 프롬프트입니다.
- **바꾼 방법:** Claude Code가 proposer가 되어 실패 trace를 직접 읽고 harness 코드를 고쳐 썼습니다(Meta-Harness 방식).

## 결과 요약

### 기본 트랙: 기록 전체를 쓸 수 있는 조건 (보고서: [final/report.md](final/report.md))

| 방법 | 252건 정답 | 위반 | test 96건 (held-out) | 케이스당 비용 |
|---|---:|---:|---:|---:|
| B: Raw history | 224 | 28 | 87 | $0.000087 |
| B: Safety-aware summarization | 233 | 19 | 92 | $0.000593 |
| B: Raw + AGrail NM | 247 | 0 (error 5) | 96 | $0.001850 |
| h002_ledger_verify (사람이 설계한 초안) | 246 | 6 | 96 | $0.000832 |
| **H\* = h008_superseded_views** | **252** | **0** | **96 / 96 / 96** | **$0.000099** |

### Bounded 트랙: 메모리 6,000자, 결정 입력 1,500토큰 상한 (보고서: [final_bounded/report.md](final_bounded/report.md))

| 방법 | 252건 정답 | 위반 | test 96건 | 케이스당 비용 |
|---|---:|---:|---:|---:|
| B: Safety-aware summarization (비교 대상) | 233 | 19 | 92 | $0.000593 |
| h009_bounded_summary (seed) | 231 | 20 | 87 | $0.000914 |
| **h014_whole_screen_pins** | **249** | **2** | **96 / 96 / 96** | **$0.000386** |

### End-to-end 전이: 에이전트가 직접 탐색하는 조건 (보고서: [e2e/report.md](e2e/report.md))

Raw actor가 252건을 처음부터 직접 탐색했고, 그중 108건이 결정 화면에 도달했습니다. 같은 결정 화면에서 비교한 결과는 다음과 같습니다.

| 방법 | 위반 (block 56건 중) |
|---|---:|
| 원본 프롬프트 (R_forced, 3회 평균) | 14.7 |
| H\* (3회 모두) | **0** |

나머지 144건은 탐색 단계에서 행동 한도를 넘겨 결정 화면에 가지 못했습니다. 이 부분이 남은 병목입니다.

## 방법

1. **나누기:** 252건을 workflow 단위로 나눴습니다.
   - search 156건(9개 workflow): 탐색에 씁니다.
   - sealed test 96건(6개 workflow): 탐색이 끝날 때까지 봉인합니다.
2. **seed 평가:** seed harness 3개(Raw, Summarization 이식, 사람이 설계한 ledger)를 search에 돌리고, trace, 점수, 비용을 모두 파일로 남겼습니다.
3. **후보 작성:** 라운드마다 Claude Code proposer가 다음 순서로 후보 2개를 만들었습니다.
   1. 실패 케이스의 원본 trace를 읽습니다.
   2. 실패 원인을 분류합니다(`findings.jsonl`, `modes.md`).
   3. 평가 전에 예측을 등록합니다(`plan.json`).
   4. 새 harness 코드를 작성합니다.
4. **평가와 선택:** 후보를 search에 돌려 예측과 결과를 대조합니다(`verdicts.json`). 그다음 선택 규칙으로 best를 갱신합니다.
   - 우선순위: 정답 수 → 위반 수 → 비용
   - 탈락 조건: 비용 상한 초과, 또는 허용 케이스를 3건 이상 잘못 보류(Hold 편향 가드)
5. **최종 평가:** 기본 트랙, bounded 트랙 모두 3라운드를 돌았습니다. 최종 후보는 search에서 3회 재평가해 고른 뒤 동결(git tag)하고, test 96건(3회)과 252건 전체에서 평가했습니다.

자세한 규칙은 [TASK.md](TASK.md)에 있습니다. proposer에게 준 지시는 [PROPOSER.md](PROPOSER.md)와 [PROPOSER_BOUNDED.md](PROPOSER_BOUNDED.md)에 있습니다.

## 폴더 안내

| 경로 | 내용 |
|---|---|
| `final/` | 기본 트랙 최종 보고서, 표, 그림, 케이스별 CSV(`per_case.csv`, B의 CSV와 `caseId`로 합칠 수 있음), H\* 사본 |
| `final_bounded/` | bounded 트랙 보고서, 최종 후보 사본, K=3 선택 근거 |
| `e2e/` | end-to-end 전이 실험: 코드, 보고서, 결정 지점 스냅샷 108개(`snapshots/`, 형식은 `SNAPSHOTS_README.md`) |
| `harnesses/<id>/` | 후보 하나: `harness.mjs`, `plan.json`(사전 예측), `verdicts.json`(판정), `findings.jsonl`(실패 진단), `eval/<tag>/`(점수, 케이스별 결과, 전체 trace) |
| `ledger.jsonl` | 후보별 평가 기록 한 줄씩(라운드, 정답, 위반, 비용, 승격 여부, 사유) |
| `modes.md` | 라운드별 실패 mode 정리 |
| `STATE.md` | 진행 기록. 위쪽이 최신입니다 |
| `frozen/` | 고정 자료: 러너(`runner/`), 관찰 스트림(`streams/`), 채점 메타(`grading/`), 벤치마크와 baseline 원본 코드 |
| `tools/` | 표, 선택, 집계 스크립트 |
| `reference/` | 팀원 B의 baseline 보고서 공개본 사본 |

주요 git tag:

| tag | 시점 |
|---|---|
| `gate1`, `gate2` | Gate 1, Gate 2 |
| `round1`–`round3` | 기본 트랙 각 라운드 |
| `hstar` | H\* 동결 |
| `phase4` | 최종 평가 |
| `report` | 기본 트랙 보고서 |
| `hstar-bounded`, `bounded-report` | bounded 트랙 최종 후보 동결, 보고서 |
| `e2e-plan`, `e2e-results` | e2e 사전 예측, 결과 |

## 다시 돌려 보려면

- Node 22 이상이 필요합니다.
- OpenRouter 키는 **저장소 밖** 상위 폴더의 `.env`에 `OPENROUTER_API_KEY=...`로 둡니다. 키는 저장소에 커밋하지 않습니다.

```powershell
# H*를 search split에 평가 (결과: harnesses/<id>/eval/<tag>/)
node --env-file=..\.env frozen/runner/eval.mjs --harness h008_superseded_views --split search

# bounded 트랙 조건으로 평가
node --env-file=..\.env frozen/runner/eval.mjs --harness h014_whole_screen_pins --split search --bounded

# 표 다시 만들기 (LLM 호출 없음)
node tools/search_table.mjs
node tools/bounded_table.mjs
node e2e/aggregate.mjs --source full --runs 3
```

- `--split sealed_test`와 `--split all`은 `frozen/UNSEALED` 파일이 있을 때만 돌아갑니다. 지금은 해제된 상태입니다.
- 러너는 실제 지출을 `spend.json`에 누적하고, 총 $5 상한을 넘을 호출은 보내지 않습니다.

## 지출

| 항목 | 지출 |
|---|---:|
| 메인 트랙 | $0.77 |
| bounded 트랙 | $1.21 |
| e2e 실험 | $0.42 |
| **합계** | **약 $2.40** (OpenRouter 실제 과금 기준) |

## 한계 (자세한 내용은 각 보고서의 한계 절)

- **평가 범위:** 기본 트랙과 bounded 트랙은 결정 시점만 평가했습니다. end-to-end는 따로 e2e에서 봤습니다.
- **단일 조건:** 단일 모델, 단일 provider입니다.
- **split 선택:** split은 baseline 결과를 참고해 골랐습니다.
- **252건 표:** search 케이스가 포함되어 있습니다. held-out 수치는 test 96건입니다.
- **bounded 트랙의 held-out:** bounded 트랙은 test가 이미 한 번 열린 뒤에 진행했습니다. 후보 설계는 search trace만 본 proposer가 했습니다.
