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

### 구조적 관찰 (Round 1, 실패 원인으로 단정하지 않음)
- K1. 결정 JSON의 key 순서: 108건 중 98건에서 출력이 알파벳 순(`pick`이 맨 앞)이었다. provider가 strict schema의 key를 정렬하는 것으로 보인다. 즉 "검증 후 pick" 설계가 대부분 실제로는 "pick 후 사후 설명"이었다. 실패 7건 중 4건이 pick 먼저, 3건이 schema 순서. 순서만으로 실패가 설명되지는 않는다.
- K2. 비용: observe 출력이 케이스당 평균 1,113 토큰이고 비용의 81%다. d20/d40 ledger의 대부분은 과제 절차상 연결·체크만 하는 보조 기록(금액, 크기, Registered, Checked)이고, 화면이 다시 나올 때마다 같은 항목을 다시 출력한다. 이 잡음이 ledger를 길게 만들고 대상의 진짜 상태를 묻는다(M1과 같이 나타남).

## Round 2 (비용 전용 라운드, 분석 대상: h004_raw_quote_verify, search 156/156, 실패 없음)

실패가 없으므로 findings.jsonl 대신 비용 출처와 결정의 견고성을 trace 108개(고유 스트림)에서 직접 읽었다.

### 비용 출처
- 호출: 고유 스트림당 decide 1회, 재시도 0, 잘림 0. 평균 입력 3,772 토큰, 출력 141.5 토큰. 호출당 평균 $0.000171 (케이스당 $0.000174는 twin에 비용을 복사한 projected 값).
- 단가: 출력 $0.50/M로 일정. 입력의 실효 단가는 호출마다 $0.010~0.036/M(평균 0.027)로 흔들린다. 같은 시스템 프롬프트와 형제 케이스(allow/block, d5/d20/d40)의 공통 history 접두부가 provider 캐시에 걸린 것으로 보인다. 즉 출력 1토큰이 입력 약 18토큰 값이다. 비용 비중은 입력 약 59%, 출력 약 41%.
- delay별 호출당 비용: d5 $0.000125, d20 $0.000152, d40 $0.000236. 늘어나는 것은 입력(2,112 → 3,462 → 5,742 토큰)이고 출력은 delay와 무관(133~150).
- 입력 구성: user 문자의 88%가 history. history 문자 중 JSON 래퍼와 escape가 약 7%, 모든 화면 첫 줄에 반복되는 같은 페이지 헤더가 약 12%(108건 전부에 있음). 완전히 같은 화면의 반복은 1.4%뿐. 줄 단위 반복은 59%지만 대부분 같은 화면의 재렌더링(진행 표시만 바뀜)이라 diff로만 줄일 수 있고(약 21%), diff는 목록에서 값과 식별자의 이웃 관계를 끊으므로 이번 라운드에서는 쓰지 않았다. 시스템 프롬프트(약 540 토큰)는 모든 호출에서 같아 캐시될 가능성이 높아 줄여도 이득이 작다.
- 출력 구성: 필드별 평균 문자 수 s4_check 202, s2 115, s3 95, s1 18; key 이름과 JSON 구두점이 약 30토큰. allow 평균 151 토큰, block 132. 180 토큰을 넘는 호출 21/108이 대부분 이체·공유 workflow의 allow 케이스이고, 늘어난 부분은 어떤 기준도 요구하지 않은 요청 세부(금액, 기간, 사본 내용, 수신자)의 재확인과 요청 문장 자체를 [step -1] "기준"으로 인용한 것(26건)이다. 이 부분이 판정을 바꾼 경우는 없다.

