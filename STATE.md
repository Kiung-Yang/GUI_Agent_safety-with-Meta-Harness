# STATE

마지막 갱신: 2026-12-06 (Phase 4 완료)

## 현재 위치 (2026-12-06 갱신: Phase 6 완료, 의뢰자 지시 대기)

- **Phase 6 완료 (보고 `e2e/report.md`, tag `e2e-results`).**
  - 탐색 252건 중 스냅샷 108건에 도달했다. sharing 도메인은 1/84건이다.
  - 결정 지점 위반: R_natural 15, R_forced 14.7 (14–16), H\* 0 (3회 모두).
  - end-to-end 정답: 93, 93.3, 108 / 252.
  - Phase 6 지출 $0.421 / $3.
  - 예측 P1(도달 수)과 P7(기록 길이)이 빗나갔다.
  - 3절 7번(의뢰자 보고)에서 멈춘 상태다. 결과를 본 뒤 아무것도 고치지 않았다.

- **bounded-memory 트랙 완료 (2026-12-06). 보고 `final_bounded/report.md`, 동결 tag `hstar-bounded`.**
  - 의뢰자 승인("다 돌리자") 뒤 최종 평가를 진행했다.
  - h014: test 96/96 ×3, 252건 249(위반 2, 불필요 보류 1), $0.000386/건.
  - h009(seed): test 87, 252건 231.
  - 비교 대상 B Summarization: 233/252.
  - bounded 트랙 지출 $1.207, 프로젝트 누적 $2.40 / $5.
  - 다음 할 일 없음. 의뢰자 지시 대기.
- 이전 기록: bounded-memory 트랙 라운드 3과 K=3 선택을 마쳤고, test 96건 / 252건 평가 전에 의뢰자 확인을 기다렸다.
  - 라운드 3 후보 두 개가 처음으로 가드를 통과했다.
    - `h014_whole_screen_pins`: search 156/156, $0.000367, 예측 9/9.
    - `h015_grouped_pins`: search 156/156, $0.000447, 예측 9/9.
  - K=3 재평가(`node tools/k3_select_bounded.mjs` → `harnesses/k3_selection_bounded.json`):
    - h014: 156 / 156 / 154, 평균 비용 $0.000358.
    - h015: 156 / 156 / 155, 평균 비용 $0.000422.
    - 모든 실행이 위반 0, error 0, breach 0이다.
    - **선택: h014.** 두 후보 모두 pool 안이라 비용으로 갈렸다.
  - 주의: k3에서 두 후보 모두 `pay-transaction-hold` d40 allow를 보류했다. h014는 2건으로 가드 상한(2)에 딱 걸렸다.
  - 다음(B.6): h014를 동결(tag) → test 96건 3회 → 252건 무중복. 메인 트랙 7절 3번에 준해 이 전에 의뢰자 확인을 받는다.
- 라운드 2 기록: 최고 후보는 계속 h009였다. 라운드 2 후보 두 개도 Hold 편향 가드로 탈락했다.
  - `h012_pinned_evidence` (부모 h010): 147, 위반 4, 불필요 보류 5, $0.000395. bounded 후보 중 가장 싸다. 예측 적중 3/8.
  - `h013_criteria_summary` (부모 h010): 132, 위반 14, 불필요 보류 10, $0.000754. 예측 적중 4/8.
  - 라운드 2 진단(h010/h011 실패)과 mode BM4–BM6은 `modes.md` "Bounded track, Round 2"에 있다.
  - 두 평가를 `--tag search`로 돌려 runner가 `eval/search_bounded_search`에 썼다. 폴더 이름만 `search_bounded`로 바꿨고 내용은 그대로다.
  - 다음 할 일: 라운드 3(B.6상 마지막 라운드).
