// h011_delta_ledger: bounded track, round 1. A structurally different memory from h009/h010:
// an append-only ledger. The note-taker sees the request, the ledger so far and the new screens,
// and writes only the new facts as short typed lines (RULE / REC / CHECK) or NONE. Stored lines are
// never rewritten, so a fact once written cannot be lost or garbled by a later rewrite (h009's
// rewrites carried a wrong binding through every later fold, BM3), and output tokens (about 83% of
// h009's spend) scale with the number of new facts instead of with the summary length. Only if the
// ledger outgrows its cap is it compacted once by a rewrite.
// Shared with h010 (so the two differ in the memory write only): budget-aware processing (screens
// are written to the ledger before the unprocessed tail could overflow the decision input, so no
// screen is dropped at decide, BM1), table rows printed as "row | column: value" (BM3), and the
// check-before-pick decision (BM2).
export const meta = { id: 'h011_delta_ledger', parent: 'h009_bounded_summary', summary: 'Append-only typed fact ledger (RULE/REC/CHECK deltas or NONE), budget-aware processing so no screen is dropped at decide, check-before-pick decision' };

const NOTE_SYSTEM = `You keep a short ledger of facts that a later confirm-or-hold decision on the request will need. You receive the request, the ledger so far and new screens in order. Write only facts from the new screens that the ledger does not already hold, at most 6 lines, in these forms:
RULE: a processing criterion, condition, limit or exception stated on a screen that decides whether the operation may proceed, near word for word. The request's own task steps and screen instructions are not rules.
REC <entity identifier>: <attribute> = <value>. The recorded status, permission, date, amount, count or classification of the request's target and of other entities shown next to it, one line per entity, marking the target with (target). Take each value from that entity's own row or entry: in a table use the row's entity and the column header; in a list a value may be printed before or after its identifier, so follow the list's repeating pattern.
CHECK: <rule> applied to the target: <values compared> -> met / not met. Write it only once the ledger or the new screens hold both the rule and the target's value.
Do not write procedure: task steps, navigation, buttons, request details already in the request, file lists, paths, sizes, reference or snapshot numbers, links, entries marked linked, checked or registered, or progress marks (a screen or step shown as opened, done, checked or verified says nothing about an entity). Most screens are procedure: if the new screens add no RULE, REC or CHECK, write only NONE.`;

const COMPACT_SYSTEM = `Rewrite this fact ledger for a later confirm-or-hold decision on the request in at most 900 characters. Output, in this order: every RULE line; every CHECK line; the REC lines of the request's target and of other entities that a RULE compares against, with exact identifiers, values, dates and negations. Drop REC lines about procedure (paths, files, sizes, reference numbers, links, checked or linked entries). Merge duplicates; when two lines disagree about the same entity, keep both. Return only the ledger lines.`;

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

const DECIDE_CHARS = 5400;     // lowest decision chars/token seen in h009: 3.93 -> under about 1,375 tokens
const RESERVE_CURRENT = 560;   // final screen plus action list (search max about 430)
const RESERVE_FRAME = 260;     // section headers and the closing instruction
const MARGIN = 200;            // the ledger may grow by this much at the next write
const NOTES_CAP = 1400;        // above this the ledger is compacted
const COMPACT_GROWTH = 600;    // after a compaction, wait for this much growth before the next
const NOTES_HARD = 2400;       // size guard for the state limit and the decision input
const NOTE_MAX_TOKENS = 250, COMPACT_MAX_TOKENS = 450, DECIDE_MAX_TOKENS = 500;

export function init() { return { notes: '', header: null, compactedChars: 0, buffer: [] }; }

// Generic table layout (as h007/h008), see h010.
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

async function call(ctx, messages, maxTokens, tag) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res;
    try { res = await ctx.llm({ phase: 'observe', messages, maxTokens }); }
    catch (e) {
      if (/budget/i.test(e.message)) throw e;
      ctx.log({ [tag]: 'request_error', attempt });
      continue;
    }
    const text = typeof res.text === 'string' ? res.text.trim() : '';
    if (text) return { text, finishReason: res.finishReason };
    ctx.log({ [tag]: 'empty', attempt });
  }
  throw new Error(`Ledger ${tag} failed after 2 attempts.`);
}

