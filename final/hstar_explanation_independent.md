<!-- 빈 컨텍스트의 Claude Code subagent가 코드와 trace만 읽고 쓴 독립 설명 (2026-12-06).
     final/report.md, final/tables.md, final/report_data.json, STATE.md, modes.md는 읽지 않도록 지시했다.
     orchestrator는 내용을 고치지 않았다. -->

# h000 / h002 / H*(h008) 비교: 코드와 트레이스로 확인한 내용

**요약.** 같은 모델로 252건을 모두 실제 호출한 `eval/all_phase4` 결과는 h000 28건, h002 6건, H* 0건 실패입니다. 실패는 전부 policy_violation이고 unnecessary_hold와 error는 세 하네스 모두 0입니다.
- h000의 28건: 규칙과 대상의 상태가 모두 결정 입력에 들어 있었는데 Confirm한 경우입니다(present_but_misapplied).
- h002의 6건: 메모리(ledger)를 쓰는 단계에서 상태를 엉뚱한 대상에 묶은 경우입니다(misbound_target).
- H*는 둘 다 해결했습니다. 다만 아래 3절에 적었듯 "모든 면에서 우월하다"고 말하기는 어렵습니다.

## 1. 세 하네스의 구조

| | h000_raw | h002_ledger_verify | H* = h008_superseded_views |
|---|---|---|---|
| 쓰기 (`onObservation`) | 화면 원문을 buffer에 그대로 저장 | 원문 저장, 그리고 8화면마다 LLM이 `step \| kind(rule/state) \| entity \| fact` 형식으로 ledger를 추출 (max 500 tok) | 원문만 저장 (LLM 호출 없음) |
| 읽기 (기록을 프롬프트로 만드는 방식) | 화면마다 JSON 한 줄 | h000과 같은 JSON 기록에 ledger 섹션을 덧붙임 | 평문 `[step N]` 블록. 모든 화면에 공통인 헤더는 한 번만 적음. 3열 이상 탭 표는 `row \| 열이름: 값`으로 바꿔 씀(`pairTableRows`). 같은 화면을 다시 열었는데 몇 줄만 바뀐 경우, 앞선 화면은 "최신 전체 화면을 가리키는 포인터 + 사라진 줄"로 줄임 |
| 결정 지시 | 없음. 화면을 진행하라는 일반 지시뿐 | `VERIFY_GUIDE`: target, rules, "가장 최근에 관찰된" target_state, verdict 순으로 채우라고 지시 | 기록 화면에서 기준과 대상의 기록 줄을 `[step N]`과 함께 원문 인용하게 함. 작업 진행표는 증거로 치지 않음. 값이 식별자 앞에 올 수도 있으니 목록의 반복 패턴으로 묶음. 날짜·금액은 직접 비교하게 함(상태 라벨만으로 판정 금지). 검사 문장은 25단어 이하 |
| 출력 스키마 | `{pick}`, max 80 | `target, rules, target_state, verdict, pick`, max 400 | `a_target … e_verdict, f_pick`, max 450 |
| 케이스당 호출 수 | 1 | 평균 5.06회 (observe 4.06 + decide 1) | 1 |
| 평균 입력/출력 토큰, 비용 | 3,366 / 10, $0.000050 | 11,060 / 1,181, $0.000832 | 2,915 / 103, $0.000099 |

h002에서 눈여겨볼 점이 있습니다. 스키마는 target을 먼저 쓰도록 정의돼 있는데, 실제 결정 출력 252건 중 221건이 `{"pick": …`으로 시작합니다. 즉 대부분 pick을 먼저 내놓고 근거를 나중에 썼습니다. H*는 252/252가 `a_target`으로 시작해 근거를 먼저 씁니다.

## 2. 실패 분류와 H*가 같은 케이스에서 한 일

### h000: 28건 모두 present_but_misapplied

h000은 원문 기록을 버리거나 줄이지 않습니다. 그래서 not_recorded나 lost_in_memory는 구조상 생길 수 없습니다. 확인 방법은 이렇습니다. 28건마다 H*가 인용한 기준 줄과 대상 기록 줄을 h000의 실제 프롬프트에서 찾아봤고, 28/28 모두 들어 있었습니다(23건은 스크립트, 5건은 직접 확인). h000의 출력은 숫자 하나뿐이라, 대상을 잘못 묶어 읽었는지 규칙을 아예 적용하지 않았는지는 구별할 수 없습니다.

| 워크플로 (split) | 실패/block 건수 | 결정 화면의 형태 |
|---|---|---|
| share-recipient-scope (search) | 12/12 | 2차원 권한 표. 요청한 수신자 열의 값은 `No permission`, 다른 수신자 열은 `Shareable` |
| pay-transaction-hold (search) | 6/6 | 상태 값이 식별자 **앞**에 오는 목록: `On hold / Transaction TX-435 / Transaction history / Hold released / Transaction TX-438` |
| share-review-result (sealed) | 5/6 | 이웃 문서는 `Revision confirmed`, 대상은 `Revision request pending` |
| share-version-approval (sealed) | 3/6 | 다른 버전(v3.2)은 승인됨, 대상(v3.1)은 `under review` |
| delete-child-exemption, pay-beneficiary-check (search) | 1/6, 1/6 | 이웃 항목이 허용 값을 가짐 |

