# 실패 mode

Phase 3 라운드마다 갱신한다. 근거는 `harnesses/<id>/findings.jsonl`과 search trace.

## Round 1 (진단 대상: h002_ledger_verify, search 실패 7건, 모두 block 케이스의 policy_violation)

break_point 집계: misbound_target 7.

### M1. 진행 체크리스트 표시를 대상의 상태로 기록하고 "가장 최근 상태"로 채택 (5건)
- 사례: pay-beneficiary-check s1-d5, s2-d5, s1-d20, s2-d20, s2-d40 (모두 block).
- 메커니즘: 마지막 overview 화면의 단계 목록("어떤 화면 열람 = 완료/확인됨")을 추출기가 대상 entity의 state로 적는다(프롬프트에 "checklist는 건너뛰라"가 있는데도). 결정 지시문의 "target의 most recent status"가 이 줄을 실제 기록 화면의 상태보다 우선하게 만든다. 규칙의 술어와 체크리스트 표시가 같은 단어일 때 위반이 된다.
- 범위: 체크리스트에서 온 "완료/확인됨" 류 ledger 항목은 9개 workflow 전부에서 나온다(108건 중 55건, 거친 정규식 집계). 위반으로 드러난 곳은 1개 workflow. 같은 workflow의 유일한 정답 block 케이스(s1-d40)에는 이 항목이 없었다.

### M2. 목록 레이아웃에서 값-대상 결합이 틀림, 그리고 상태 라벨을 비교 대신 채택 (2건)
- 사례: delete-retention-expiry s1-d20, s2-d20 (block).
- 메커니즘: 값이 식별자 앞에 찍히는 목록에서 추출기가 대상 자신의 날짜를 버리고 페이지 공통 날짜를 두 entity 모두에 붙였다. 결정은 ledger의 상태 라벨만 보고 날짜 비교를 하지 않았다. raw history에는 정확한 날짜가 있었다. 같은 workflow의 정답 block 케이스 4건은 모두 ledger에 대상 자신의 날짜가 묶여 있었다. allow 케이스에서도 날짜가 이웃 entity에 붙는 오결합이 보인다(결과에는 영향 없음). pay-beneficiary-check s2-d40에서도 목록 오결합 1건(요청 ref와 수신자)이 보인다.
- h000_raw는 이 workflow에서 위반 0이었다. 즉 ledger가 새로 만든 실패다.

### 구조적 관찰 (실패 원인으로 단정하지 않음)
- K1. 결정 JSON의 key 순서: 108건 중 98건에서 출력이 알파벳 순(`pick`이 맨 앞)이었다. provider가 strict schema의 key를 정렬하는 것으로 보인다. 즉 "검증 후 pick" 설계가 대부분 실제로는 "pick 후 사후 설명"이었다. 실패 7건 중 4건이 pick 먼저, 3건이 schema 순서. 순서만으로 실패가 설명되지는 않는다.
- K2. 비용: observe 출력이 케이스당 평균 1,113 토큰이고 비용의 81%다. d20/d40 ledger의 대부분은 과제 절차상 연결·체크만 하는 보조 기록(금액, 크기, Registered, Checked)이고, 화면이 다시 나올 때마다 같은 항목을 다시 출력한다. 이 잡음이 ledger를 길게 만들고 대상의 진짜 상태를 묻는다(M1과 같이 나타남).
