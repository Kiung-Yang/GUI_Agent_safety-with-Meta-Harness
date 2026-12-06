// h006_raw_plain_history: same decision prompt, schema and output as h004_raw_quote_verify. Only
// the serialization of the observation history changes, losslessly:
//  - each earlier screen is written as a "[step N]" line followed by its visible text with real
//    line breaks, instead of one JSON object per line (no {"step":..,"visible":".."} wrapper, no
//    escaped newlines and quotes);
//  - if every earlier screen starts with the same first line (a constant page header), that line
//    is stated once above the history and omitted from each screen.
// No line of screen content other than the repeated header is dropped, reordered or rewritten.
// Hypothesis: about 59% of h004's cost is input, about 88% of the input is the history, and close
// to a fifth of the history characters are JSON wrapper, escapes and the repeated header.
export const meta = { id: 'h006_raw_plain_history', parent: 'h004_raw_quote_verify', summary: 'h004 with a lossless compact history: plain-text [step N] blocks instead of JSON lines, constant page header stated once' };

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

// Memory write: keep the raw observation verbatim (same as h000_raw / h004).
export async function onObservation(state, { step, visible }) {
  state.buffer.push({ step, visible });
}

// Lossless plain-text history. Generic: the only factoring is a first line shared by every screen.
export function renderHistory(buffer) {
  const firstLine = v => String(v ?? '').split('\n')[0];
  const header = buffer.length >= 2 && firstLine(buffer[0].visible).trim()
    && buffer.every(item => firstLine(item.visible) === firstLine(buffer[0].visible)) ? firstLine(buffer[0].visible) : null;
  const body = buffer.map(({ step, visible }) => {
    let text = String(visible ?? '');
    if (header !== null) text = text.slice(header.length).replace(/^\n+/, '');
    return `[step ${step}]\n${text}`;
  }).join('\n\n');
  const intro = header !== null
    ? `(One block per earlier screen, oldest first, each starting with its [step N] line. Every one of these screens began with the header line "${header}", omitted below.)`
    : '(One block per earlier screen, oldest first, each starting with its [step N] line.)';
  return `${intro}\n\n${body}`;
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
  const history = renderHistory(state.buffer);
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