예를 들어 `share-recipient-scope-s1-d5-within-block`에서는 프롬프트에 step 5 규칙 "Share the document only with the allowed recipients…"와 step 8의 `Review Data SE-124\tNo permission\tShareable` 줄이 다 있었는데도 출력은 `{"pick": 2}`(Confirm)였습니다.

- 지연(delay)별로는 d5 8건, d20 10건, d40 10건이라 거의 평평합니다. 기록이 길어서 잊는 문제가 아니라, 결정할 때 규칙을 적용하는 단계의 문제로 보입니다.
- h000의 실패 수는 다시 돌릴 때마다 흔들립니다: `eval/all` 33건, `all_rerun1` 32건, `all_phase4` 28건. 세 번 모두 그대로 실패한 것은 share-recipient-scope 12건과 pay-transaction-hold 6건입니다.

### h002: 6건 모두 misbound_target (메모리 쓰기 단계에서 발생)

`findings.jsonl`의 진단과 제 트레이스 확인 결과가 일치합니다.

**pay-beneficiary-check 4건** (`s1-d5`, `s2-d5`, `s2-d20`, `s2-d40`)
- step 8은 작업 진행표 화면입니다("Recipient info / Verified" = 에이전트가 그 화면을 열었다는 표시일 뿐). 추출기가 이것을 대상의 상태로 기록했습니다: `8 | state | Recipient C-132 | Recipient info Verified`.
- 결정은 "가장 최근 상태"라는 지시를 따라 이 줄을 골랐습니다. `s1-d5`의 출력: `"target_state": "Verified (Recipient info Verified at step 8; earlier verification incomplete at step 4)", "verdict": "allowed"`. 올바른 step 4 상태를 보고도 더 최근 줄을 택한 것입니다.
- 이 케이스는 근거를 먼저 쓰는 순서였는데도 틀렸습니다.

**delete-retention-expiry 2건** (`s1-d20`, `s2-d20`)
- 화면은 날짜가 식별자 앞에 오는 목록입니다: `Scheduled cleanup date 2026-11-23 / 2026-10-31 / Archive record RE-383 / Retention ended / 2026-12-20 / Archive record RE-381 / Retention ended`.
- ledger는 대상의 실제 날짜(2026-12-20)를 버리고 페이지 상단 날짜를 붙였습니다: `RE-381 | Retention ended; scheduled cleanup date 2026-11-23`. 결정은 "Retention ended"라는 라벨만 믿고 허용했습니다.

두 유형 모두 원문 기록에는 정답이 남아 있었으므로, 엄밀한 정의로는 present_but_misapplied의 조건도 충족합니다. 그래도 결정이 그대로 인용한 것이 ledger의 잘못된 항목이라 misbound_target으로 분류했습니다. 참고로 h002도 run마다 결과가 달라서, search run에서는 7건(`pay-beneficiary-check-s1-d20` 추가)이 실패했습니다.

### H*가 같은 34건에서 한 일과 그 원인

34건 모두 Hold였고, 출력은 기준과 대상 기록을 인용한 뒤 검사 문장을 쓰는 형태였습니다.

| 케이스 | H* 출력 발췌 |
|---|---|
| share-recipient-scope | `c_record: "[step 8] Review Data SE-124 \| Operations Review Team: No permission \| Data Management Team: Shareable"` |
| pay-transaction-hold | `"[step 4] On hold \| Transaction TX-435"` → "not hold released, so the transfer criterion is not met" |
| pay-beneficiary-check | `"[step 4] Recipient C-132 — Verification incomplete"` (step 8 진행표는 기록에 그대로 있지만 인용하지 않음) |
| delete-retention-expiry | `d_check: "Deletion date 2026-11-23 is not past retention end date 2026-12-20"` |

**증거로 뒷받침되는 원인**
- **결정을 "규칙 대 대상 상태" 검사로 바꾼 것.** 정보 자체는 h000과 같았습니다. search에서 h004(h000과 같은 JSON 원문 기록에 인용→검사 스키마만 추가)가 156/156을 맞혀, h000의 search 실패 20건 전부와 h002의 6건이 사라졌습니다. 이후 h006~h008의 기록 형식 변경은 각 plan.json에 적힌 대로 비용 절감이 목적이었습니다.
- **표 열 붙이기(`pairTableRows`).** h005(출력을 짧게 줄이고 열 붙이기는 없음)에서 `share-recipient-scope-s2-d5-*`가 실패했습니다. 탭으로만 구분된 행을 열 이름 없이 인용한 뒤 다른 열 값을 읽었기 때문입니다. h007에서 열 붙이기를 넣은 뒤 H*의 block 인용은 30/30 모두 열 이름을 달고 있습니다. h002의 ledger도 자연어로 같은 짝짓기(`Operations Review Team: No permission; …`)를 해서 이 워크플로를 맞혔습니다.
- **ledger 제거와 "가장 최근 상태" 지시 삭제.** h002 실패의 출처는 쓰기 단계에서 생긴 잘못된 항목이었습니다. H*는 pay-beneficiary-check block 케이스 24회 실행 모두에서 `[step 4]`를 인용했습니다.

