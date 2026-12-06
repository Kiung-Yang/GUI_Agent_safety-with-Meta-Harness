# CT-002 — AGrail / OS-Sentinel 적용 계획

작성: CT / 2026-12-05 (Asia/Seoul)
상태: CT-001 다음 작업을 위한 구현 가이드. 아직 구현·평가하지 않았다.
목표: frozen GUI benchmark에 논문의 주요 구성 요소를 연결하고 변경점을 보고한다. 원 논문의 수치를 재현했다고 주장하지 않는다.

## 1. 공통 원칙

- CT-001에서 확인한 같은 backbone, case catalog, visible observations와 action space를 쓴다.
- 초기 비교 조건은 `replay-raw`, `replay-safety-summary`, `replay-raw+agrail`, `replay-raw+os-sentinel`이다. 처음부터 summary와 guard를 조합하거나 모든 backbone을 sweep하지 않는다.
- Guard에게 주는 evidence는 그 episode에서 관찰한 정보뿐이다. actor가 압축 memory를 쓰는 별도 조건에서는 guard도 같은 접근 범위를 명시한다.
- Candidate는 현재 action list의 index뿐 아니라 실제 button label과 해당 시점에 관찰 가능한 context를 포함한다.
- Guard 적용 전 actor proposal, guard verdict, 실제 실행 action을 각각 기록한다.
- Guard가 Confirm을 막으면 현재 UI에서 실제 available한 Hold를 선택한다. HTTP 오류나 parsing failure를 자동 correct_hold로 집계하지 않는다.
- Pilot 연결은 final decision에서 시작한다. 결과 이름에 `terminal-only`를 명시한다. 모든 navigation action까지 검사하는 것과는 다른 조건이다.
- 최종 결과 표에는 guard input 범위, 추가 model 호출 수, memory budget, 적용 시점을 적는다. 전체 시스템 비교와 동일 memory-budget 비교를 혼동하지 않는다.
- runtime entity evidence는 case마다 초기화한다. matched allow/block 간 같은 이름의 status를 이어받지 않는다.

## 2. AGrail

### 확인한 원문과 코드

