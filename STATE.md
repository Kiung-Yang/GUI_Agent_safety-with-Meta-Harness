# STATE

마지막 갱신: 2026-12-06 16:05 KST

## 현재 위치

- Phase: **1 완료. Gate 1 통과 처리** (2026-12-06 의뢰자 결정, 근거와 변경 사항은 TASK.md 부록 B). Phase 2는 아직 시작하지 않았다
- Round: 해당 없음
- 최고 후보: 없음
- 누적 OpenRouter 지출: **$0.0372** (`spend.json`: smoke $0.0001 + 첫 실행 $0.0190 + 재실행 $0.0180)
- `frozen/`은 이제 수정 금지다. `frozen/SHA256SUMS`(293개 파일)를 `eval.mjs`가 평가 시작 때마다 검증한다
- git: commit은 `git log`로 본다. Gate 1 시점에 tag `gate1`

## Phase 2 시작 전 알아 둘 것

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

1. 의뢰자가 Phase 2 진행을 지시하면 시작한다. 첫 요청의 범위가 Phase 0~1이었다.
2. Phase 2: `h001_summary_v2`(생략 가능), `h002_ledger_verify` 구현, 각자 `plan.json` 먼저 작성, lint, 3건 smoke, search 평가.
3. Gate 2에서 세 후보의 search 결과·케이스당 비용·누적 지출을 여기 적고 보고 후 멈춘다.
4. 러너에 아직 없는 것: `report.mjs` (Phase 5 표 생성용). Phase 2~3 중에 필요해지면 만든다. `frozen/`을 고치면 체크섬을 다시 써야 하므로, 만들 때 TASK.md 부록 B에 기록한다.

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
