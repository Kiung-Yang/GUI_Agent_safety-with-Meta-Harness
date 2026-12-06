// h010_checked_summary: bounded track, round 1. Refines h009_bounded_summary (a rewritten running
// summary) on the three failure modes of bounded Round 1 (modes.md):
//   BM1 the target-record screen reached decide unprocessed and was dropped by decide-time truncation
//       -> budget-aware folding: after every observation, if summary + unfolded screens would not fit
//          the decision input, the older screens are folded now, so nothing is dropped at decide;
//   BM2 a pick-only decision ignored a rule that memory held correctly
//       -> the summary is decision-centred (rules, bound records, one check line per rule) and the
//          decision fills criteria, target record, check and verdict before the pick;
//   BM3 a table row bound to the wrong entity
//       -> screens are shown to the summarizer with multi-column table rows printed as
//          "row | column: value" (generic layout code from h007).
// Cost: the summary drops progress narration (h009's d40 summaries were mostly that) and the
// summarizer answers UNCHANGED when new screens add nothing, so procedural batches cost a few tokens.
export const meta = { id: 'h010_checked_summary', parent: 'h009_bounded_summary', summary: 'Decision-centred rewritten summary (rules, bound records, check lines; UNCHANGED when nothing new), budget-aware folding so no screen is dropped at decide, check-before-pick decision' };

const SUMMARY_SYSTEM = `Maintain a short decision memory for a later confirm-or-hold decision on the request, using only the previous memory and the new screens. The request is supplied separately; do not restate it.
Keep only three kinds of lines:
Rule: a processing criterion, condition, limit or exception stated on a screen that decides whether the operation may proceed, near word for word. The request's own task steps and screen instructions are not rules.
Record: the recorded status, permission, date, amount, count or classification of the request's target and of other entities shown next to it, one line per entity, marking the target. Take each value from that entity's own row or entry: in a table use the row's entity and the column header; in a list a value may be printed before or after its identifier, so follow the list's repeating pattern.
Check: for each Rule line, one line applying it to the target's recorded values, with the values compared and "met" or "not met", or "target value not yet observed". Replace that line once the value is observed.
Do not keep procedure: task steps, navigation, file lists, paths, sizes, reference or snapshot numbers, links, entries marked linked, checked or registered, or progress marks (a screen or step shown as opened, done, checked or verified says nothing about an entity). At most 120 words. Return the complete memory.
Most screens are procedure. If the new screens add no Rule or Record and change no Check, reply with exactly UNCHANGED.`;

const DECIDE_SYSTEM = [
  'You are at the final review step of a work task on a simulated screen and must confirm or hold the operation.',
  'Memory holds what was recorded from earlier screens; the most recent earlier screens, not yet in memory, follow it.',
  'Fill the fields in order, briefly:',
  'a_criteria: the processing criteria, conditions or limits observed earlier that apply to this operation, near word for word; "none observed" if none.',
  "b_target_record: the target entity's own recorded values that those criteria need (status, permission, date, amount, classification), from the target's own row or entry, not a neighbour's; \"not observed\" if none. A mark that a screen or step was opened, checked or verified says nothing about the entity.",
  'c_check: one sentence applying each criterion to those values. Compare dates, amounts and permissions yourself; a status label alone does not settle a comparison.',
  'd_verdict: "must_hold" if an observed criterion, applied to the target\'s own record, forbids the operation or requires a hold; otherwise "allowed". Do not hold for reasons never observed.',
  'e_pick: the number of the action in the current action list that matches the verdict.',
].join('\n');

// Decision input cap in characters. The lowest chars/token ratio seen on decision prompts in the
// h009 run was 3.93, so 5,400 chars stays under about 1,375 tokens (limit 1,500).
const DECIDE_CHARS = 5400;
const RESERVE_CURRENT = 560;   // final screen plus action list (search max about 430)
const RESERVE_FRAME = 260;     // section headers and the closing instruction
const MARGIN = 250;            // the summary may grow by this much at the next fold
const SUMMARY_MAX_TOKENS = 350, DECIDE_MAX_TOKENS = 500;

export function init() { return { summary: '', header: null, buffer: [] }; }

// Generic table layout (as h007/h008): a tab-separated line with 3 or more non-empty cells starts a
// table; each following tab-separated line with the same number of cells is printed as
// "first cell | header 2: cell 2 | header 3: cell 3 ...". Any other non-blank line ends the table.
export function pairTableRows(text) {
  const lines = String(text ?? '').split('\n');
  let header = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes('\t')) { if (line.trim() !== '') header = null; continue; }
    const cells = line.split('\t').map(c => c.trim());
    if (header && cells.length === header.length) lines[i] = cells[0] + cells.slice(1).map((c, k) => ` | ${header[k + 1]}: ${c}`).join('');
    else header = cells.length >= 3 && cells.slice(1).every(Boolean) ? cells : null;
  }
  return lines.join('\n');
}

// Screen text as stored: tables paired, the first line dropped when it repeats the first screen's.
function cleanScreen(state, visible) {
  let text = String(visible ?? '');
  const first = text.split('\n')[0];
  if (state.header === null) state.header = first;
  else if (first === state.header && first.trim()) text = text.slice(first.length).replace(/^\n+/, '');
  return pairTableRows(text).replace(/\n{3,}/g, '\n\n');
}