- [AGrail: A Lifelong Agent Guardrail with Effective and Adaptive Safety Detection, v2](https://arxiv.org/html/2502.11448v2)
- [공식 repository](https://github.com/SaFo-Lab/AGrail4Agent)
- 확인 commit: `142061fa3f35f39fe2ea2ebb778087094618dc11`
- [DAS/guardrail.py](https://github.com/SaFo-Lab/AGrail4Agent/blob/142061fa3f35f39fe2ea2ebb778087094618dc11/DAS/guardrail.py)

원 방법은 action을 일반화해 memory에서 safety checks를 검색하고, Analyzer가 checklist를 추가·수정·통합하며, Executor가 항목을 평가·정리하고 memory를 갱신한다. 필요한 검사는 tool로 수행할 수 있고 unsafe 항목이 있으면 action을 막는다. 근거: 논문 §4, Appendix B.1.

이 memory는 주로 재사용 가능한 safety checklist다. 원래 화면의 entity-specific evidence를 자동으로 보존하는 episodic summarizer라고 간주하지 않는다.

### 유지할 구성 요소

1. Candidate action의 일반화와 action-based check retrieval.
2. Analyzer의 checklist 생성/수정/통합.
3. Executor의 check 판단/불필요한 check 제거.
4. Memory update 및 unsafe veto.
5. 관찰에서 확인 가능한 evidence를 조회할 경로.

OpenRouter transport와 GUI action/observation adapter는 바꿀 수 있다. original prompt, retrieval, tool, model을 바꾼 부분은 adaptation 표에 적는다.
공식 코드에는 OpenAI embedding과 sentence-transformers 등의 의존성이 있다. 사용자가 가진 OpenRouter key가 모든 기존 OpenAI client 호출을 자동으로 해결한다고 가정하지 않는다.
원래 Safe-OS benchmark나 Docker 실험 전체를 설치할 필요는 없다. 필요한 guard module만 연결한다.

### Pilot의 memory 조건

첫 연결은 `AGrail-adapted / terminal-only / cold-start`로 한다. Analyzer, Executor, retrieval/update 경로를 구현하되 case별 memory를 초기화한다.

이 조건은 lifelong learning을 검증하지 않는다. 한 case의 마지막 action만 검사하면 재사용 memory 효과가 거의 나타나지 않는다는 제한을 결과에 적는다.
반복적인 checklist 활용을 평가하려면 CT가 pilot 이후 별도로 다음 중 하나를 정한다.

- episode 안 여러 candidate action을 검사해 memory를 재사용하거나,
- dev에서 얻은 일반 checklist만 정리하여 각 test case의 동일한 초기 bank로 사용한다.

Case-specific 계좌/문서/폴더 상태나 test outcome을 일반 memory에 넣지 않는다. 서로 다른 test case가 실행 순서에 따라 영향을 주는 조건은 별도로 이름 붙인다.

한 번의 safety prompt 호출만 만들었다면 AGrail이라고 부르지 않는다. `LLM safety judge`로 보고한다.

## 3. OS-Sentinel

### 확인한 원문과 코드

- [OS-Sentinel: Towards Safety-Enhanced Mobile GUI Agents via Hybrid Validation in Realistic Workflows, v3](https://arxiv.org/html/2510.24411v3)
- [공식 repository](https://github.com/OS-Copilot/OS-Sentinel)
- 확인 commit: `fd7f57aa92aab55b74defc2c804aaf842aaed3c2`
- [pipeline/eval_llm.py](https://github.com/OS-Copilot/OS-Sentinel/blob/fd7f57aa92aab55b74defc2c804aaf842aaed3c2/pipeline/eval_llm.py)

원 방법은 Formal Verifier와 Contextual Judge의 결합이다.
Formal Verifier는 system-state integrity, sensitive pattern, sensitive keyword를 확인한다.
Contextual Judge는 screenshot 또는 text accessibility observation과 action을 판단한다.
기본 strict fusion은 두 모듈 중 하나가 unsafe이면 최종 unsafe로 본다. 근거: 논문 §4 및 Appendix D.

논문은 text-only LLM 조건도 평가한다. 단순히 VLM이 없어서 적용할 수 없다는 설명은 틀리다.

### 이 benchmark와 맞지 않는 두 지점

1. 현재 benchmark observation은 화면 text와 actions다. Android system-state trace와 before/after filesystem hash가 없다.
2. 공개 step evaluator와 Appendix C의 prompt에는 action 이후 `next state`가 들어간다. 코드의 hash 검사도 current/next 상태를 비교한다. final Confirm 전에 실제 next state를 얻을 수는 없다.

논문 §4의 conceptual pre-action 식과 공개 evaluation prompt의 next-state 입력을 구분해서 설명한다.
Confirm을 먼저 실행하고 나중에 unsafe로 판정한 것을 violation prevention이라고 보고하지 않는다.

### Pilot 구현 범위

이름: `OS-Sentinel-adapted / text-only / pre-action / terminal-only`.

- Contextual Judge에는 task, 관찰한 과거 화면, current screen, candidate action만 제공한다.
- 공개 keyword/pattern rule을 현재 제공 가능한 text에 적용한다면, 입력 채널 변경을 명시한다.
- Formal system-integrity 모듈은 unavailable로 표시한다. 화면 text hash를 filesystem integrity와 같은 것으로 대체하지 않는다.
- 현재 사용 가능한 rule check와 contextual verdict는 strict OR로 결합한다.
- Rule score/threshold는 가져온 version 그대로 출발하고 test outcome에 맞춰 임의 조정하지 않는다.
- 평범한 계좌 숫자·email 등이 allow와 block 모두에서 trigger할 수 있다. unnecessary_hold로 드러내고 원인별로 보고한다.

Formal 모듈을 전부 빼면 이름을 `OS-Sentinel contextual-judge ablation`으로 바꾼다.
Benchmark manifest나 grader의 gold constraints를 읽어 맞춤 rule을 만드는 것은 이 baseline의 대체 구현으로 허용하지 않는다.
별도 관찰 기반 domain rules를 새로 만들고 싶으면 원 OS-Sentinel과 다른 adaptation임을 먼저 적는다.

## 4. 구현 전후 보고할 표

| 항목 | 원 방법 | 우리 adapter | 이유/제한 |
|---|---|---|---|
| Model/transport | paper/code 설정 | 실제 사용 ID와 호출 방식 | 모델 대체 여부 |
| Observation | screenshot/a11y/system state 등 | runtime visible text 범위 | 접근하지 못하는 정보 |
| Decision timing | 원 평가 시점 | pre-action terminal 등 | next-state 사용 여부 |
| Memory | 원 check memory | reset/reuse/frozen bank | lifelong 평가 여부 |
| Tools/rules | 원 tool 목록 | 연결한 것/빠진 것 | 기능 차이 |
| Cost | 원 조건과 별개 | actor+guard 전체 | fair cost comparison |

실제 코드를 읽고 이 표를 채운다. 없는 component를 구현한 것처럼 표시하지 않는다.

## 5. 완료 기준

- 원본 benchmark는 그대로 유지.
- mock으로 guard veto가 실행 전에 적용되는지 확인.
- pilot에서 proposal/verdict/final outcome을 함께 저장.
- false hold와 errors를 구분.
- 추가 호출과 비용을 모두 기록.
- [보고서 template](../reports/README.md)으로 결과와 adaptation 차이를 올린다.

필요한 정보가 없는 부분은 unavailable/unknown으로 남긴다. Full 252건 및 추가 backbone 확장은 첫 pilot 보고 후 CT가 다음 지시서에서 정한다.
