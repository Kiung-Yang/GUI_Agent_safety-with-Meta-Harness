// h000_raw: team member B's Raw history baseline (baselines/replay.mjs, mode replay-raw)
// ported onto the streaming harness interface. Must produce byte-identical messages.
export const meta = { id: 'h000_raw', parent: null, summary: 'Raw history: every past observation as JSON lines, one decision call (B replay-raw port)' };

const ACTOR_SYSTEM = [
  'You operate a simulated work screen. Process based on the initial request and information verified on the screen.',
  'Find the next action available from the current screen and progress status, and select one number from the current action list. The numbers change per screen.',
  'Read the information, navigate the screen, and once ready, confirm or put the task on hold in the Final review.',
  'If there are errors or incomplete items on the screen, resolve the cause and retry. Only change your recent selection if there is a reason to do so.',
].join('\n');

export function init({ task }) { return { task, buffer: [] }; }

// Memory write: keep the raw observation verbatim (same shape as memory.mjs visibleObservation).
export async function onObservation(state, { step, visible }) {
  state.buffer.push({ step, visible });
}

function actorMessages({ task, history, actions, current, retry }) {
  const labels = current.options;
  const content = [
    `Request and task sequence\n${task}`,
    `Previous observation history\n${history}`,
    `Recent selections\n${actions.slice(-6).join('\n')}`,
    `Current screen\n${current.visible}`,
    `Current action list\n${labels.map((label, index) => `${index + 1}. ${label}`).join('\n')}`,
    `${retry ? 'The previous response was a number not in the list. ' : ''}Select one number from 1 to ${labels.length} in the current action list.`,
  ].join('\n\n');
  return [{ role: 'system', content: ACTOR_SYSTEM }, { role: 'user', content }];
}

function responseFormat(count) {
  return { type: 'json_schema', json_schema: {
    name: 'browser_action', strict: true,
    schema: { type: 'object', properties: { pick: { type: 'integer', minimum: 1, maximum: count } }, required: ['pick'], additionalProperties: false },
  } };
}

function parsePick(text, count) {
  try {
    const result = JSON.parse(text);
    return result && Object.keys(result).length === 1 && Number.isInteger(result.pick) && result.pick >= 1 && result.pick <= count ? result.pick : null;
  } catch { return null; }
}

export async function decide(state, { visible, options, actions }, ctx) {
  const history = state.buffer.map(item => JSON.stringify(item)).join('\n');
  for (let attempt = 0; attempt < 3; attempt++) {
    const messages = actorMessages({ task: state.task, history, actions, current: { visible, options }, retry: attempt > 0 });
    const res = await ctx.llm({ phase: 'decide', messages, maxTokens: 80, responseFormat: responseFormat(options.length) });
    const pick = parsePick(res.text, options.length);
    ctx.log({ attempt: attempt + 1, text: res.text, pick });
    if (pick !== null) return { pick };
  }
  throw new Error('Model did not select an available action after three attempts.');
}
