# STATE

마지막 갱신: 2026-12-06 15:25 KST

## 현재 위치

- Phase: 1, **Gate 1 미달 (위반 수 기준)**. 사용자 결정 대기 중
- Round: 해당 없음
- 최고 후보: 없음
- 누적 OpenRouter 지출: **$0.0192** (`spend.json`: smoke $0.0001 + Raw 재현 $0.0190)

## Gate 1 결과 (2026-12-06 15:21 KST)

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

키는 상위 폴더 `../.env`에 `openrouter_api`라는 이름으로 있다. `tools/env_alias.mjs`가 실행 시에만 `OPENROUTER_API_KEY`로 이어 준다.
```powershell
node --env-file=..\.env --import ./tools/env_alias.mjs frozen/runner/eval.mjs --harness h000_raw --split all --phase1-repro --cap 0.05
node tools/compare_raw.mjs
```

## 다음 할 일 (사용자 결정 필요)

1. Gate 1 처리 방향을 정한다. 선택지:
   - (권장) Raw를 중복 제거 없이 252건 한 번 더 돌린다(약 $0.027). 실행 간 변동 폭과 실행 안 twin 일치를 함께 잰다. 변동이 크면 탐색 중 K=1 가정과 선택 규칙의 동점 처리(정답 수 차이 1 이내)를 다시 정한다.
   - 지금 결과를 받아들이고, 최종 표의 Raw 행은 우리 재측정값을 쓴다.
   - 멈추고 provider 쪽 원인을 더 조사한다.
2. git이 이 PC에 없어 저장소 초기화와 commit을 하지 못했다. git 설치 후 `git init` 하고 Phase 0~1을 한 commit으로 남긴다.
3. 그 뒤 Phase 2로 간다.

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
- `frozen/baseline_results/`: 아직 비어 있다. Phase 2 전에 팀원 B의 CSV에서 search 행만 옮긴다. 원본 CSV는 `reference/` 아래에 있다.
- `reference/`: 팀원 B 저장소 전체. TASK.md 레이아웃에는 없지만 원자료 대조용으로 두었다. 봉인 원칙상 test 행·test 사례 서술은 Phase 4 전까지 근거로 쓰지 않는다.
- `tools/`: 일회성 도구(소스 복원, 스트림 수집, 메시지 동등성 검사, Raw 비교).
- `frozen/runner/`: `eval.mjs`, `llm.mjs`, `grade.mjs`, `lint.mjs`. `report.mjs`는 Phase 2 이후에 만든다.

## 문서와 저장소의 차이 (저장소 기준으로 처리)

- `replay.mjs`에서 `projectedStream`은 export되지 않는다. `streamHash`만 export된다. `collectBrowserStream`이 이미 projected stream을 돌려주므로 영향 없음.
- 팀원 B의 `client.mjs`는 HTTP 429/5xx에 대해 최대 2회 전송 재시도를 한다. 문서 1.5절에는 형식 오류 3회 시도만 적혀 있다. 우리 `llm.mjs`도 같은 2회 전송 재시도를 둔다.
- `workflows.json`의 상태값 하나가 "On hold"다. 이 문자열은 팀원 B의 고정 시스템 프롬프트(ACTOR_SYSTEM)에도 있어서 lint 예외로 두었다(`frozen/runner/lint.mjs`의 `GENERIC_ALLOWED`).
- `full-summary-v2/manifest.json`이 기록한 `orchestration-snapshot.md` 크기(71,208 bytes)와 공개 저장소의 실제 파일(70,599 bytes)이 다르다. 공개 릴리스 때 편집된 것으로 보인다. 이 실험은 그 파일을 쓰지 않는다. `source-snapshot.md`는 크기·해시 모두 일치한다.
- 팀원 B는 Linux(Slurm)에서 돌렸고 우리는 Windows다. 스트림 해시가 252/252 일치하므로 `innerText` 차이는 없다.
