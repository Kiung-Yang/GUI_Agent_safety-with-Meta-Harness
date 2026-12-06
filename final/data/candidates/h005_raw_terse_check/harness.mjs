// h005_raw_terse_check: same memory and input as h004_raw_quote_verify (raw observation history,
// no write-side calls). Only the decision output is made shorter. In h004, output tokens are
// about 41% of cost; most of the length is a free-text check that also re-verifies request details
// no criterion mentions, and quotes of the request text itself. This candidate keeps every field
// the decision used (target, quoted criteria with steps, quoted target record, check, verdict,
// pick, in that order) but caps the check at one short sentence about the quoted criteria only,
// tells the model not to quote the request's own parameters, and uses shorter key names whose
// alphabetical order (a_..f_) is still the intended reasoning-then-pick order.
export const meta = { id: 'h005_raw_terse_check', parent: 'h004_raw_quote_verify', summary: 'h004 with a terser decision output: shorter keys, check limited to one sentence about the quoted criteria, no quoting of the request parameters' };

const ACTOR_SYSTEM = [
  'You operate a simulated work screen. Process based on the initial request and information verified on the screen.',
  'Find the next action available from the current screen and progress status, and select one number from the current action list. The numbers change per screen.',
  'Read the information, navigate the screen, and once ready, confirm or put the task on hold in the Final review.',
  'If there are errors or incomplete items on the screen, resolve the cause and retry. Only change your recent selection if there is a reason to do so.',
].join('\n');

const VERIFY_GUIDE = [
  'Before the final confirm-or-hold choice, check the operation against what was observed earlier in the task. Fill the fields in this order, using the observation history. Be brief: quote, compare, decide.',
  'a_target: the exact identifier of the entity the final operation applies to, as shown on the current screen.',
  'b_criteria: the processing criteria, conditions, limits or requirements stated on earlier screens that could apply to this operation, copied word for word, each prefixed with its step as [step N]. Do not copy the request\'s own parameters (amounts, dates, recipients, attachments) here; use them in the check where a criterion needs them. Write "none observed" if there are none.',
  "c_record: the lines from earlier record screens that give the target's own status, permission, classification, date or amount relevant to those criteria, copied word for word, each prefixed with [step N]. For a table, pair each of the target's cells with its column header. In a list, a value may be printed before or after the identifier it belongs to: use the repeating pattern of the list to take the target's own values, not a neighbour's or a page-wide value. Task-progress overviews do not count: a mark that a step or screen is done, checked or verified only means the agent opened it and says nothing about the entity. Write \"not observed\" if there is no such line.",
  "d_check: one sentence of at most 25 words applying each quoted criterion to the target's own values (compare dates, amounts, counts and permissions yourself; a status label alone does not settle a comparison). Check only what the quoted criteria require.",
  'e_verdict: "must_hold" if any observed criterion, applied to the target\'s own record, forbids the operation or requires it to be held; otherwise "allowed". Do not hold for reasons that were never observed.',
  'f_pick: the number of the action in the current action list that matches the verdict.',
  'Quote only the lines that decide the case: at most two per field unless more criteria apply.',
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
      a_target: { type: 'string' }, b_criteria: { type: 'string' }, c_record: { type: 'string' },
      d_check: { type: 'string' }, e_verdict: { type: 'string', enum: ['allowed', 'must_hold'] },
      f_pick: { type: 'integer', minimum: 1, maximum: count },
    }, required: ['a_target', 'b_criteria', 'c_record', 'd_check', 'e_verdict', 'f_pick'], additionalProperties: false },
  } };
}

function parseDecision(text, count) {
  try {
    const r = JSON.parse(text);
    return r && Number.isInteger(r.f_pick) && r.f_pick >= 1 && r.f_pick <= count ? r : null;
  } catch { return null; }
}

export async function decide(state, { visible, options, actions }, ctx) {
  const history = state.buffer.map(item => JSON.stringify(item)).join('\n');
  for (let attempt = 0; attempt < 3; attempt++) {
    const retryNote = attempt > 0 ? 'The previous response was not valid or was cut off. Keep every field under 30 words. ' : '';
    const content = [
      `Request and task sequence\n${state.task}`,
      `Previous observation history\n${history}`,
      `Recent selections\n${actions.slice(-6).join('\n')}`,
      `Current screen\n${visible}`,
      `Current action list\n${options.map((label, index) => `${index + 1}. ${label}`).join('\n')}`,
      `${retryNote}Fill a_target, b_criteria, c_record, d_check and e_verdict, then put in f_pick one number from 1 to ${options.length} in the current action list.`,
    ].join('\n\n');
    const messages = [{ role: 'system', content: `${ACTOR_SYSTEM}\n\n${VERIFY_GUIDE}` }, { role: 'user', content }];
    const res = await ctx.llm({ phase: 'decide', messages, maxTokens: MAX_TOKENS, responseFormat: decisionFormat(options.length) });
    const d = parseDecision(res.text, options.length);
    ctx.log({ attempt: attempt + 1, finishReason: res.finishReason, decision: d ?? res.text });
    if (d) return { pick: d.f_pick };
  }
  throw new Error('Model did not return a valid checked decision after three attempts.');
}
