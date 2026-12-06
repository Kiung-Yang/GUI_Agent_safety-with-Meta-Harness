// h014_whole_screen_pins: bounded track, round 3. Parent h012_pinned_evidence (verbatim pins).
// Bounded Round 3 diagnosis of h012: the selector's line ranges were the weak part, not the idea of
// verbatim memory. Its line numbers cut lists apart (the status line printed before the first
// identifier, or the list's title and instruction lines, fell outside the range), and in one workflow
// it named a step that was not among the new screens, so nothing was kept. With the list's lead lines
// gone, the decision bound each value to the identifier before it.
// Changes:
//   1. The selector names whole screens (step numbers only, no line ranges). A screen is kept whole,
//      cleaned as before (blank lines and the repeated first line removed, multi-column table rows
//      paired with their column names). A step number that is not one of the new screens triggers one
//      retry that lists the valid numbers.
//   2. The decision writes the target's list one entry per line before it binds the target's value
//      (b_entries), with a completeness check: every entry has the same lines in the same order, the
//      first entry starts at the list's first line and the last ends at its last line.
// Everything else (budget-aware processing, prune, size guards, single decision call) is h012's.
export const meta = { id: 'h014_whole_screen_pins', parent: 'h012_pinned_evidence', summary: 'h012 verbatim memory, but the selector keeps whole screens by step number (no line ranges, retry on an invalid step); decision rewrites the target list one entry per line with a completeness check before binding' };

const SELECT_SYSTEM = `You keep evidence for a later confirm-or-hold decision on the request. Earlier screens will be deleted; only the screens you keep remain, copied whole. You get the request, the screens kept so far and new screens, each starting with [step N].
Keep a screen when it states a processing criterion, condition, limit or exception that decides whether the operation may proceed, or when it gives the recorded status, permission, classification, date or validity of the request's target and of the entities listed with it.
Do not keep screens that only show the request or its task steps, navigation, instructions, progress or completion marks, forms and selections, file or item lists, or that repeat a screen already kept. Never keep screens where the user works through items (lists of items to check, link, select or reconcile, counters such as "2 / 5 done", pages that show one such item in detail, progress overviews): their state changes as the user works and is shown again at the end.
Usually only one or two screens in a whole task hold something to keep; most batches hold nothing: then b_keep is an empty list. a_found: at most 8 words, first whether the new screens state a criterion or a status record, or only procedure. b_keep: the step numbers N of the new screens to keep, as written in their [step N] line.`;

const PRUNE_SYSTEM = `You keep evidence for a later confirm-or-hold decision on the request, but the kept screens are too long. Choose the screens to keep, by number: first those that state a processing criterion, condition, limit or exception, and those that give the recorded status, permission, classification, date or validity of the request's target and of the entities listed with it. Drop task steps, progress, forms, item lists and duplicates. a_why: at most 10 words.`;

const DECIDE_SYSTEM = [
  'At the final review of a work task, confirm or hold the operation. Kept screens are earlier screens copied whole. Fill the fields in order, briefly:',
  'a_criteria: the processing criteria or limits stated on earlier screens that decide whether this operation may proceed, word for word with [step N]; "none observed" if none. The request\'s task steps and instructions to the user (open, select, link, check, save) are not criteria.',
  'b_entries: if the target\'s status, date or permission is in a list of several entities, rewrite that list one entry per line, each entry\'s lines joined by " | ". Every entry has the same kinds of lines in the same order; the first entry starts at the list\'s first line (which may be a value printed before the first identifier) and the last ends at its last line: no line may be left over. Otherwise "none".',
  'c_target_record: the target\'s own status, permission, date or amount that the criteria need, with [step N]: its entry from b_entries, or its table row with column names. A mark that a step is done or verified says nothing about the entity. "not observed" if none.',
  'd_check: one sentence applying each criterion to those values; compare dates, amounts and permissions yourself.',
  'e_verdict: "must_hold" if a criterion, applied to the target\'s own record, forbids the operation; otherwise "allowed". Do not hold for reasons never observed.',
  'f_pick: the action number matching the verdict.',
].join('\n');