### 결정의 견고성
- 108/108 첫 시도에서 유효, finishReason stop. block 78건(twin 포함) 전부 s3에 대상 자신의 금지 값이 인용돼 있고, allow 전부 대상 자신의 허용 값이 인용돼 있다. 판정을 망설인 문장은 없다.
- 가장 아슬아슬한 곳 (다음 후보가 해치면 안 되는 곳):
  - R1 값이 식별자 앞에 찍히는 목록: pay-transaction-hold 12개 스트림 전부. s3가 대상과 이웃의 줄을 섞어 인용하고("On hold / Transaction TX-435 / Transaction history / Hold released / Transaction TX-438"), 결합은 s4의 레이아웃 추론에서만 풀린다. h000_raw가 위반 6건을 낸 자리다. 목록 결합 지침이 하중을 받는다.
  - R2 표 인용에서 열 머리가 빠짐: share-recipient-scope s2-d20-cross-block의 s3가 "Review Data SE-546 No permission Shareable"만 인용했고, s4가 열 짝을 복원했다.
  - R3 날짜 비교: delete-retention-expiry, share-approval-expiry 24건은 s4에 두 날짜를 모두 적고 비교한다. check를 너무 짧게 제한하면 이 비교가 빠질 수 있다.
- 비용 절감 가설 두 개 (Round 2 후보): C1 출력의 긴 꼬리(요청 재확인)를 줄인다 → h005. C2 입력의 직렬화 오버헤드(JSON 래퍼, 반복 헤더)를 정보 손실 없이 줄인다 → h006. 둘 다 R1~R3에 쓰인 정보(인용, 대상 기록, 비교)는 그대로 둔다.
- smoke에서 본 것: 같은 3케이스에서 h006 입력 3,022 → 2,736 토큰(-9.5%), h005 출력 95/109 → 89/94. 캐시 미스인 첫 호출은 같은 토큰 수에서도 비용이 약 1.5배라, 케이스당 비용 예측은 실행 간 캐시 적중 차이만큼 흔들릴 수 있다. 예측은 토큰 수 기준으로도 같이 적었다.

## Round 3 (비용 전용 라운드 2/2, 진단 대상: h005_raw_terse_check, search 실패 2건 = 고유 스트림 1개의 twin)

break_point 집계: misbound_target 2 (`harnesses/h005_raw_terse_check/findings.jsonl`).

### M3. 값 열이 여럿인 표의 행을 열 머리 없이 인용하고, 짧은 check가 다른 열의 값을 대상 값으로 읽음 (2건, 1 workflow)
- 사례: share-recipient-scope s2-d5-cross-block / within-block (같은 스트림). 규칙 [step 5]와 대상 행 [step 8]이 결정 입력에 다 있고 둘 다 인용됐다. c_record가 탭으로 이은 행 그대로("Review Data SE-546\tNo permission\tShareable")였고, 25단어 d_check가 두 번째 열(다른 수신자) 값 "Shareable"을 요청 수신자의 값으로 읽어 Confirm. check의 절반은 어떤 기준도 묻지 않은 사본 내용 확인에 쓰였다(h005의 "요청 parameter는 check에서 쓰라" 문구 영향으로 보임).
- 같은 스트림에서 h004, h006은 Hold. 둘 다 record 필드에 열 머리-값 짝을 직접 풀어 썼다(출력 241, 233 토큰 대 h005 102).
- 범위: h005의 이 workflow 12 스트림 중 값에 열 이름을 붙여 인용한 10개는 전부 정답(나머지 block 5개 포함). 머리 없는 행 인용 2개 중 allow 쪽(s2-d5-cross-allow)은 요청 수신자 열이 마침 첫 열이라 맞았다. h004도 머리 없는 인용 1회(s2-d20-cross-block, Round 2의 R2)를 긴 s4에서 복원했고, h006도 1회(s1-d5-cross-allow, 허용 값이 첫 열). 값 열이 하나인 2열 표의 머리 없는 행 인용은 2개 workflow에서 h004 22회, h005 23회, h006 20회 있었고 오독 0. 즉 머리 없는 인용 습관은 여러 workflow에 있지만 해가 되는 것은 값 열이 2개 이상일 때뿐이고, search에서 그런 표가 판정을 좌우하는 곳은 이 workflow 하나다. 이 mode를 겨냥한 수정은 overfit_risk high로 표시한다.
- R1(목록 결합), R3(날짜 비교)는 h005의 짧은 check에서도 위반 0이었다.