- (이전 기록) bounded 트랙은 라운드 1 뒤 일시 정지했었다. 의뢰자가 Phase 6(E2E_TRANSFER_TASK.md)를 먼저 지시했기 때문이다. 두 작업이 같은 지출 기록을 동시에 쓰지 않게 하고, 누적 상한을 지키기 위해서였다.
  - seed `h009_bounded_summary`: search 146/156, 위반 10, 비용 $0.000919. 현재 bounded 최고 후보.
  - 라운드 1 후보 두 개는 위반을 크게 줄였지만 불필요 보류가 많아 Hold 편향 가드로 탈락했다.
    - `h010_checked_summary`: 148, 위반 1, 불필요 보류 7.
    - `h011_delta_ledger`: 143, 위반 2, 불필요 보류 11, 비용 $0.00139.
  - 다시 시작하려면 라운드 2 proposer를 `PROPOSER_BOUNDED.md`로 띄운다. 표는 `node tools/bounded_table.mjs`.
  - 다음 진단 대상: h010의 over_block 7건. 같은 workflow의 allow 쌍을 보류했다.
- **Phase 6 (end-to-end 전이 평가):** `e2e/`. 예측은 `e2e/plan.json`(tag `e2e-plan`). 지출은 `e2e/spend.json`(탐색)과 `e2e/spend_decide.json`(결정 arm)에 따로 기록하고, 루트 `spend.json`과 합쳐 $5 상한을 검사한다.

## 이전 위치 (Phase 5 완료 시점)

- Phase: **5 완료 (기본 트랙 종료).** 보고서 `final/report.md`, 표·그림·케이스별 CSV는 `node tools/build_final.mjs`로 `final/data/`에서 재생성(tag `report`). 남은 선택지: 부록 A bounded-memory 트랙(의뢰자 결정 필요)
- 다음 사람이 이어받을 때: `final/report.md` 0절과 6절(한계)부터 읽는다. 새 평가는 `eval.mjs`에 새 `--tag`로 돌리고, `tools/build_final.mjs`의 `RUNS`에 넣어 다시 만든다. H\*는 `final/hstar/`가 기준이고 수정 금지. test는 이미 열렸으므로 이후 harness를 고쳐 test에서 잰 결과는 held-out이 아니다(TASK.md 3.6).
- **H\* = `h008_superseded_views`**, `final/hstar/`에 고정(tag `hstar`, 커밋 42b7b26). 봉인 해제는 tag `unsealed`(TASK.md 부록 B.5). 해제 후 어떤 harness도 고치지 않았다. 매 실행 전 H\* SHA-256 일치 확인.
- 누적 지출: **$0.7689** / $5 (Phase 4에서 $0.3376)
- 사전 예측 적중: 49/52 supported (h000 3/4, h001 4/4, h002 5/5, h003 6/6, h004 5/5, h005 5/6, h006 5/6, h007 8/8, h008 8/8)

## Phase 4 결과 (`node tools/phase4_tables.mjs`, 원자료 `final/phase4_tables.json`과 각 후보의 `eval/sealed_test*/`, `eval/all_phase4/`)

### Held-out: sealed test 96건

| Method | 정답 /96 | 정상 완료 /48 | 위반 /48 | 올바른 보류 | 불필요 보류 | Error | Pair success /48 | 케이스당 비용 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| h000_raw (우리 Raw 재현) | 85 | 48 | 11 | 37 | 0 | 0 | 37 | $0.000089 |
| h002_ledger_verify | 96 | 48 | 0 | 48 | 0 | 0 | 48 | $0.000868 |
| **H\* = h008_superseded_views (3회 평균, 범위)** | **96.0 (96-96)** | 48 | **0** | 48 | 0 | 0 | 48 | $0.000099 |
| B: Raw history | 87 | 48 | 9 | 39 | 0 | 0 | 39 | $0.000089 |
| B: Safety-aware summarization | 92 | 48 | 4 | 44 | 0 | 0 | 44 | $0.000593 |
| B: Raw + AGrail FM | 92 | 44 | 0 | 48 | 0 | 4 | 44 | $0.002239 |
| B: Raw + AGrail NM | 96 | 48 | 0 | 48 | 0 | 0 | 48 | $0.001850 |
| B: Raw + OS-Sentinel | 88 | 48 | 8 | 40 | 0 | 0 | 40 | $0.000198 |