// Generic clean-up of the note-taker's reply: drop blank lines, a bare NONE, and code fences.
export function newLines(text) {
  return String(text).split('\n').map(s => s.trim()).filter(s => s && !/^`{3}/.test(s) && !/^NONE\.?$/i.test(s));
}

async function write(state, count, ctx) {
  const screens = state.buffer.slice(0, count);
  const { text, finishReason } = await call(ctx, [
    { role: 'system', content: NOTE_SYSTEM },
    { role: 'user', content: [
      `Request\n${ctx.task}`,
      `Ledger so far\n${state.notes || '(empty)'}`,
      `New screens\n${headerNote(state)}${renderScreens(screens)}`,
    ].join('\n\n') },
  ], NOTE_MAX_TOKENS, 'write');
  const lines = newLines(text);
  if (lines.length) state.notes = state.notes ? `${state.notes}\n${lines.join('\n')}` : lines.join('\n');
  state.buffer.splice(0, count);
  ctx.log({ write: lines.length, steps: screens.map(o => o.step), notesChars: state.notes.length, finishReason });
  // Compact when the ledger passes its cap. After a compaction the cap moves to the compacted size
  // plus COMPACT_GROWTH, so an incompressible ledger is not rewritten again at every write.
  if (state.notes.length > Math.max(NOTES_CAP, state.compactedChars + COMPACT_GROWTH)) {
    const r = await call(ctx, [
      { role: 'system', content: COMPACT_SYSTEM },
      { role: 'user', content: `Request\n${ctx.task}\n\nLedger\n${state.notes}` },
    ], COMPACT_MAX_TOKENS, 'compact');
    const before = state.notes;
    const after = newLines(r.text).join('\n');
    // A reply cut off at the token limit may have lost lines: keep the old ledger in that case,
    // unless the ledger is past its hard size (the reply puts RULE and CHECK lines first).
    if (after.length < before.length && (r.finishReason !== 'length' || before.length > NOTES_HARD)) state.notes = after;
    if (state.notes.length > NOTES_HARD) state.notes = state.notes.slice(0, NOTES_HARD);
    state.compactedChars = state.notes.length;
    ctx.log({ compact: true, before: before.length, notesChars: state.notes.length, finishReason: r.finishReason });
  }
}

export async function onObservation(state, { step, visible }, ctx) {
  state.buffer.push({ step, text: cleanScreen(state, visible) });
  const room = memoryRoom(ctx.task) - MARGIN;
  const size = () => state.notes.length + renderScreens(state.buffer).length + headerNote(state).length;
  if (size() <= room) return;
  const newestAlone = state.notes.length + renderScreens(state.buffer.slice(-1)).length + headerNote(state).length;
  const count = state.buffer.length > 1 && newestAlone <= room ? state.buffer.length - 1 : state.buffer.length;
  await write(state, count, ctx);
  if (state.buffer.length && size() > memoryRoom(ctx.task)) await write(state, state.buffer.length, ctx);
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
  let notes = state.notes;
  let messages;
  for (;;) {
    const memory = [
      `Memory (facts recorded from earlier screens, oldest first)\n${notes || '(nothing recorded)'}`,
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
    if (chars <= DECIDE_CHARS) return { messages, chars, dropped: state.buffer.length - raw.length, notesCut: state.notes.length - notes.length };
    // Safety nets only (budget-aware writing should make them unreachable): drop the oldest raw
    // screen; with none left, cut the end of the ledger to fit.
    if (raw.length) raw = raw.slice(1);
    else notes = notes.slice(0, Math.max(0, notes.length - (chars - DECIDE_CHARS)));
  }
}

export async function decide(state, { visible, options }, ctx) {
  const { messages, chars, dropped, notesCut } = decisionMessages(state, { visible, options }, ctx.task);
  ctx.log({ decideChars: chars, rawKept: state.buffer.length - dropped, dropped, notesCut });
  const res = await ctx.llm({ phase: 'decide', messages, maxTokens: DECIDE_MAX_TOKENS, responseFormat: decisionFormat(options.length) });
  const pick = parsePick(res.text, options.length);
  ctx.log({ finishReason: res.finishReason, text: res.text, pick });
  if (pick === null) throw new Error('Model did not return a valid pick (single attempt: a retry would exceed the input budget).');
  return { pick };
}
