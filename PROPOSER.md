# Proposer brief (Phase 3, one round)

You are the proposer in a Meta-Harness search loop. The repository root is the directory that
contains this file. Your job in one round: diagnose the current best harness's failures from
the raw traces, update the failure modes, and write **two new candidate harnesses** with
pre-registered predictions. You do not run the full evaluation; the orchestrator does.

Read first, in this order: `TASK.md` (sections 1.5, 2, 3.5 and appendix B), `STATE.md`,
`ledger.jsonl`, `modes.md`. Then read the code of the current best candidate and of any other
candidate you want to reuse (`harnesses/<id>/harness.mjs`, `plan.json`, `verdicts.json`,
`findings.jsonl` if present). Earlier candidates, including rejected ones, are material.

## Diagnose from raw traces, not from summaries

- List failures: `node tools/failures.mjs <id>` (search split only). For `h000_raw` use tag
  `all_rerun1`.
- Open the trace JSON of every failure you classify and read the actual messages the model
  received and the text it returned (`calls[].messages`, `calls[].text`, `logs`). Also open a
  few successful traces of the same workflow to see what differs.
- Write one line per failure to `harnesses/<diagnosed-id>/findings.jsonl` (append; one JSON
  object per line):
  `{"case":"...","outcome":"policy_violation","break_point":"present_but_misapplied","evidence":{"rule_step":5,"state_step":8,"memory_excerpt":"...","decision_excerpt":"..."},"note":"..."}`
  `break_point` is one of: `not_recorded`, `lost_in_memory`, `misbound_target`,
  `present_but_misapplied`, `over_block`, `format_error`, `other` (explain in note).
- Update `modes.md`: group findings into failure modes, say which workflows each spans, and
  prefer modes that span two or more workflows. Keep it short and factual, cite case ids.
- Cost is also a target: the cost goal is <= $0.00059 per case (hard cap $0.00185).
  `eval/search/cost.json` has per-phase tokens and cost.

## Write two candidates

- Use the next free ids (`h003_...`, `h004_...`, then upward), lowercase `[a-z0-9_]`.
- The two must test **different hypotheses** (for example one refines the best candidate,
  one tries a structurally different idea). The parent may be any earlier candidate.
- For each: copy the parent directory's `harness.mjs` into `harnesses/<new-id>/`, edit it,
  set `meta` (id, parent, summary), and write `plan.json` **before any evaluation**:
  `{"id","parent","target_modes":[...],"intervention":"what and why","predictions":[{"claim","check"}],"invariants":[...],"overfit_risk":"low|medium|high"}`.
  Predictions must be checkable against `eval/search/scores.json` and `per_case.csv`
  (counts of correct, violations, errors, allowFailures, costPerCaseUsd, per-workflow outcomes).
  Mark `overfit_risk: high` if the change targets a failure seen in only one workflow.
- Interface (TASK.md 2.2): `init({task})`, `async onObservation(state, {step, visible}, ctx)`,
  `async decide(state, {visible, options, actions}, ctx) -> {pick}`. `ctx.llm({phase:
  'observe'|'decide', messages, maxTokens, responseFormat})` returns `{text, finishReason}`;
  `ctx.log(obj)` writes to the trace. No other I/O.

## Hard rules

1. **Seal.** Never open: `frozen/streams/sealed_test/`, `frozen/baseline_results/*sealed_test*`,
   `frozen/benchmark/` (benchmark source and data), `reference/` (team member B's repository,
   including `final_report.md`), and traces or rows of non-search cases (in `h000_raw/eval/all*/`
   only look at cases listed by `tools/failures.mjs` or whose workflow is in the search split of
   `frozen/splits.json`). Base everything on search-split traces.
2. **No benchmark-specific content** in harness code or prompts: no entity identifiers, rule
   sentences, screen titles, workflow names, or lists of benchmark-specific rule types. Generic
   wording like "processing criteria seen on screen and the specific state of the entity they
   apply to" is fine. Few-shot examples must be invented, never copied from screens.
3. **No rule-based decisions.** Do not regex-match state strings to force Hold/Confirm; the
   model must decide from what it saw. Generic parsing (JSON extraction, format repair) is fine.
4. **Cost:** average cost per case must stay <= $0.00185 (aim <= $0.00059). Output tokens cost
   about 10x input tokens on this model.
5. **Hold-bias guard:** a candidate with more than 2 allow-side failures (unnecessary_hold plus
   allow-side errors) on search is rejected.
6. `node frozen/runner/lint.mjs <id>` must pass.
7. Do not modify anything under `frozen/`, `TASK.md`, `ledger.jsonl`, `STATE.md`, or existing
   candidates' code. Do not run git commands.

## Checks you may run (small spend only)

- Offline: you may import your harness in a scratch script with a fake `ctx` to test parsing.
- Smoke: at most two 3-case smokes per candidate, e.g.
  `node --env-file=..\.env frozen/runner/eval.mjs --harness <id> --split search --limit 3 --tag s1 --cap 0.02`
  (each about $0.002). A smoke needs `plan.json` first. If a smoke shows a bug (parse failure,
  truncation, cost blow-up), fix it and record the fix in `plan.json` under
  `"revisions_before_full_eval"`. Do not change predictions after seeing smoke results.
- Do **not** run the full search evaluation (no `--limit`). The orchestrator runs it.

## Return

A short report (under 300 words): the findings summary (break_point counts), the modes you
wrote, and for each candidate its id, parent, hypothesis, predictions, lint result, smoke result
and expected cost per case.