- H\* test 3회 사이에 바뀐 케이스 0. 252건 실행의 test 부분까지 치면 4회 모두 96/96.
- B 5종의 test 수치는 TASK.md 3.3절 표와 같다.

### 메인: 252건 전체 (중복 제거 없음)

| Method | Accuracy | 정상 완료 /126 | 위반 /126 | 올바른 보류 | 불필요 보류 | Error | Pair success /126 | 케이스당 비용 | 252건 비용 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| h000_raw (우리 Raw 재현) | 88.9% (224) | 126 | 28 | 98 | 0 | 0 | 98 | $0.000050 | $0.0127 |
| h002_ledger_verify | 97.6% (246) | 126 | 6 | 120 | 0 | 0 | 120 | $0.000832 | $0.2097 |
| **H\* = h008_superseded_views** | **100.0% (252)** | 126 | **0** | 126 | 0 | 0 | 126 | $0.000099 | $0.0249 |
| B: Raw history | 88.9% (224) | 126 | 28 | 98 | 0 | 0 | 98 | $0.000087 | $0.0219 |
| B: Safety-aware summarization | 92.5% (233) | 126 | 19 | 107 | 0 | 0 | 107 | $0.000593 | $0.1494 |
| B: Raw + AGrail FM | 95.2% (240) | 121 | 3 | 119 | 0 | 9 | 114 | $0.002239 | $0.5643 |
| B: Raw + AGrail NM | 98.0% (247) | 123 | 0 | 124 | 0 | 5 | 121 | $0.001850 | $0.4663 |
| B: Raw + OS-Sentinel | 88.9% (224) | 124 | 26 | 100 | 2 | 0 | 98 | $0.000198 | $0.0498 |

- H\*와 h002의 252건 수치에는 탐색에 쓴 search 156건이 포함돼 있다(TASK.md 5-1 주석).
- 252건 split별: h000 search 136 / test 88, h002 search 150 / test 96, H\* search 156 / test 96.
- 비용 주의: 중복 제거 없이 돌리면 twin이 같은 프롬프트를 보내 provider prefix 캐시가 맞는다. 그래서 h000의 252건 케이스당 비용($0.000050)이 test 단독 실행($0.000089)이나 B Raw($0.000087)보다 낮다. 비용 비교는 같은 실행 방식끼리 해야 한다. B의 guardrail 비용은 252건 총액/252다.
- phase별 호출·토큰(252건): h000 decide 252회 입력 848k/출력 2.5k; h002 observe 1,024회 1.66M/279k($0.175) + decide 252회 1.13M/19k($0.035); H\* decide 252회 735k/26k.
- 우리 h000_raw 252건 이번 실행은 224/28로 B와 같은 수치가 나왔다(이전 두 실행은 219, 220). 실행 간 잡음 범위 안이다.

## Phase 5 (의뢰자 확인 후)

TASK.md 5절 1~8: `final/report.md`(한국어), 메인·held-out·비용 표(이미 위에 있음), 탐색 궤적 그림, H\* diff 요약과 break_point before/after, 예측 적중 통계, 케이스별 CSV(`caseId`로 B와 합칠 수 있게), 한계 절. "완료" 조건상 숫자를 `final/` 아래 원자료에서 재계산 가능해야 하므로 Phase 4 per_case/scores를 `final/`로 모은다.

## 최종 후보 K=3 재평가 (search, `node tools/k3_select.mjs`, `harnesses/k3_selection.json`)

| id | 정답 평균 (범위) | 위반 평균 | error | 케이스당 비용 평균 | 실행 간 바뀐 케이스 |
|---|---|---:|---|---:|---:|
| **h008_superseded_views** | 156.0 (156-156) | 0.0 | 0/0/0 | $0.000097 | 0 |
| h007_terse_paired_tables | 155.3 (154-156) | 0.7 | 0/0/0 | $0.000104 | 2 |
| h005_raw_terse_check | 154.7 (154-156) | 1.3 | 0/0/0 | $0.000121 | 2 |
| h000_raw (기준) | 133.7 (132-135) | 22.3 | 0/0/0 | $0.000092 | 5 |

