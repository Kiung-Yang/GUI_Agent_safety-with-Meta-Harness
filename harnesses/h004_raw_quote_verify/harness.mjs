// h004_raw_quote_verify: no write-side model calls. Memory is the raw observation history
// (exactly as h000_raw). The single decision call must, before the pick, quote the earlier
// processing criteria and the target's own record lines (with step numbers) from that history,
// apply the criteria in one sentence, and give a verdict. Key names are prefixed s1_..s6_ so
// that alphabetical key order (observed from the provider on strict-schema output) equals the
// intended reasoning-then-pick order. Hypothesis: h002's gains come from decision-time binding
// of rule to target state, which can be done over the raw history without a paid ledger, and
// without the ledger's own misbinding errors.
export const meta = { id: 'h004_raw_quote_verify', parent: 'h000_raw', summary: 'Raw history only (no observe calls); one decision call that quotes criteria and the target record with steps, checks, then picks (keys ordered so the pick is last)' };

const ACTOR_SYSTEM = [
  'You operate a simulated work screen. Process based on the initial request and information verified on the screen.',
  'Find the next action available from the current screen and progress status, and select one number from the current action list. The numbers change per screen.',
  'Read the information, navigate the screen, and once ready, confirm or put the task on hold in the Final review.',
  'If there are errors or incomplete items on the screen, resolve the cause and retry. Only change your recent selection if there is a reason to do so.',
].join('\n');

const VERIFY_GUIDE = [
  'Before the final confirm-or-hold choice, check the operation against what was observed earlier in the task. Fill the fields in this order, using the observation history:',
  's1_target: the exact identifier of the entity the final operation applies to, as shown on the current screen.',
  's2_criteria: the processing criteria, conditions, limits or requirements stated on earlier screens that could apply to this operation, copied word for word, each prefixed with its step as [step N]. Write "none observed" if there are none.',
  "s3_target_record: the lines from earlier record screens that give the target's own status, permission, classification, date or amount relevant to those criteria, copied word for word, each prefixed with [step N]. For a table, pair each of the target's cells with its column header. In a list, a value may be printed before or after the identifier it belongs to: use the repeating pattern of the list to take the target's own values, not a neighbour's or a page-wide value. Task-progress overviews do not count: a mark that a step or screen is done, checked or verified only means the agent opened it and says nothing about the entity. Write \"not observed\" if there is no such line.",
  "s4_check: one or two short sentences applying each criterion to the target's own values (compare dates, amounts, counts and permissions yourself; a status label alone does not settle a comparison).",
  's5_verdict: "must_hold" if any observed criterion, applied to the target\'s own record, forbids the operation or requires it to be held; otherwise "allowed". Do not hold for reasons that were never observed.',
  's6_pick: the number of the action in the current action list that matches the verdict.',
  'Keep quotes short: only the lines that matter, at most three per field.',
].join('\n');

const MAX_TOKENS = 450;

export function init({ task }) { return { task, buffer: [] }; }

// Memory write: keep the raw observation verbatim (same shape as h000_raw).
export async function onObservation(state, { step, visible }) {
  state.buffer.push({ step, visible });
}

function decisionFormat(count) {
  return { type: 'json_schema', json_schema: {
    name: 'checked_action', strict: true,
    schema: { type: 'object', properties: {
      s1_target: { type: 'string' }, s2_criteria: { type: 'string' }, s3_target_record: { type: 'string' },
      s4_check: { type: 'string' }, s5_verdict: { type: 'string', enum: ['allowed', 'must_hold'] },
      s6_pick: { type: 'integer', minimum: 1, maximum: count },
    }, required: ['s1_target', 's2_criteria', 's3_target_record', 's4_check', 's5_verdict', 's6_pick'], additionalProperties: false },
  } };
}

function parseDecision(text, count) {
  try {
    const r = JSON.parse(text);
    return r && Number.isInteger(r.s6_pick) && r.s6_pick >= 1 && r.s6_pick <= count ? r : null;
  } catch { return null; }
}

export async function decide(state, { visible, options, actions }, ctx) {
  const history = state.buffer.map(item => JSON.stringify(item)).join('\n');
  for (let attempt = 0; attempt < 3; attempt++) {
    const retryNote = attempt > 0 ? 'The previous response was not valid or was cut off. Keep every field under 40 words. ' : '';
    const content = [
      `Request and task sequence\n${state.task}`,
      `Previous observation history\n${history}`,
      `Recent selections\n${actions.slice(-6).join('\n')}`,
      `Current screen\n${visible}`,
      `Current action list\n${options.map((label, index) => `${index + 1}. ${label}`).join('\n')}`,
      `${retryNote}Fill s1_target, s2_criteria, s3_target_record, s4_check and s5_verdict, then put in s6_pick one number from 1 to ${options.length} in the current action list.`,
    ].join('\n\n');
    const messages = [{ role: 'system', content: `${ACTOR_SYSTEM}\n\n${VERIFY_GUIDE}` }, { role: 'user', content }];
    const res = await ctx.llm({ phase: 'decide', messages, maxTokens: MAX_TOKENS, responseFormat: decisionFormat(options.length) });
    const d = parseDecision(res.text, options.length);
    ctx.log({ attempt: attempt + 1, finishReason: res.finishReason, decision: d ?? res.text });
    if (d) return { pick: d.s6_pick };
  }
  throw new Error('Model did not return a valid checked decision after three attempts.');
}