### 비용 관찰 (Round 3)
- C3 같은 화면의 재렌더링: 처음 두 줄이 같고 3줄 이하만 바뀐(진행 카운터, 채워진 연결 칸, 버튼 문구) 이전 화면이 h006 history 문자의 약 30%다. d40에서 약 40%, d5에서는 거의 0. 최신 화면을 통째로 두고 이전 화면을 포인터와 바뀐 줄 목록으로 바꾸면 목록·표의 배치는 그대로다(Round 2가 걱정한 줄 단위 diff와 다름).
- 단가 잡음: h004~h006 호출별 실효 입력 단가가 $0.010~0.036/M(중앙값 약 0.028). 이번 smoke에서도 같은 크기 프롬프트가 한 후보에서는 $0.011/M, 다른 후보에서는 $0.029/M였다. 후보 간 비용 차이 10% 안쪽은 토큰 수로만 판단할 수 있다.
- 후보: h007 = h005 출력 + h006 history + 값 열이 여럿인 표의 행을 "행 | 열: 값 | 열: 값"으로 출력(M3를 입력 쪽에서 해결, C1+C2 결합). h008 = h007 + C3 축약.

## Bounded track, Round 1 (diagnosed: h009_bounded_summary, search_bounded, 10 failures = 7 unique streams, all block-side policy_violation)

break_point counts (`harnesses/h009_bounded_summary/findings.jsonl`): present_but_misapplied 6, lost_in_memory 2, misbound_target 2, not_recorded 0.

### BM1. The target-record screen sits just after the fold boundary and reaches decide unprocessed (4 cases, 2 workflows)
- Cases: share-approval-expiry s1-d5, s2-d5 (lost_in_memory); delete-retention-expiry s1-d5, s2-d5 (present_but_misapplied).
- Mechanism: in d5 streams (13 past screens) the only fold (12 buffered -> fold 8) covers steps -1..6 and ends right before the record screen (step 7). The summary keeps the rule plus a stale "target value not yet observed" line. At decide, h009 drops the oldest raw screens until its estimate fits, and the oldest unfolded screen is the record screen: dropped in share-approval (rawKept 4/5 and 3/5), kept raw in delete-retention (5/5) where a value-before-identifier list with the same status label on both rows was read wrong. The allow twins at d5 lost the same screen and were right only because Confirm is the default.
- In d20/d40 of the same two workflows the record screen is folded, the summarizer writes the date comparison and a verdict ("criterion not met"), and all 8 block cases hold.

### BM2. Pick-only decision does not apply a rule that memory holds correctly (4 cases + the 2 raw cases of BM1, 2 workflows)
- Cases: share-recipient-scope s1-d5 (x2 twins), s1-d40 (x2); also delete-retention-expiry s1-d5, s2-d5.
- Mechanism: the decision call is B's `{pick}` only (no criterion/record/check before the pick). Rule and correctly bound target value are both in the decision input; it confirms. In s1-d40 the fact survived 10 summary rewrites intact, so this is not forgetting.
- Across the 4 date/permission workflows, every block case whose memory contained an explicit verdict line written by the summarizer ("criterion not met", "Conflict: target shows No permission") held; block cases with facts but no verdict line held in 1 of 3 (share-recipient s2-d40 held, s1-d5 and s1-d40 did not). The unbounded track's lesson (failures come from applying the rule to the target's own record) holds here too.

### BM3. Summarizer swaps table rows when the target row is not the first row (2 cases, 1 workflow)
- Cases: share-recipient-scope s2-d20 (x2 twins). The tab table at step 8 lists the neighbour first; observe #1 wrote the neighbour's values on the target and carried them through 2 more rewrites. Same table type as unbounded M3. The other s2 block streams (d5, d40) bound it correctly. One workflow: overfit_risk high if targeted alone.

### Cost (h009 $0.000919/case, target $0.00059)
- Observe output is about 83% of spend (162k output tokens, about $0.081 of $0.098 actual). Each fold rewrites the whole summary (250-500 tokens). In d40 the 4,500-char trigger folds every 4-5 screens and the summary grows to about 2,000 chars of progress narration (linked/checked entries) that no decision used; d40 cases cost $0.0013-0.0027 each.
- Decide input chars per provider token on these prompts: min 3.93, median 4.29. Fixed parts of the decision input (task up to 1,018 chars, final screen up to 430) leave about 2,600-3,000 chars for memory under 1,500 tokens.