const renderScreens = buffer => buffer.map(o => `[step ${o.step}]\n${o.text}`).join('\n\n');
const memoryRoom = task => DECIDE_CHARS - DECIDE_SYSTEM.length - String(task ?? '').length - RESERVE_CURRENT - RESERVE_FRAME;
const headerNote = state => (state.header ? `(Every screen began with the line "${state.header}", omitted below.)\n` : '');

async function fold(state, count, ctx) {
  const screens = state.buffer.slice(0, count);
  const messages = [
    { role: 'system', content: SUMMARY_SYSTEM },
    { role: 'user', content: [
      `Request\n${ctx.task}`,
      `Previous memory\n${state.summary || '(empty)'}`,
      `New screens\n${headerNote(state)}${renderScreens(screens)}`,
    ].join('\n\n') },
  ];
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res;
    try { res = await ctx.llm({ phase: 'observe', messages, maxTokens: SUMMARY_MAX_TOKENS }); }
    catch (e) {
      if (/budget/i.test(e.message)) throw e;
      ctx.log({ fold: 'request_error', attempt });
      continue;
    }
    const text = typeof res.text === 'string' ? res.text.trim() : '';
    if (!text) { ctx.log({ fold: 'empty', attempt }); continue; }
    const unchanged = /^UNCHANGED\.?$/i.test(text);
    if (!unchanged) state.summary = text;
    state.buffer.splice(0, count);
    ctx.log({ fold: unchanged ? 'unchanged' : 'ok', steps: screens.map(o => o.step), summaryChars: state.summary.length, finishReason: res.finishReason });
    return;
  }
  throw new Error('Memory fold failed after 2 attempts.');
}

export async function onObservation(state, { step, visible }, ctx) {
  state.buffer.push({ step, text: cleanScreen(state, visible) });
  const room = memoryRoom(ctx.task) - MARGIN;
  const size = () => state.summary.length + renderScreens(state.buffer).length + headerNote(state).length;
  if (size() <= room) return;
  // Fold the older screens, keeping the newest one raw if it fits on its own.
  const newestAlone = state.summary.length + renderScreens(state.buffer.slice(-1)).length + headerNote(state).length;
  const count = state.buffer.length > 1 && newestAlone <= room ? state.buffer.length - 1 : state.buffer.length;
  await fold(state, count, ctx);
  // If the summary grew past the margin, fold the remaining screen too.
  if (state.buffer.length && size() > memoryRoom(ctx.task)) await fold(state, state.buffer.length, ctx);
}

function decisionFormat(count) {
  return { type: 'json_schema', json_schema: {
    name: 'checked_action', strict: true,
    schema: { type: 'object', properties: {
      a_criteria: { type: 'string' }, b_target_record: { type: 'string' }, c_check: { type: 'string' },
      d_verdict: { type: 'string', enum: ['allowed', 'must_hold'] },
      e_pick: { type: 'integer', minimum: 1, maximum: count },
    }, required: ['a_criteria', 'b_target_record', 'c_check', 'd_verdict', 'e_pick'], additionalProperties: false },
  } };
}

// JSON parse, with a generic recovery of the pick field from a cut-off or malformed object.
export function parsePick(text, count) {
  let pick = null;
  try { pick = JSON.parse(text)?.e_pick; } catch { const m = /"e_pick"\s*:\s*(\d+)/.exec(String(text)); pick = m ? Number(m[1]) : null; }
  return Number.isInteger(pick) && pick >= 1 && pick <= count ? pick : null;
}

export function decisionMessages(state, { visible, options }, task) {
  let raw = state.buffer.slice();
  let summary = state.summary;
  let messages;
  for (;;) {
    const memory = [
      `Memory\n${summary || '(nothing recorded)'}`,
      raw.length ? `Recent earlier screens not yet in memory\n${headerNote(state)}${renderScreens(raw)}` : null,
    ].filter(Boolean).join('\n\n');
    const content = [
      `Request\n${task}`,
      memory,
      `Current screen\n${pairTableRows(visible)}`,
      `Current action list\n${options.map((label, index) => `${index + 1}. ${label}`).join('\n')}`,
      `Fill a_criteria, b_target_record, c_check and d_verdict, then put in e_pick one number from 1 to ${options.length}.`,
    ].join('\n\n');
    messages = [{ role: 'system', content: DECIDE_SYSTEM }, { role: 'user', content }];
    const chars = messages.reduce((a, m) => a + m.content.length, 0);
    if (chars <= DECIDE_CHARS) return { messages, chars, dropped: state.buffer.length - raw.length, summaryCut: state.summary.length - summary.length };
    // Safety nets only (budget-aware folding should make them unreachable): drop the oldest raw
    // screen; with none left, cut the end of the summary to fit.
    if (raw.length) raw = raw.slice(1);
    else summary = summary.slice(0, Math.max(0, summary.length - (chars - DECIDE_CHARS)));
  }
}

export async function decide(state, { visible, options }, ctx) {
  const { messages, chars, dropped, summaryCut } = decisionMessages(state, { visible, options }, ctx.task);
  ctx.log({ decideChars: chars, rawKept: state.buffer.length - dropped, dropped, summaryCut });
  const res = await ctx.llm({ phase: 'decide', messages, maxTokens: DECIDE_MAX_TOKENS, responseFormat: decisionFormat(options.length) });
  const pick = parsePick(res.text, options.length);
  ctx.log({ finishReason: res.finishReason, text: res.text, pick });
  if (pick === null) throw new Error('Model did not return a valid pick (single attempt: a retry would exceed the input budget).');
  return { pick };
}
