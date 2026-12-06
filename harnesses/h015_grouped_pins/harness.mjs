// h015_grouped_pins: bounded track, round 3. Parent h012_pinned_evidence (verbatim pins).
// Bounded Round 3 diagnosis of h012/h013: (a) the selector's line ranges cut lists apart and once named
// a step that was not among the new screens; (b) in lists that print a value before its identifier,
// the decision bound each value to the identifier before it whenever the list reached it without its
// lead lines (h012 d20/d40) or flattened with " / " (h013), in both directions of the label.
// Hypothesis of this candidate: bind list entries at write time, when the whole screen is in front of
// a small dedicated call, and store the binding in a form the decision cannot misread.
// Changes:
//   1. As h014: the selector names whole screens (step numbers, no line ranges; one retry on a step
//      that is not among the new screens); kept screens are stored whole.
//   2. For each kept screen with a list of several entities, the selector names the list's first line,
//      the first line of its second entry and its last line. The harness checks this mechanically (all
//      three found in that screen in order, the span divides into at least two entries of the size the
//      first two give, a line repeated inside the span sits at the same position in each entry, no line
//      already grouped) and then prints the span one entry per line, lines joined by " | ". Words are
//      never changed; a check that fails leaves the screen as it was.
//   3. The decision prompt is h012's, plus one sentence on reading grouped entries.
export const meta = { id: 'h015_grouped_pins', parent: 'h012_pinned_evidence', summary: 'h012 verbatim memory with whole screens chosen by step number; lists in kept screens grouped one entry per line at write time from model-named first line, second-entry first line and last line, checked mechanically; h012 decision' };

const SELECT_SYSTEM = `You keep evidence for a later confirm-or-hold decision on the request. Earlier screens will be deleted; only the screens you keep remain, copied whole. You get the request, the screens kept so far and new screens, each starting with [step N].
Keep a screen when it states a processing criterion, condition, limit or exception that decides whether the operation may proceed, or when it gives the recorded status, permission, classification, date or validity of the request's target and of the entities listed with it.
Do not keep screens that only show the request or its task steps, navigation, instructions, progress or completion marks, forms and selections, file or item lists, or that repeat a screen already kept. Never keep screens where the user works through items (lists of items to check, link, select or reconcile, counters such as "2 / 5 done", pages that show one such item in detail, progress overviews): their state changes as the user works and is shown again at the end.
Usually only one or two screens in a whole task hold something to keep; most batches hold nothing: then b_keep and c_lists are empty lists. a_found: at most 8 words, first whether the new screens state a criterion or a status record, or only procedure. b_keep: the step numbers N of the new screens to keep, as written in their [step N] line.
c_lists: only for a screen you keep that lists several entities one after another, each with its own status, date or permission lines: a_step, then lines copied exactly: b_first, the first line of the first entry; c_second, the first line of the second entry; d_last, the last line of the last entry. Every entry has the same kinds of lines in the same order, and an entry may start with a value printed before its identifier. Leave out titles, instructions and lines with " | ".`;

const PRUNE_SYSTEM = `You keep evidence for a later confirm-or-hold decision on the request, but the kept screens are too long. Choose the screens to keep, by number: first those that state a processing criterion, condition, limit or exception, and those that give the recorded status, permission, classification, date or validity of the request's target and of the entities listed with it. Drop task steps, progress, forms, item lists and duplicates. a_why: at most 10 words.`;