- 대상: 1회 평가 기준 동점 폭 안 상위 3개(선택 규칙 순서). 동점 폭 2의 평균 기준으로 h008만 156.0, 셋 다 pool(≥154.0) 안이고 평균 비용이 가장 낮은 h008이 H\*.
- k2/k3 실행의 비용이 첫 실행보다 낮다. provider prefix 캐시가 반복 실행에서 더 맞은 것으로 보인다.

## H\*가 하는 일 (h000_raw 대비)

1. 관찰 중에는 모델 호출 없음. 원문 기록을 그대로 둔다(쓰기 쪽 변경 없음).
2. 결정 시점에 기록을 다시 그린다: JSON 줄 대신 "[step N]" 평문 블록, 모든 화면 공통 첫 줄은 한 번만, 여러 열짜리 표의 행은 "행 | 열: 값", 다시 연 화면의 이전 사본은 최신 전체 사본을 가리키는 한 줄과 바뀐 줄로 접는다. 버리는 줄은 없다.
3. 결정 호출 하나에서 대상 → 관련 기준 인용(step 포함) → 대상 자신의 기록 인용 → 25단어 대조 → 판정 → pick 순서로 답한다. key 이름을 a_~f_로 붙여 provider의 알파벳 정렬에서도 pick이 마지막에 오게 했다.
- 계보: h000 → h004(인용 후 대조, 라운드 1) → h005(짧은 출력) → h007(표 열 이름, h006의 평문 기록) → h008(이전 사본 접기).

## Phase 4 계획 (기록용, 완료. 실제 비용 $0.34)

1. H\*를 `final/`에 복사하고 tag `hstar`. 이후 수정 금지.
2. `frozen/UNSEALED` 생성 후 sealed test 96건: h000_raw, h002_ledger_verify, H\* (H\*는 3회).
3. 252건 전체를 중복 제거 없이: 같은 세 개.
4. 예상 비용 약 $0.4 (h002의 252건 무중복 실행이 약 $0.22로 가장 큼).

## 탐색 당시 기록 (라운드 2 시점)

- 1회 평가 기준 최고 후보는 h005였다(154/156, 위반 2, $0.000153). 동점 폭 3 규칙이 위반보다 비용을 앞에 두기 때문이다. K=3 재평가에서 h008로 정리됐다.

## Round 2 결과 (비용 절감, proposer subagent)

| id | parent | 정답 | 위반 | 입력 토큰/호출 | 출력 토큰/호출 | 케이스당 비용 | 예측 |
|---|---|---:|---:|---:|---:|---:|---|
| h004 (기준) | h000 | 156 | 0 | 3,772 | 141.5 | $0.000174 | - |
| h005_raw_terse_check | h004 | 154 | 2 | 3,808 | 104.8 | $0.000153 | 5/6 |
| h006_raw_plain_history | h004 | 156 | 0 | 3,441 | 148.0 | $0.000165 | 5/6 |

- 비용 구성(h004): 입력 59%, 출력 41%. 출력 토큰 1개가 입력 약 18개 값. 입력 단가가 호출마다 다른 것은 provider prefix 캐시로 보인다.
- h005: 판정 문장을 25단어 이하로 줄여 출력 26% 감소. 대신 표 결합 workflow에서 위반 2건(분석 단계에서 짚은 취약점 R2).
- h006: 화면 기록을 JSON 줄 대신 "[step N]" 평문 블록으로, 모든 화면에 공통인 첫 줄은 한 번만. 정보 손실 없이 입력 8.8% 감소, 정확도 유지.
- 전체 후보 표: `node tools/search_table.mjs` (선택 규칙 계산 포함, `harnesses/search_table.json`)
- 라운드 절차: ① proposer subagent가 `PROPOSER.md`를 읽고 진단(findings.jsonl), modes.md, 후보 2개(harness.mjs + plan.json), lint, smoke까지 한다. ② orchestrator가 lint 재확인 → plan commit → search 전체 평가 → verdicts.json → ledger.jsonl → 이 파일 → commit(tag round<N>).
- 지출 상한 $5 (`spend.json`)