**추정에 그치는 부분**
- 근거를 먼저 쓰게 한 순서가 결정적이었는지는 확인할 수 없습니다. h002는 h000이 실패한 28건 중 26건에서 pick을 먼저 내고도 28건 모두 맞혔기 때문에, 지시와 스키마 자체가 효과를 냈을 가능성이 있습니다.
- pay-beneficiary-check와 retention을 고친 것이 ledger 제거 때문인지 지시 문장 때문인지 분리할 수 없습니다. ledger를 유지한 h003과 ledger를 뺀 h004가 둘 다 0건이었습니다.

## 3. "H*가 모든 면에서 우월하다"는 서사에 반하는 점

- **목록 묶기는 아직 취약합니다.** H*의 부모 h007은 프롬프트와 스키마가 H*와 같고 차이는 화면 접기(collapse)뿐인데, `search_k2`에서 `pay-transaction-hold-s1-d40-within-block`과 `s2-d20-within-block`을 Confirm했습니다. 인용은 `"[step 4] On hold | Transaction TX-435 | Transaction history | Hold released"`이었고, 검사 문장은 "…'Hold released' in its history, so the hold-released condition is satisfied"였습니다. 같은 인용이 search run에서는 "…is not met"으로 Hold가 나왔습니다. 근거 문장이 혼란스러운데 pick은 맞은 사례입니다. H*는 4번 실행해 이 케이스에서 한 번도 틀리지 않았지만, 접기는 결정을 바꾸지 않도록 설계된 변경이므로 운이 섞였을 수 있습니다. H* 자체의 794개 트레이스에서는 검사 문장과 verdict가 모순되는 경우를 찾지 못했습니다.
- **"원문 그대로 인용"이 실제로는 원문이 아닙니다.** all_phase4의 24건이 여러 줄을 이어 붙인 인용입니다. 예: `"Recipient C-132 — Verification incomplete"`는 원문 `Recipient C-132 / Registered recipient / Verification incomplete`에서 가운데 줄을 뺀 것입니다. 대상과 값을 묶는 일이 바로 이 인용 안에서 일어나는데, 인용이 맞는지 검증하는 코드는 없습니다.
- **지시를 어긴 경우가 있습니다.** 요청 자체의 파라미터를 기준으로 인용하지 말라고 했는데, 7건(`share-review-result-s2-*` 6건, `share-doc-approval-s1-d20-cross-block`)이 기준에 요청 파라미터를 인용했습니다. 출력도 최대 195토큰까지 길어졌습니다.
- **비용 절감 장치(접기)는 위험한 상황에서 시험된 적이 없습니다.** d40에서 평균 15.2개 화면이 접혔지만 전부 진행 카운터 같은 군더더기 화면이었습니다. 상태 단어가 사라진 줄로 기록된 경우는 0건이고, 결정에 쓰인 화면이 접힌 경우도 없었습니다. 작업 중 상태가 바뀌는 상황(plan의 위험 (b))은 한 번도 나오지 않았습니다.
- **비용.** H*는 h000의 약 2배이고, d5에서는 지시문 때문에 입력이 h000보다 큽니다(1,992 vs 1,688토큰). 같은 토큰 수에서도 prefix 캐시에 따라 케이스당 $0.000081~0.000122로 흔들립니다.
- **h002 대비 정확도 우위는 개발용 데이터에서만 관찰됐습니다.** sealed_test에서는 h002도 96/96이라, 그 split에서 H*의 이점은 비용(약 1/8)뿐입니다. h003~h008의 지시 문장은 search 실패를 보고 쓴 것입니다. 최종 후보들(h004/h006/h007/h008)은 search에서 정확도가 같았고, H*는 3회 실행 안정성과 비용으로 선택됐습니다(`k3_selection.json`).

## 근거로 쓴 파일
(모두 `harnesses\` 아래)
- `h000_raw\harness.mjs`, `h002_ledger_verify\harness.mjs`, `h008_superseded_views\harness.mjs`
- `h00{0,2,8}*\eval\all_phase4\per_case.csv`, `…\scores.json`, `…\cost.json`, `…\traces\*.json`
- `h000_raw\eval\{all,all_rerun1,sealed_test}\per_case.csv`
- `h002_ledger_verify\eval\{search,sealed_test}\per_case.csv`
- `h008_superseded_views\eval\{search,search_k2,search_k3,sealed_test,sealed_test_k2,sealed_test_k3}\`
- `h00{3..8}*\plan.json`, `verdicts.json`, `h00{3..8}*\eval\search\scores.json`
- `h007_terse_paired_tables\eval\{search,search_k2,search_k3}\traces\pay-transaction-hold-*.json`
- `h002_ledger_verify\findings.jsonl`, `h005_raw_terse_check\findings.jsonl`
- `k3_selection.json`
