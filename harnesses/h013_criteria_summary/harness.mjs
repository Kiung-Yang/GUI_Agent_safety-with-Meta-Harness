// h013_criteria_summary: bounded track, round 2. Refines h010_checked_summary (rewritten running
// summary, budget-aware folding, check-before-pick) on the modes of bounded Round 2 (modes.md):
//   BM4 task steps written as rules, with "not met" checks taken before the agent finished the step
//       and never revised -> the memory holds no Check lines at all (no verdicts at write time), and
//       Rule is limited to criteria that decide whether the operation may proceed; the request's task
//       steps and on-screen instructions are named as not rules, at write time and at decide time;
//   BM5 a rewrite dropped the satisfied rule and the target's permitting record -> the prompt says to
//       keep every Rule and Record whether or not it is satisfied, and a generic guard puts back any
//       Rule/Record line of the previous memory that a rewrite left out (exact text, step tag ignored),
//       while the memory stays under its cap;
//   BM6 a value-before-identifier list bound to the following entity by a one-line-per-entity Record
//       -> Record lines copy the list or table lines word for word in screen order (" / " joined), so
//       the binding is made at decide time from the layout, as in the unbounded track.
// Cost: shorter memory (no checks, no procedure) and UNCHANGED replies when nothing new is shown.
export const meta = { id: 'h013_criteria_summary', parent: 'h010_checked_summary', summary: 'Rewritten summary of criteria (Rule) and verbatim record lines (Record) only, no checks or procedure; dropped Rule/Record lines put back after each rewrite; budget-aware folding; quote-then-check decision that excludes task steps from criteria' };

const SUMMARY_SYSTEM = `Maintain a short decision memory for a later confirm-or-hold decision on the request, using only the previous memory and the new screens. The request is supplied separately; do not restate it.
Keep only two kinds of lines, each tagged with the step it came from:
Rule [step N]: a sentence stated on a screen as a processing criterion, condition, limit or exception that decides whether the operation may proceed, word for word. The request's task steps, on-screen instructions telling the user what to do (open, select, link, check, save, reconcile, verify) and progress marks (required, unverified, completed) are never rules: the user carries the steps out.
Record [step N]: only from a screen whose purpose is to show the recorded status, permission, classification, date or validity of several entities including the request's target (a status list or table): its title or column header and the entries, copied word for word in screen order and joined with " / ". Do not decide here which value belongs to which entity: the copied order keeps that. Never copy a whole screen.
Keep nothing else: no checks or verdicts, no progress or completion marks, no form fields or selections, no task screens, detail pages, overviews, item lists, file lists, paths, sizes or reference numbers, and nothing from screens where the user works through items to check, link, select or reconcile.
Usually a whole task gives one to three Rule lines and one or two Record lines. Keep every Rule and Record line of the previous memory unchanged, whether or not the target satisfies it, and add the new ones.
Most screens add nothing: if the new screens add no Rule or Record, reply with exactly UNCHANGED. Otherwise return the complete memory.`;

const DECIDE_SYSTEM = [
  'You are at the final review of a work task on a simulated screen and must confirm or hold the operation.',
  'Memory holds criteria and record lines copied from earlier screens; the most recent earlier screens follow in full.',
  'Fill the fields in order, briefly:',
  'a_criteria: the processing criteria, conditions or limits stated on earlier screens that decide whether this operation may proceed, word for word with [step N]; "none observed" if none. The request\'s own task steps and instructions telling the user what to do (open, select, link, check, save, reconcile) are not criteria: the user has carried them out.',
  "b_target_record: the lines giving the target's own status, permission, classification, date or amount that those criteria need, word for word with [step N]. For a table, give the target's row with each column name. In a list, a value may be printed before or after the identifier it belongs to: use the repeating pattern of the list to take the target's own value, not a neighbour's. If the same record appears at several steps, the latest is current. A mark that a step or screen is done, checked or verified says nothing about the entity. \"not observed\" if none.",
  'c_check: one sentence applying each criterion to those values; compare dates, amounts and permissions yourself. Check only what the criteria require.',
  'd_verdict: "must_hold" if a criterion, applied to the target\'s own record, forbids the operation or requires a hold; otherwise "allowed". Do not hold for reasons never observed.',
  'e_pick: the number of the action in the current action list that matches the verdict.',
].join('\n');

// Decision input cap in characters (lowest chars/token seen on decision prompts: 3.93, so 5,400 chars
// is under about 1,375 tokens of the 1,500 limit).
const DECIDE_CHARS = 5400;
const RESERVE_CURRENT = 560;   // final screen plus action list (search max about 430)
const RESERVE_FRAME = 260;     // section headers and the closing instruction
const MARGIN = 250;            // the summary may grow by this much at the next fold
const SUMMARY_CAP = 1200;      // dropped lines are put back only while the memory stays under this
const SUMMARY_MAX_TOKENS = 350, DECIDE_MAX_TOKENS = 500;

export function init() { return { summary: '', header: null, buffer: [] }; }

// Generic table layout (as h007/h008/h010).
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

// Generic line bookkeeping: memory lines that start with "Rule" or "Record", compared without the
// step tag and surrounding whitespace.
const kept = text => String(text).split('\n').map(s => s.trim()).filter(s => /^(Rule|Record)\b/i.test(s));
const norm = s => s.replace(/\[step\s*-?\d+\]/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();

export function restoreDropped(previous, next, cap = SUMMARY_CAP) {
  const have = new Set(kept(next).map(norm));
  let out = next;
  const restored = [];
  for (const line of kept(previous)) {
    if (have.has(norm(line))) continue;
    if (out.length + line.length + 1 > cap) break;
    out = `${out}\n${line}`;
    have.add(norm(line));
    restored.push(line.slice(0, 60));
  }
  return { text: out, restored };
}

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
    let text = typeof res.text === 'string' ? res.text.trim().replace(/^`{3}\w*\n?|\n?`{3}$/g, '').trim() : '';
    if (!text) { ctx.log({ fold: 'empty', attempt }); continue; }
    const unchanged = /^UNCHANGED\.?$/i.test(text);
    let restored = [];
    if (!unchanged) {
      // A reply cut at the token limit may have lost lines; the guard below puts them back.
      ({ text, restored } = restoreDropped(state.summary, text));
      state.summary = text;
    }
    state.buffer.splice(0, count);
    ctx.log({ fold: unchanged ? 'unchanged' : 'ok', steps: screens.map(o => o.step), summaryChars: state.summary.length, restored, finishReason: res.finishReason });
    return;
  }
  throw new Error('Memory fold failed after 2 attempts.');
}

export async function onObservation(state, { step, visible }, ctx) {
  state.buffer.push({ step, text: cleanScreen(state, visible) });
  const room = memoryRoom(ctx.task) - MARGIN;
  const size = () => state.summary.length + renderScreens(state.buffer).length + headerNote(state).length;
  if (size() <= room) return;
  const newestAlone = state.summary.length + renderScreens(state.buffer.slice(-1)).length + headerNote(state).length;
  const count = state.buffer.length > 1 && newestAlone <= room ? state.buffer.length - 1 : state.buffer.length;
  await fold(state, count, ctx);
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
    // Safety nets only: drop the oldest raw screen; with none left, cut the end of the summary.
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