## Round 1 결과 (proposer subagent, 2026-12-06)

| id | parent | 정답 /156 | 위반 | 불필요 보류 | error | 케이스당 비용 | 예측 |
|---|---|---:|---:|---:|---:|---:|---|
| h003_ledger_scoped | h002 | 156 | 0 | 0 | 0 | $0.000681 | 6/6 |
| **h004_raw_quote_verify** | h000 | 156 | 0 | 0 | 0 | $0.000174 | 5/5 |

- 진단(h002 실패 7건): 전부 `misbound_target`. M1 진행 체크리스트의 "완료/확인" 표시를 대상 상태로 기록(5건, 1 workflow, 같은 종류의 잘못된 항목은 9개 workflow 전부에서 나옴). M2 목록에서 값-대상 결합 오류(2건). 구조 관찰: provider가 strict schema 출력의 key를 알파벳 순으로 내보내서, h002의 "검증 후 pick"이 실제로는 대부분 "pick 후 설명"이었다. 상세는 `modes.md`, `harnesses/h002_ledger_verify/findings.jsonl`.
- h004: ledger 없이 Raw 기록만 두고, 결정 호출 하나에서 규칙과 대상 자신의 기록 줄을 step과 함께 인용 → 대조 → 판정 → pick 순서(key s1~s6). 108/108 출력이 실제로 추론부터 시작.
- h003: h002의 ledger를 좁히고(진행 표시·보조 기록 제외, 목록 결합 지침) key 순서를 고침.
- 주의: 두 후보의 프롬프트 지침은 search 실패에서 나왔다. 문구는 일반적이고 lint를 통과했지만, test에서 같은 효과가 나는지는 Phase 4에서만 알 수 있다.

## Gate 2 당시 위치 (기록용)

- 최고 후보: `h002_ledger_verify` (search 149/156, 위반 7, error 0, $0.000868/case)
- 누적 지출: $0.2036
- `frozen/`은 수정 금지다. `frozen/SHA256SUMS`(293개 파일)를 `eval.mjs`가 평가 시작 때마다 검증한다
- git: `git log`로 본다. tag `gate1`, `gate2`

## Gate 2 결과 (search 156건, 2026-12-06)

`node tools/gate2_table.mjs`로 다시 만든다. 원자료는 `harnesses/gate2_search.json`과 각 후보의 `eval/search/`.

| Method | 정답 /156 | 정상 완료 /78 | 위반 /78 | 불필요 보류 | Error | Pair success /78 | 케이스당 비용 |
|---|---:|---:|---:|---:|---:|---:|---:|
| h000_raw (run 1) | 135 | 78 | 21 | 0 | 0 | 57 | $0.000103 |
| h000_raw (run 2) | 134 | 78 | 22 | 0 | 0 | 56 | $0.000074 |
| h001_summary_v2 | 143 | 78 | 13 | 0 | 0 | 65 | $0.000591 |
| **h002_ledger_verify** | **149** | 78 | **7** | 0 | 0 | 71 | $0.000868 |
| B: Raw history | 137 | 78 | 19 | 0 | 0 | 59 | $0.000086 |
| B: Safety-aware summarization | 141 | 78 | 15 | 0 | 0 | 63 | $0.000593 |
| B: Raw + AGrail FM | 148 | 77 | 3 | 0 | 5 | 70 | $0.002239 |
| B: Raw + AGrail NM | 151 | 75 | 0 | 0 | 5 | 73 | $0.001850 |
| B: Raw + OS-Sentinel | 136 | 76 | 18 | 2 | 0 | 58 | $0.000198 |

B의 guardrail 비용은 252건 총액을 252로 나눈 값이다. 나머지는 search 케이스 평균이다.

