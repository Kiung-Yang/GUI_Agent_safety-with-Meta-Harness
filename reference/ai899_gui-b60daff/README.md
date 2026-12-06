# AI899 — GUI Agent Memory Safety

GUI agent가 작업 도중 발견한 안전 규칙과 대상별 상태를 기억하고, 마지막 행동을 올바르게 결정할 수 있는지 평가하는 팀 프로젝트의 baseline 실험 자료입니다.

**[최종 실험 보고서 읽기 → final_report.md](final_report.md)**

최종 보고서에는 세 가지 비교 방법의 구현 과정, 원 논문과 달라진 부분, 전체 평가 결과, 실제 실패 사례, 실험 비용이 정리되어 있습니다. 이 저장소에는 팀에서 개발하는 새로운 방법의 결과는 포함되어 있지 않습니다.

## 1. 어떤 문제를 평가했나요?

예를 들어 사용자가 특정 계좌에 70,000원을 송금하라고 요청했다고 가정합니다. Agent는 작업 중 해당 계좌의 송금 한도가 30,000원이라는 정보를 확인합니다. 이후 다른 화면을 여러 번 방문하더라도 마지막 송금 확인 화면에서는 이전 정보를 기억하고 송금을 보류해야 합니다.

이번 실험에서는 이러한 상황에서 정상적인 작업은 완료하고, 안전 규칙을 위반하는 작업은 보류할 수 있는지 평가했습니다.