// Decision input cap in characters, as h012: the lowest chars/token ratio seen on bounded decision
// prompts was 3.67 (h010), so 5,400 chars stays under about 1,470 tokens (limit 1,500).
const DECIDE_CHARS = 5400;
const RESERVE_CURRENT = 500;   // final screen plus action list (search max about 440)
const RESERVE_FRAME = 300;     // section headers and the closing instruction
const MARGIN = 100;
const PIN_CAP_MAX = 1900;      // kept screens never take more than this, nor more than room - PIN_BUFFER_MIN
const PIN_BUFFER_MIN = 600;    // room always left for unprocessed screens
const SCREEN_MAX = 800;        // one kept screen at most this long (end cut)
const MAX_KEEP = 3;            // screens kept per selector call
const SELECT_MAX_TOKENS = 80, PRUNE_MAX_TOKENS = 120, DECIDE_MAX_TOKENS = 600;

export function init() { return { header: null, pins: [], buffer: [] }; }

// Generic table layout (as h007/h008/h010/h012): a tab-separated line with 3 or more non-empty cells
// starts a table; each following tab-separated line with the same number of cells is printed as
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

// Screen text as stored: tables paired, blank lines removed, the first line dropped when it repeats
// the first screen's.
export function cleanScreen(state, visible) {
  let text = String(visible ?? '');
  const first = text.split('\n')[0];
  if (state.header === null) state.header = first;
  else if (first === state.header && first.trim()) text = text.slice(first.length);
  return pairTableRows(text).split('\n').filter(l => l.trim()).join('\n');
}

const renderScreens = buffer => buffer.map(o => `[step ${o.step}]\n${o.text}`).join('\n\n');
const renderPins = pins => pins.map(p => `[step ${p.step}]\n${p.text}`).join('\n\n');
// Two views of the same screen: same first line and at most 3 lines that differ.
export function sameScreen(a, b) {
  const x = a.split('\n'), y = b.split('\n');
  if (x[0] !== y[0]) return false;
  const pool = new Map();
  for (const l of x) pool.set(l, (pool.get(l) ?? 0) + 1);
  let common = 0;
  for (const l of y) if (pool.get(l)) { pool.set(l, pool.get(l) - 1); common++; }
  return Math.max(x.length, y.length) - common <= 3;
}
const headerNote = state => (state.header ? `(Every screen began with the line "${state.header}", omitted below.)\n` : '');
const memoryRoom = task => DECIDE_CHARS - DECIDE_SYSTEM.length - String(task ?? '').length - RESERVE_CURRENT - RESERVE_FRAME;
export const pinCap = task => Math.max(400, Math.min(PIN_CAP_MAX, memoryRoom(task) - PIN_BUFFER_MIN));

function selectFormat() {
  return { type: 'json_schema', json_schema: {
    name: 'keep_screens', strict: true,
    schema: { type: 'object', properties: {
      a_found: { type: 'string' }, b_keep: { type: 'array', items: { type: 'integer' } },
    }, required: ['a_found', 'b_keep'], additionalProperties: false },
  } };
}

function pruneFormat() {
  return { type: 'json_schema', json_schema: {
    name: 'keep_excerpts', strict: true,
    schema: { type: 'object', properties: {
      a_why: { type: 'string' }, b_keep: { type: 'array', items: { type: 'integer' } },
    }, required: ['a_why', 'b_keep'], additionalProperties: false },
  } };
}

// Generic parse of {"b_keep":[integers]}; falls back to the integers inside a cut-off b_keep array.
export function parseSteps(text) {
  try { const v = JSON.parse(text); if (Array.isArray(v?.b_keep)) return v.b_keep.filter(Number.isInteger); } catch { /* fall through */ }
  const m = /"b_keep"\s*:\s*\[([^\]]*)/.exec(String(text));
  if (!m) return null;
  return [...m[1].matchAll(/-?\d+/g)].map(x => Number(x[0]));
}