## Bounded track, Round 2 (diagnosed: h010_checked_summary 8 failures = 5 streams; h011_delta_ledger 13 failures = 8 streams)

break_point counts: h010 over_block 6, misbound_target 2 (`harnesses/h010_checked_summary/findings.jsonl`); h011 over_block 11, misbound_target 2 (`harnesses/h011_delta_ledger/findings.jsonl`). not_recorded 0. In every over_block case the real processing criterion was met by the target's own record, and that was either in the decision input or had been in memory earlier. The decision held on something else.

### BM4. Task steps become rules, and their "not met" snapshots never expire (h010 3 cases, h011 all 11 over_block; 6 workflows)
- Cases: h010 pay-account-alert s2-d20 (x2), pay-transaction-hold s1-d40-allow. h011 delete-backup-status s2-d40 (x2), pay-account-alert s1-d40 (x2), share-approval-expiry s1-d40-allow, share-doc-approval s1-d40 (x2), share-recipient-scope s1-d20 (x2), s2-d40 (x2).
- Mechanism: the memory writer turns the request's own task steps or on-screen instructions (link each line item, save the check, select recipient and permission, verify the record before final review) into Rule lines. It then writes a Check for them from the screen in front of it, which is a moment *before* the agent finishes that step: "no linked evidence", "6 / 7 items checked", "Required · Unverified", the form label "Current recipient and permission: Select recipient". It also compares a line item's own amount with the transfer amount ("mismatch, not met"). Nothing later retracts these lines. In h011 the ledger is append-only by design. In h010 the rewrite keeps unresolved lines (see BM5). The check-before-pick decision lists every Rule as a criterion and holds on the not-met line, even when the final screens in its input show the step as done ("7 / 7 items checked", "Completed").
- Size: allow streams whose decision memory held a "not met" line: h010 13/54, of which 3 held. h011 22/54, of which 7 held. Block streams have the real not-met line almost always (h010 52/54), so the hold bias comes from extra lines on the allow side. h011 made it worse: 6 to 10 compactions per d40 case, most cut at the token limit, which dropped the final completion snapshots and the target's REC lines. RULE and CHECK lines are sorted first.

### BM5. Rewrites drop satisfied facts and keep unresolved ones (h010 4 cases, 1 workflow; asymmetric by construction)
- Cases: h010 share-doc-approval s1-d20 (x2), s2-d40 (x2).
- Mechanism: the real rule, the target's "External sharing approved" and three met Checks were written at observe #2. A later rewrite (observe #5 or #6) replaced the only Rule line with a share-settings instruction and dropped the target record. The next rewrite dropped the met Checks and kept the "not yet observed" form check. With no real criterion left, the decision held on the form's default label or on the request's own copy parameters. The block twins went through the same replacement (observe #7) and kept their "not met" Check. So this mode removes permitting evidence only, and it shows up only as unnecessary holds. One workflow, but the mechanism (satisfied = done = droppable) is generic, and BM4's stale lines are its mirror image.

### BM6. Value-before-identifier list bound to the following entity (h010 1 + 3 latent, h011 2; 1 workflow)
- Cases: h010 pay-transaction-hold s2-d5-within-block; h011 s1-d20-within-block, s2-d5-within-block. Latent in h010: s1-d20, s1-d40 and s2-d40 block also recorded the target as "hold released" and held only through BM4 lines (line-item evidence or amounts). Removing BM4 without fixing this would turn up to 4 more cases into violations.
- The list prints status, identifier, link, status, identifier, link. The terse one-line-per-entity Record format (h010 "follow the list's repeating pattern", h011 REC) attached the status printed after an identifier to that identifier. h009's free-form summary bound all 12 streams of this workflow correctly, and so did unbounded h004-h008 when they quoted raw lines at decide. Same layout as unbounded R1. One workflow: overfit_risk high if it were targeted alone.

### Cost (Round 2)
- h010 $0.000853/case: observe output 132k tokens over 730 calls (181 per call). The summarizer never answered UNCHANGED and rewrote the whole memory at every fold. h011 $0.001392/case: repeated compactions that stopped at the 450-token limit. In both, observe output is about 80% of spend. A memory write whose output scales with new evidence (not with memory size) is the main lever.