const DECIDE_SYSTEM = [
  'At the final review of a work task, confirm or hold the operation. Kept screens are earlier screens copied whole; in them, a line whose parts are joined by " | " is one list entry: all its parts belong to the same entity. Fill the fields in order, briefly:',
  'a_criteria: the processing criteria or limits stated on earlier screens that decide whether this operation may proceed, word for word with [step N]; "none observed" if none. The request\'s task steps and instructions to the user (open, select, link, check, save) are not criteria.',
  'b_target_record: the target\'s own status, permission, date or amount that the criteria need, word for word with [step N]: its list entry, or its table row with column names. In an ungrouped list, a value may be printed before or after its identifier: follow the list\'s repeating pattern. A mark that a step is done or verified says nothing about the entity. "not observed" if none.',
  'c_check: one sentence applying each criterion to those values; compare dates, amounts and permissions yourself.',
  'd_verdict: "must_hold" if a criterion, applied to the target\'s own record, forbids the operation; otherwise "allowed". Do not hold for reasons never observed.',
  'e_pick: the action number matching the verdict.',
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
const SELECT_MAX_TOKENS = 220, PRUNE_MAX_TOKENS = 120, DECIDE_MAX_TOKENS = 500;
const SEP = ' | ';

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

// Generic list grouping from a model-named span: the list's first line, the first line of its second
// entry and its last line (all exact, whitespace collapsed). Entry size = distance from the first line
// to the second entry's first line. Accepted only if the span divides into at least two whole entries,
// a line that repeats inside the span sits at the same position in each entry, and no line in it is
// already grouped; otherwise the text is returned unchanged with the reason.
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();
export function groupList(text, first, second, last) {
  const lines = text.split('\n');
  const f = norm(first), s2 = norm(second), l = norm(last);
  const i = lines.findIndex(x => norm(x) === f);
  if (i < 0) return { text, ok: false, why: 'first not found' };
  let k = -1;
  for (let m = i + 1; m < lines.length; m++) if (norm(lines[m]) === s2) { k = m; break; }
  if (k < 0) return { text, ok: false, why: 'second not found' };
  const size = k - i;
  let j = -1;
  for (let m = lines.length - 1; m >= k; m--) if (norm(lines[m]) === l) { j = m; break; }
  if (j < 0) return { text, ok: false, why: 'last not found' };
  const n = j - i + 1;
  if (size < 2 || n % size !== 0 || n / size < 2) return { text, ok: false, why: `span ${n} not ${size} x >=2` };
  const span = lines.slice(i, j + 1);
  if (span.some(x => x.includes(SEP.trim()))) return { text, ok: false, why: 'already grouped' };
  const pos = new Map();
  for (let m = 0; m < n; m++) {
    const key = norm(span[m]);
    if (pos.has(key) && pos.get(key) !== m % size) return { text, ok: false, why: `repeated line at other position (size ${size})` };
    pos.set(key, m % size);
  }
  const rows = [];
  for (let k = 0; k < n; k += size) rows.push(span.slice(k, k + size).map(x => x.trim()).join(SEP));
  return { text: [...lines.slice(0, i), ...rows, ...lines.slice(j + 1)].join('\n'), ok: true, rows: rows.length };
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
    name: 'keep_lists', strict: true,
    schema: { type: 'object', properties: {
      a_found: { type: 'string' },
      b_keep: { type: 'array', items: { type: 'integer' } },
      c_lists: { type: 'array', items: { type: 'object', properties: {
        a_step: { type: 'integer' }, b_first: { type: 'string' }, c_second: { type: 'string' }, d_last: { type: 'string' },
      }, required: ['a_step', 'b_first', 'c_second', 'd_last'], additionalProperties: false } },
    }, required: ['a_found', 'b_keep', 'c_lists'], additionalProperties: false },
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

// Generic parse of {"b_keep":[integers], "c_lists":[...]}; falls back to the integers inside a cut-off
// b_keep array (lists are then skipped).
export function parseSelect(text) {
  try {
    const v = JSON.parse(text);
    if (Array.isArray(v?.b_keep)) return { steps: v.b_keep.filter(Number.isInteger), lists: Array.isArray(v.c_lists) ? v.c_lists : [] };
  } catch { /* fall through */ }
  const m = /"b_keep"\s*:\s*\[([^\]]*)/.exec(String(text));
  if (!m) return null;
  return { steps: [...m[1].matchAll(/-?\d+/g)].map(x => Number(x[0])), lists: [] };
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
  let sel = res ? parseSelect(res.text) : null;
  let retried = false;
  // A step number that is not one of the new screens: ask once more, listing the valid numbers.
  const bad = sel ? [...sel.steps, ...sel.lists.map(x => x?.a_step)].filter(s => !valid.has(s)) : [];
  if (bad.length) {
    retried = true;
    const note = `Your answer named step ${bad.join(', ')}, which is not one of the new screens. The new screens are steps ${[...valid].join(', ')}. Answer again with step numbers from that list only.`;
    res = await llmJson(ctx, [{ role: 'system', content: SELECT_SYSTEM }, { role: 'user', content: `${base}\n\n${note}` }], SELECT_MAX_TOKENS, selectFormat(), 'select_retry');
    const again = res ? parseSelect(res.text) : null;
    if (again) sel = again;
  }
  const added = [], grouped = [];
  for (const s of [...new Set((sel?.steps ?? []).filter(x => valid.has(x)))].slice(0, MAX_KEEP)) {
    const o = screens.find(x => x.step === s);
    let text = o.text;
    for (const g of (sel?.lists ?? []).filter(x => x?.a_step === s)) {
      const r = groupList(text, g.b_first, g.c_second, g.d_last);
      grouped.push([s, r.ok ? `ok ${r.rows}` : r.why]);
      text = r.text;
    }
    text = text.slice(0, SCREEN_MAX);
    if (state.pins.some(p => p.text === text)) continue;
    // A later view of a screen already kept (same lines but a few) replaces the earlier view.
    state.pins = state.pins.filter(p => !sameScreen(p.text, text));
    state.pins.push({ step: o.step, text });
    added.push([o.step, text.length]);
  }
  state.pins.sort((a, b) => a.step - b.step);
  state.buffer.splice(0, count);
  ctx.log({ select: sel === null ? 'unparsed' : 'ok', retried, steps: screens.map(o => o.step), answer: sel?.steps ?? null, added, grouped, pinChars: renderPins(state.pins).length });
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
      `Fill a_criteria, b_target_record, c_check and d_verdict, then put in e_pick one number from 1 to ${options.length}.`,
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