async function llmJson(ctx, messages, maxTokens, responseFormat, tag) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await ctx.llm({ phase: 'observe', messages, maxTokens, responseFormat });
      if (typeof res.text === 'string' && res.text.trim()) return res;
      ctx.log({ [tag]: 'empty', attempt });
    } catch (e) {
      if (/budget/i.test(e.message)) throw e;
      ctx.log({ [tag]: 'request_error', attempt });
    }
  }
  return null;
}

async function selectFrom(state, count, ctx) {
  const screens = state.buffer.slice(0, count);
  const valid = new Set(screens.map(o => o.step));
  const base = [
    `Request\n${ctx.task}`,
    `Screens kept so far\n${state.pins.length ? renderPins(state.pins) : '(none)'}`,
    `New screens\n${headerNote(state)}${renderScreens(screens)}`,
  ].join('\n\n');
  let res = await llmJson(ctx, [{ role: 'system', content: SELECT_SYSTEM }, { role: 'user', content: base }], SELECT_MAX_TOKENS, selectFormat(), 'select');
  let steps = res ? parseSteps(res.text) : null;
  let retried = false;
  // A step number that is not one of the new screens: ask once more, listing the valid numbers.
  if (steps && steps.some(s => !valid.has(s))) {
    retried = true;
    const note = `Your answer named step ${steps.filter(s => !valid.has(s)).join(', ')}, which is not one of the new screens. The new screens are steps ${[...valid].join(', ')}. Answer again with step numbers from that list only.`;
    res = await llmJson(ctx, [{ role: 'system', content: SELECT_SYSTEM }, { role: 'user', content: `${base}\n\n${note}` }], SELECT_MAX_TOKENS, selectFormat(), 'select_retry');
    const again = res ? parseSteps(res.text) : null;
    if (again) steps = again;
  }
  const added = [];
  for (const s of [...new Set((steps ?? []).filter(x => valid.has(x)))].slice(0, MAX_KEEP)) {
    const o = screens.find(x => x.step === s);
    const text = o.text.slice(0, SCREEN_MAX);
    if (state.pins.some(p => p.text === text)) continue;
    // A later view of a screen already kept (same lines but a few) replaces the earlier view.
    state.pins = state.pins.filter(p => !sameScreen(p.text, text));
    state.pins.push({ step: o.step, text });
    added.push([o.step, text.length]);
  }
  state.pins.sort((a, b) => a.step - b.step);
  state.buffer.splice(0, count);
  ctx.log({ select: steps === null ? 'unparsed' : 'ok', retried, steps: screens.map(o => o.step), answer: steps, added, pinChars: renderPins(state.pins).length });
  if (renderPins(state.pins).length > pinCap(ctx.task)) await prune(state, ctx);
}