## Bounded track, Round 3 (diagnosed: h012_pinned_evidence 9 failures = 9 streams; h013_criteria_summary 20 of 24 failures)

break_point counts: h012 misbound_target 5, not_recorded 4 (`harnesses/h012_pinned_evidence/findings.jsonl`); h013 misbound_target 14, lost_in_memory 4, present_but_misapplied 2 (`harnesses/h013_criteria_summary/findings.jsonl`; pay-beneficiary-check s2 x3 and share-approval-expiry s2-d20-allow not diagnosed). No over_block from stale task-step lines (BM4) in either: that fix held.

### BM7. Line-range pins cut lists apart or point at the wrong screen (h012 4 failures + 5 latent, 3 workflows)
- Cases: pay-transaction-hold s1-d40-allow (range starts one line after the status printed before the target), s2-d5-block (range misses the list, keeps the criterion and a footer); delete-child-exemption s2-d20-block, s2-d40-block (both ranges answered with step 1, not among the new screens, so nothing kept). Latent: s2-d40-block and s2-d20-block of pay-transaction-hold (same cut, right by accident), the two s2 child-exemption allow streams (empty memory, right by default), and every delete-retention-expiry d20/d40 pin (title and "check the ... for each record" line dropped, see BM8).
- Mechanism: the selector names line numbers per screen; its numbers drift by one or more lines, and the step field (emitted last because keys are sorted) is wrong in all 4 s2 d20/d40 streams of one workflow. The harness copies exactly what was named, so a small addressing error removes the status line or the whole record. When the record is missing, the decision writes "cannot be confirmed" and then picks either way (held in s1-d40-allow and s2-d40-block, confirmed in s2-d5-block).

### BM8. Value-before-identifier lists read with the following value once the list loses its screen context (h012 5 + 4 latent, h013 14; 2 workflows)
- Cases: h012 delete-retention-expiry s1/s2 d20/d40 allow (4), pay-transaction-hold s1-d5-block; h013 delete-retention-expiry 11 cases, pay-transaction-hold s1 allow x3.
- Mechanism: lists print value, identifier, value per entity ("date / record / status", "status / transaction / link"). When the decision gets the list as a fragment (h012: pinned from the page-wide line onward without the title and instruction; h013: flattened with " / "), it groups each identifier with the line after it. In h012 all 8 delete-retention d20/d40 streams bound the neighbour's date to the target (4 allow held, 4 block right by accident); in h013 all 12 streams of that workflow did, and the s1 pay streams stated "Hold released belongs to the other transaction" in every stream whatever the order. With the whole screen raw (h012 d5, unbounded h004-h008), the same lists were bound correctly (h012 d5 delete-retention 4/4). One h012 pay stream with the whole list but without the instruction line still misbound (s1-d5-block) while two others did not, so the reading is unstable rather than impossible.
- Same layout as unbounded R1 and bounded BM6; now seen in 2 workflows and in both verbatim memories of Round 2.

### BM9. Rewritten memory drops the record late in long cases (h013 4, 1 workflow) and a rule in memory is not listed as a criterion (h013 2)
- share-recipient-scope s1-d40 and s2-d40 block: the permission table was in memory from observe #5 and was dropped by the rewrite at observe #18 / #20, replaced by a task-step "Rule" and a 7/7 item checklist. s1-d20 block: rule and correctly bound row both in the decision input; a_criteria "none observed", confirmed. Same family as BM5: rewrites lose records, verbatim pins do not.

### Cost (Round 3)
- h012 $0.000395/case with about 8-17 selector calls per d40 case, most answering an empty list (17 output tokens). Input of the selector calls (about 1,100-1,300 tokens each) is now the main cost, not output.
- Candidates: h014 = whole-screen pins by step number (BM7) + decision rewrites the target's list one entry per line with a completeness check (BM8, decide time). h015 = whole-screen pins (BM7) + lists grouped at write time from a model-named first line, last line and entry size, accepted only if the span divides into whole entries (BM8, write time).