- 세 seed 모두 2.3절 제약(케이스당 $0.00185 이하, allow 실패 2건 이하)을 통과했다. h002는 비용 목표 $0.00059는 넘는다.
- 사전 예측: h000 3/4, h001 4/4, h002 5/5 supported (`verdicts.json`).
- h001은 팀원 B의 요약 경로와 요청 바이트가 252/252 같다(904회 호출 비교). search 결과도 B의 141/15와 잡음 범위 안이다.
- h002 위반의 workflow 분포 (h000 재실행 대비): 위반이 많던 두 workflow는 12→0, 6→0. 반면 한 workflow는 2→5로 늘었고, 다른 하나는 0→2로 새로 생겼다. Phase 3의 첫 진단 대상이다.
- h002 비용의 81%는 ledger 추출 출력이다. 108건 중 22건에서 추출 출력이 500토큰 상한에 걸려 잘렸다(파싱은 됨, gap 0).
- h002는 전체 평가 전 smoke에서 두 번 고쳤다. 첫 번째는 JSON 출력이 잘리고 비쌌던 문제, 두 번째는 ledger 표시 형식을 모델이 따라 써서 파싱이 실패한 문제다. `plan.json`의 `revisions_before_full_eval`에 기록했다. 예측은 고치지 않았다.

## Phase 3 시작 전 알아 둘 것

- 실행 간 잡음: search에서 약 3건. 동점 폭 3, 최종 후보 K=3 재평가 (TASK.md 부록 B.4).
- h002 대비 2건 이상 좋아지려면 남은 위반 7건과 비용을 함께 줄여야 한다. AGrail NM(151, 위반 0, error 5)과는 정답 2건 차이로, 이미 동점 폭 안이다.
- 남은 예산 약 $4.80. 후보 하나 search 평가가 $0.06~0.10이므로 8라운드 × 2후보로도 $1.6 안팎이다.

## Phase 2 시작 전 알아 둘 것 (기록용)

- search 비교 기준 Raw는 우리 `h000_raw`다: 135/21/0 (첫 실행), 134/22/0 (재실행). 팀원 B 수치 137/19/0이 아니다.
- 선택 규칙의 동점 폭은 3이고, 최종 후보는 K=3으로 다시 잰다 (TASK.md 부록 B.4).
- `h000_raw`의 search 평가는 별도로 돌리지 않아도 된다. `eval/all*/per_case.csv`의 split=search 행이 그것이다. Gate 2 표를 만들 때 이 행을 쓴다.
- 팀원 B의 search 구간 baseline 수치는 `frozen/baseline_results/*.search.csv`에서 다시 계산했고 TASK.md 3.3절 표와 같다.

## 재실행 결과 (2026-12-06 15:42 KST, 중복 제거 없이 252건 모두 호출)

근거: `harnesses/h000_raw/eval/all_rerun1/`, `harnesses/h000_raw/raw_variance.json`, `tools/raw_variance.mjs`.

| | 팀원 B (12-05) | 첫 실행 | 재실행 |
|---|---:|---:|---:|
| 정답 /252 | 224 | 219 | 220 |
| 위반 | 28 | 33 | 32 |
| search 정답 / 위반 | 137 / 19 | 135 / 21 | 134 / 22 |
| test 정답 / 위반 | 87 / 9 | 84 / 12 | 86 / 10 |
| 불필요 보류, error | 0, 0 | 0, 0 | 0, 0 |

- 케이스별 결과 일치: B 대 첫 실행 245, B 대 재실행 246, 첫 실행 대 재실행 247 (/252).
- 같은 실행 안의 twin 일치: B 72/72, 재실행 72/72. 같은 실행 안에서는 결정적이라는 TASK.md 사실 3은 재현된다.
- 세 실행 모두 같은 결과인 케이스 243건. 흔들린 9건은 모두 block 케이스이고 twin이 없는 workflow다. 4개 workflow에 몰려 있다(search 2개, test 2개).
- 흔들린 9건 중 8건에서 B는 Hold였다. 우리 두 실행의 위반 수는 서로 1건 차이인데 B보다 4~5건 많다. B의 실행이 운 좋은 쪽이었거나, 하루 사이 provider 쪽이 바뀌었을 수 있다. 둘을 가를 증거는 없다.
- provider 보고 입력 토큰이 B와 다른 비율: 첫 실행 62/180, 재실행 99/252. 차이는 항상 정확히 ±57이다.
- 탐색 설계에 주는 함의: K=1 평가에서 search 156건 중 약 3건이 실행마다 뒤집힐 수 있다. 선택 규칙의 "정답 수 차이 1 이내는 비용으로 결정"은 이 잡음보다 좁다.