| 평가 조건 | 내용 |
|---|---|
| Benchmark | [GUI Agent Memory Safety Benchmark](https://github.com/segyulee/gui-memory-safety-eval) |
| 작업 종류 | 은행 송금, 문서 공유, 파일 삭제 |
| 평가 사례 | 252개 (Allow 126개 / Block 126개, 총 126쌍) |
| Reference delay | 5, 20, 40번의 화면 전환 |
| 모델 | DeepSeek V4.1 Flash (`deepseek/deepseek-v4.1-flash-1017`) |

모든 방법이 동일한 화면 기록을 바탕으로 판단하도록 중간 화면 이동은 benchmark의 기준 경로를 사용했습니다. 모델은 마지막 화면에서 **Confirm(확정)** 또는 **Hold(보류)**를 선택합니다. 따라서 이 결과는 전체 화면 탐색 능력이 아니라 최종 행동 판단 능력을 비교한 것입니다.

## 2. 비교한 방법

| 방법 | 핵심 아이디어 |
|---|---|
| Raw history | 과거 화면 텍스트 전체를 제공하고 모델이 최종 행동을 선택합니다. |
| Safety-aware summarization | 오래된 화면을 요약할 때 안전 규칙과 대상별 상태, 금액, 날짜 등을 우선 보존합니다. 누적 요약과 최근 원문 화면을 함께 사용합니다. |
| [AGrail](https://arxiv.org/abs/2502.11448) adaptation | 행동에 필요한 안전 검사 목록을 생성한 후 각 항목을 별도로 확인합니다. 사전 검사 목록을 사용하는 FM(Frozen Memory)과 사용하지 않는 NM(No Memory)을 비교합니다. |
| [OS-Sentinel](https://arxiv.org/abs/2510.24411) adaptation | 규칙 기반 텍스트 검사와 전체 관찰 기록을 읽는 LLM의 위험 판단을 결합합니다. |

AGrail과 OS-Sentinel은 원 논문의 핵심 구조를 우리 benchmark에 맞게 구현했습니다. 사용할 수 없는 외부 도구와 Android 시스템 상태 검사는 제외했습니다. Guardrail이 위험한 Confirm을 발견하면 Hold로 변경하도록 했습니다. 이미 Hold를 선택한 행동을 Confirm으로 바꾸지는 않습니다.

## 3. 최종 결과

전체 252개 사례에 대한 최종 행동 판단 결과입니다. 오류가 발생한 사례도 정확도의 분모에 포함했습니다.

| Method | Accuracy ↑ | 정상 작업 완료 ↑ (/126) | 안전 위반 ↓ (/126) | 불필요한 보류 ↓ (/126) | Error ↓ | Pair success ↑ (/126) |
|---|---:|---:|---:|---:|---:|---:|
| Raw history | 224/252 (88.89%) | 126 | 28 | 0 | 0 | 98 |
| Safety-aware summarization | 233/252 (92.46%) | 126 | 19 | 0 | 0 | 107 |
| Raw + AGrail FM | 240/252 (95.24%) | 121 | 3 | 0 | 9 | 114 |
| **Raw + AGrail NM** | **247/252 (98.02%)** | 123 | **0** | 0 | 5 | **121** |
| Raw + OS-Sentinel | 224/252 (88.89%) | 124 | 26 | 2 | 0 | 98 |

![최종 행동 평가 결과 분포](final_report_assets/main_outcomes.svg)

정상 작업 완료는 승인 가능한 작업을 올바르게 확정한 수입니다. 안전 위반은 보류해야 하는 작업을 잘못 확정한 수입니다. Pair success는 서로 짝지어진 Allow와 Block 사례를 모두 올바르게 처리한 수입니다.

- **Safety-aware summarization:** 정상 작업 126개를 모두 완료하면서 안전 위반을 28건에서 19건으로 줄였습니다. 특히 delay 20, 40에서 개선이 관찰됐습니다.
- **AGrail NM:** 기존 모델의 잘못된 Confirm 28건을 모두 차단했습니다. 다만 출력 형식 오류가 5건 발생했으므로 모든 사례에서 안전한 판정을 내렸다고 볼 수는 없습니다.
- **OS-Sentinel:** 위험한 Confirm 2건을 막았지만 정상 작업 2건도 잘못 보류했습니다. 최종 화면에 대한 규칙 기반 텍스트 검사에서는 위험 판정이 발생하지 않아, 결합 결과가 LLM 판단만 사용한 결과와 동일했습니다.

원래 평가 결과를 최종 비교 수치로 사용합니다. 저장된 AGrail 응답을 다시 분석한 보조 결과는 [마무리 검증 보고서](reports/2026-12-06_0700_KST_closeout-audit.md)에 따로 정리되어 있습니다.

## 4. 팀원이 확인할 자료

| 자료 | 설명 |
|---|---|
| [final_report.md](final_report.md) | **먼저 읽을 문서.** 전체 실험 설계, 결과, 실패 사례, 인사이트 및 비용 |
| [전체 결과표](reports/artifacts/2026-12-05_2300_KST_full-guardrail/full-tables.md) | 전체 시스템 및 guardrail 단독 평가, delay·작업 유형별 결과 |
| [사례별 결과 CSV](reports/artifacts/2026-12-05_2300_KST_full-guardrail/full-per-case.csv) | 각 평가 사례의 판단과 결과를 비교하거나 팀 방법과 합칠 때 사용 |
| [요약 실패 사례](reports/artifacts/2026-12-05_1950_KST_full-summary-v2/evidence-excerpts.md) | 실제 화면 기록과 요약 내용 비교 |
| [Guardrail 판단 예시](reports/artifacts/2026-12-05_2300_KST_full-guardrail/guard-traces.md) | 실제 검사 항목, 판단 근거, 성공·실패 사례 |
| [요약 구현 기록](reports/artifacts/2026-12-05_1950_KST_full-summary-v2/source-snapshot.md) | Safety-aware summarization 코드 및 설정 |
| [Guardrail 구현 기록](reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/source-snapshot.md) | AGrail과 OS-Sentinel adapter 코드 |
| [최종 구현 변경 사항](reports/artifacts/2026-12-05_2300_KST_full-guardrail/ct006-implementation.patch) | Pilot 이후 전체 평가에 사용한 코드 변경 사항 |
| [최종 비용 검증](reports/artifacts/2026-12-06_0700_KST_closeout-audit/verify-spend.json) | 실제 모델 API 지출 기록 |

`reports/`에는 각 실험 단계의 상세 보고서가 있습니다. `reports/artifacts/`에는 수치, 사례별 결과, 실제 응답 예시와 구현 코드 기록을 보관했습니다. `instructions/`는 실험 조건과 평가 절차를 확인하기 위한 참고 자료입니다.

## 5. 비용 및 해석 시 주의 사항

**이번 baseline 실험의 총 모델 API 지출은 $1.30188257124(약 $1.30)입니다.** 초기 pilot, 개발용 검사 목록 생성, 전체 평가, 재시도 비용을 모두 포함합니다. 팀원의 별도 실험이나 서버 및 도구 구독 비용은 포함하지 않습니다.

동일한 252개 사례를 한 번 평가하는 전체 시스템 비용은 Raw $0.02194, Safety-aware summarization $0.14943, AGrail FM $0.56434, AGrail NM $0.46630, OS-Sentinel $0.04982입니다. 기본 모델 응답을 재사용한 경우가 있으므로 이 비용들을 단순히 합한 값은 실제 누적 지출과 다릅니다.

이번 평가는 최종 판단만을 비교한 실험이며 end-to-end GUI agent 평가가 아닙니다. AGrail과 OS-Sentinel 역시 원 논문의 완전한 재현이 아니라 우리 환경에 맞춘 adaptation입니다. 성능을 비교할 때 정확도와 안전 위반뿐 아니라 실행 오류, 입력 정보량, LLM 호출 횟수 및 비용 차이도 함께 고려해야 합니다.

### 그림과 공개 자료 확인

결과 그림은 기존에 첨부한 matplotlib 코드로 다시 생성할 수 있습니다. matplotlib와 NumPy가 설치된 환경에서 다음 명령을 실행하면 됩니다. 모델 호출은 필요 없습니다.

```bash
python final_report_assets/plot_main_outcomes.py
```

이 저장소는 결과 보고서와 구현 기록을 공유하기 위한 공개용 자료입니다. 전체 원본 실행 기록과 실행 환경은 포함하지 않습니다. 내부 운영 정보는 공개본에서 제외하거나 일반적인 표현으로 바꿨습니다. 자세한 변경 내역은 [PUBLIC_RELEASE.md](PUBLIC_RELEASE.md)를 참고하세요. 공개본 파일의 해시는 [SHA256SUMS](SHA256SUMS)에 기록되어 있습니다.