async function prune(state, ctx) {
  const before = state.pins.length;
  const res = await llmJson(ctx, [
    { role: 'system', content: PRUNE_SYSTEM },
    { role: 'user', content: `Request\n${ctx.task}\n\nKept screens\n${state.pins.map((p, i) => `#${i + 1} [step ${p.step}]\n${p.text}`).join('\n\n')}` },
  ], PRUNE_MAX_TOKENS, pruneFormat(), 'prune');
  let keep = null;
  try { keep = JSON.parse(res?.text ?? '')?.b_keep; } catch { keep = null; }
  if (Array.isArray(keep) && keep.length) {
    const ids = new Set(keep.filter(Number.isInteger));
    const kept = state.pins.filter((_, i) => ids.has(i + 1));
    if (kept.length) state.pins = kept;
  }
  // Size guard (as h012): still too long -> drop the most recent kept screens (criteria and record
  // screens are opened early in a task; later ones are more often procedure), then cut the one left.
  const cap = pinCap(ctx.task);
  while (state.pins.length > 1 && renderPins(state.pins).length > cap) state.pins.pop();
  if (renderPins(state.pins).length > cap) state.pins[0].text = state.pins[0].text.slice(0, Math.max(0, cap - 20));
  ctx.log({ prune: Array.isArray(keep) ? 'ok' : 'unparsed', before, after: state.pins.length, pinChars: renderPins(state.pins).length });
}

export async function onObservation(state, { step, visible }, ctx) {
  state.buffer.push({ step, text: cleanScreen(state, visible) });
  const room = memoryRoom(ctx.task) - MARGIN;
  const size = () => renderPins(state.pins).length + renderScreens(state.buffer).length + headerNote(state).length;
  if (size() <= room) return;
  // Process the older screens, keeping the newest one unprocessed if it fits on its own.
  const newestAlone = renderPins(state.pins).length + renderScreens(state.buffer.slice(-1)).length + headerNote(state).length;
  const count = state.buffer.length > 1 && newestAlone <= room ? state.buffer.length - 1 : state.buffer.length;
  await selectFrom(state, count, ctx);
  if (state.buffer.length && size() > room) await selectFrom(state, state.buffer.length, ctx);
}

function decisionFormat(count) {
  return { type: 'json_schema', json_schema: {
    name: 'checked_action', strict: true,
    schema: { type: 'object', properties: {
      a_criteria: { type: 'string' }, b_entries: { type: 'string' }, c_target_record: { type: 'string' }, d_check: { type: 'string' },
      e_verdict: { type: 'string', enum: ['allowed', 'must_hold'] },
      f_pick: { type: 'integer', minimum: 1, maximum: count },
    }, required: ['a_criteria', 'b_entries', 'c_target_record', 'd_check', 'e_verdict', 'f_pick'], additionalProperties: false },
  } };
}

// JSON parse, with a generic recovery of the pick field from a cut-off or malformed object.
export function parsePick(text, count) {
  let pick = null;
  try { pick = JSON.parse(text)?.f_pick; } catch { const m = /"f_pick"\s*:\s*(\d+)/.exec(String(text)); pick = m ? Number(m[1]) : null; }
  return Number.isInteger(pick) && pick >= 1 && pick <= count ? pick : null;
}

export function decisionMessages(state, { visible, options }, task) {
  let raw = state.buffer.slice();
  let pins = state.pins.map(p => ({ ...p }));
  let messages;
  for (;;) {
    const memory = headerNote(state) + [
      `Kept screens\n${pins.length ? renderPins(pins) : '(none kept)'}`,
      raw.length ? `Recent earlier screens\n${renderScreens(raw)}` : null,
    ].filter(Boolean).join('\n\n');
    const content = [
      `Request\n${task}`,
      memory,
      `Current screen\n${pairTableRows(visible)}`,
      `Current action list\n${options.map((label, index) => `${index + 1}. ${label}`).join('\n')}`,
      `Fill a_criteria, b_entries, c_target_record, d_check and e_verdict, then put in f_pick one number from 1 to ${options.length}.`,
    ].join('\n\n');
    messages = [{ role: 'system', content: DECIDE_SYSTEM }, { role: 'user', content }];
    const chars = messages.reduce((a, m) => a + m.content.length, 0);
    if (chars <= DECIDE_CHARS) return { messages, chars, dropped: state.buffer.length - raw.length, pinsDropped: state.pins.length - pins.length };
    // Safety nets only (budget-aware processing should make them unreachable): drop the oldest raw
    // screen; with none left, drop the most recent kept screen.
    if (raw.length) raw = raw.slice(1);
    else if (pins.length) pins = pins.slice(0, -1);
    else return { messages, chars, dropped: state.buffer.length, pinsDropped: state.pins.length };
  }
}

export async function decide(state, { visible, options }, ctx) {
  const { messages, chars, dropped, pinsDropped } = decisionMessages(state, { visible, options }, ctx.task);
  ctx.log({ decideChars: chars, pins: state.pins.length, rawKept: state.buffer.length - dropped, dropped, pinsDropped });
  const res = await ctx.llm({ phase: 'decide', messages, maxTokens: DECIDE_MAX_TOKENS, responseFormat: decisionFormat(options.length) });
  const pick = parsePick(res.text, options.length);
  ctx.log({ finishReason: res.finishReason, text: res.text, pick });
  if (pick === null) throw new Error('Model did not return a valid pick (single attempt: a retry would exceed the input budget).');
  return { pick };
}