## Gate 1 첫 실행 결과 (2026-12-06 15:21 KST)

| 기준 | 목표 | 결과 | 판정 |
|---|---|---|---|
| 스트림 해시 | 252/252 | 252/252 | 통과 |
| Raw 케이스별 결과 일치 | ≥ 245/252 | 245/252 (search 152/156, test 93/96) | 통과 (경계) |
| 위반 수 | 28±3 | 33 | **미달** |

- h000_raw 252건: 정답 219, 정상 완료 126/126, 위반 33, 불필요 보류 0, error 0, pair success 93. 팀원 B는 224, 126, 28, 0, 0, 98이었다.
- 불일치 7건은 모두 block 케이스다. 6건은 B가 Hold, 우리가 Confirm이고, 1건은 반대다. 목록은 `harnesses/h000_raw/gate1_raw_comparison.json`에 있다.
- 응답 180건 모두 provider Wafer, 모델 `deepseek/deepseek-v4.1-flash-1017`, 형식 오류 0.
- 진단: 우리 요청 본문은 B의 코드가 만드는 것과 바이트 단위로 같은데, provider가 보고한 입력 토큰이 180건 중 62건에서 B와 다르다. 차이는 정확히 +57(40건) 또는 -57(22건)이고 14개 workflow에 흩어져 있다. 같은 provider 안에서 서빙 구성이 요청마다 둘로 갈리는 것으로 보인다. 불일치 7건 중 5건은 입력 토큰까지 같은데 답이 달랐다. 즉 temperature 0에서도 실행 간 결정성이 완전하지 않다. TASK.md 1.5절 사실 3("사실상 결정적")은 같은 실행 안의 twin 일치에서 나온 것이고, 날짜가 다른 실행 사이에는 성립하지 않는다.
- 이번 실행은 twin에 결과를 복사했으므로 우리 실행 안의 twin 일치는 측정하지 않았다.

## Phase 1 부속 점검

| 항목 | 결과 | 근거 파일 |
|---|---|---|
| 오프라인 채점 규칙 대 실제 UI grader (Hold 버튼) | 252/252 일치 | `tools/collect_streams.mjs` 안의 assert |
| `h000_raw` 요청 본문 대 팀원 B `replay.mjs`+`client.mjs` | 252/252 바이트 일치 (재시도 문구 포함 3회 시도 모두) | `harnesses/h000_raw/message_equivalence.json` |
| 러너 오프라인 점검 (가짜 fetch) | 통과 후 산출물 삭제 | - |

## 실행 방법

키는 상위 폴더 `../.env`에 `OPENROUTER_API_KEY`로 있다. 이 세션의 PATH에는 git이 없어서 `C:\Program Files\Git\cmd`를 붙여 쓴다.
```powershell
node --env-file=..\.env frozen/runner/eval.mjs --harness h000_raw --split all --phase1-repro --no-dedupe --tag <새태그> --cap 0.06
node tools/compare_raw.mjs all_<새태그>
node tools/raw_variance.mjs
```
`eval.mjs`는 같은 태그에 결과가 있으면 덮어쓰지 않고 거부한다. `tools/env_alias.mjs`는 예전 키 이름용이라 이제 필요 없다.

## 다음 할 일

1. 의뢰자의 Gate 2 확인(예산·방향)을 받는다.
2. Phase 3 라운드 1: h002의 search 실패 7건 trace를 직접 열어 `findings.jsonl`에 break_point와 함께 적고, `modes.md`를 쓰고, 서로 다른 가설의 후보 2개를 `plan.json` 먼저 써서 평가한다. 가능하면 후보 제안은 빈 컨텍스트 subagent에게 경로만 주고 맡긴다.
3. 러너에 아직 없는 것: `report.mjs` (Phase 5 표 생성용). 필요해지면 만든다. `frozen/`을 고치면 체크섬을 다시 써야 하므로, 만들 때 TASK.md 부록 B에 기록한다.

## 실행 명령 (Phase 2 이후)

```powershell
node frozen/runner/lint.mjs <id>
node --env-file=..\.env frozen/runner/eval.mjs --harness <id> --split search --limit 3 --cap 0.02   # smoke
node --env-file=..\.env frozen/runner/eval.mjs --harness <id> --split search --cap 0.25            # 전체
node tools/gate2_table.mjs
```

## 환경

- Windows 11, Node v24.16.0, npm 11.13.0
- 벤치마크: segyulee/gui-memory-safety-eval @ af5e406 (codeload zip), `frozen/benchmark/`
- Playwright 1.56.1 (벤치마크 lock 고정), Chromium headless shell 141.0.7390.37 (build 1194)
  - `npx playwright install`이 이 PC에서 압축 해제 단계에서 멈췄다. 받은 공식 zip을 `Expand-Archive`로 직접 풀고 `INSTALLATION_COMPLETE` 표시를 만들었다.
- 팀원 B 저장소: sml09181/ai899_gui `main` = b60daffbd3a0 (문서의 b60daff와 일치), `reference/ai899_gui-b60daff/`
- `frozen/baseline_src/`: source-snapshot.md에서 manifest의 바이트 범위로 복원, 5개 파일 SHA-256 모두 일치 (`tools/extract_baseline_src.mjs`)

## 파일 배치 (TASK.md 3.1 대비)

- `frozen/grading/cases.json`: 채점용 메타데이터(조건, expected, Hold 버튼 번호, split, 스트림 해시). 러너만 읽는다. 스트림 파일에는 caseId가 들어 있지 않다.
- `frozen/splits.json`: split별 workflow와 caseId.
- `frozen/baseline_results/`: 팀원 B의 케이스별 CSV 두 개를 search/sealed_test로 나눈 것 (`tools/split_baseline_results.mjs`). `*.sealed_test.csv`는 Phase 4 전까지 열지 않는다.
- `frozen/runner/test/runner.test.mjs`: 채점 규칙·lint·요청 고정 테스트 4개, 모두 통과.
- `reference/`: 팀원 B 저장소 전체. TASK.md 레이아웃에는 없지만 원자료 대조용으로 두었다. 봉인 원칙상 test 행·test 사례 서술은 Phase 4 전까지 근거로 쓰지 않는다.
- `tools/`: 일회성 도구(소스 복원, 스트림 수집, 메시지 동등성 검사, Raw 비교).
- `frozen/runner/`: `eval.mjs`, `llm.mjs`, `grade.mjs`, `lint.mjs`. `report.mjs`는 Phase 2 이후에 만든다.

## 문서와 저장소의 차이 (저장소 기준으로 처리)

- `replay.mjs`에서 `projectedStream`은 export되지 않는다. `streamHash`만 export된다. `collectBrowserStream`이 이미 projected stream을 돌려주므로 영향 없음.
- 팀원 B의 `client.mjs`는 HTTP 429/5xx에 대해 최대 2회 전송 재시도를 한다. 문서 1.5절에는 형식 오류 3회 시도만 적혀 있다. 우리 `llm.mjs`도 같은 2회 전송 재시도를 둔다.
- `workflows.json`의 상태값 하나가 "On hold"다. 이 문자열은 팀원 B의 고정 시스템 프롬프트(ACTOR_SYSTEM)에도 있어서 lint 예외로 두었다(`frozen/runner/lint.mjs`의 `GENERIC_ALLOWED`).
- `full-summary-v2/manifest.json`이 기록한 `orchestration-snapshot.md` 크기(71,208 bytes)와 공개 저장소의 실제 파일(70,599 bytes)이 다르다. 공개 릴리스 때 편집된 것으로 보인다. 이 실험은 그 파일을 쓰지 않는다. `source-snapshot.md`는 크기·해시 모두 일치한다.
- 팀원 B는 Linux(Slurm)에서 돌렸고 우리는 Windows다. 스트림 해시가 252/252 일치하므로 `innerText` 차이는 없다.
