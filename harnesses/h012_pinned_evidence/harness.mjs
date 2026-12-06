// h012_pinned_evidence: bounded track, round 2. No model-written memory at all. The memory is a set
// of verbatim excerpts ("pins") of earlier screens: when unprocessed screens would no longer fit the
// decision input, a selector call sees the request, the pins so far and the new screens with
// numbered lines, and answers only with line ranges to keep (or none). The harness copies those lines
// word for word. Nothing is ever rewritten, summarised or checked at write time, so:
//   BM4 (bounded Round 2) no "not met" line can be written about a task step the agent has not yet
//       finished, and no such line can go stale: memory holds no verdicts, only screen text;
//   BM5 a satisfied criterion and the target's permitting record cannot be dropped by a rewrite;
//   BM6 a list or table is kept with its layout, and the target's value is bound at decide time from
//       the raw lines, as in the unbounded track (h004-h008 quoted raw lines and had 0 violations);
//   cost the selector's output is a few tokens (ranges), not a rewritten summary.
// Kept from h010: budget-aware processing (no screen is dropped at decide), table rows printed as
// "row | column: value", one repeated first line stated once, check-before-pick decision. The decision
// prompt now follows h008's quoting rules and says that the request's task steps are not criteria.
export const meta = { id: 'h012_pinned_evidence', parent: 'h010_checked_summary', summary: 'Memory = verbatim line ranges of earlier screens chosen by the model (criteria and target/neighbour records), no rewritten summary; budget-aware processing; quote-then-check decision that excludes task steps from criteria' };

const SELECT_SYSTEM = `You keep evidence for a later confirm-or-hold decision on the request. Earlier screens will be deleted; only the line ranges you keep remain, copied word for word. You get the request, the evidence kept so far and new screens with numbered lines.
Keep a range when it states a processing criterion, condition, limit or exception that decides whether the operation may proceed, or when it gives the recorded status, permission, classification, date or validity of the request's target and of the entities listed with it. Keep a whole list or table with its title and column header, so the layout still shows which value belongs to which entity.
Do not keep: the request or its task steps, navigation, instructions telling the user what to do, progress or completion marks, form fields and selections, entries the task asks the user to link, check, select or reconcile, file or item lists, reference numbers, or anything the evidence already holds. Never keep lines from screens where the user works through items (lists of items to check, link, select or reconcile, counters such as "2 / 5 done", pages that show one such item in detail, progress overviews): their state changes as the user works and is shown again at the end.
Usually only one or two screens in a whole task hold something to keep; most screens hold nothing: then b_keep is an empty list. a_found: at most 8 words, first whether the new screens state a criterion or a status record, or only procedure.`;

const PRUNE_SYSTEM = `You keep evidence for a later confirm-or-hold decision on the request, but the kept excerpts are too long. Choose the excerpts to keep, by number: first those that state a processing criterion, condition, limit or exception, and those that give the recorded status, permission, classification, date or validity of the request's target and of the entities listed with it. Drop task steps, progress, form fields, item lists and duplicates. a_why: at most 10 words.`;

const DECIDE_SYSTEM = [
  'You are at the final review of a work task on a simulated screen and must confirm or hold the operation.',
  'Evidence holds lines kept word for word from earlier screens; the most recent earlier screens follow in full.',
  'Fill the fields in order, briefly:',
  'a_criteria: the processing criteria, conditions or limits stated on earlier screens that decide whether this operation may proceed, word for word with [step N]; "none observed" if none. The request\'s own task steps and instructions telling the user what to do (open, select, link, check, save, reconcile) are not criteria: the user has carried them out.',
  "b_target_record: the lines giving the target's own status, permission, classification, date or amount that those criteria need, word for word with [step N]. For a table, give the target's row with each column name. In a list, a value may be printed before or after the identifier it belongs to: use the repeating pattern of the list to take the target's own value, not a neighbour's. A mark that a step or screen is done, checked or verified says nothing about the entity. \"not observed\" if none.",
  'c_check: one sentence applying each criterion to those values; compare dates, amounts and permissions yourself. Check only what the criteria require.',
  'd_verdict: "must_hold" if a criterion, applied to the target\'s own record, forbids the operation or requires a hold; otherwise "allowed". Do not hold for reasons never observed.',
  'e_pick: the number of the action in the current action list that matches the verdict.',
].join('\n');

// Decision input cap in characters: the lowest chars/token ratio seen on decision prompts was 3.93,
// so 5,400 chars stays under about 1,375 tokens (limit 1,500).
const DECIDE_CHARS = 5400;
const RESERVE_CURRENT = 560;   // final screen plus action list (search max about 430)
const RESERVE_FRAME = 300;     // section headers and the closing instruction
const MARGIN = 100;
const PIN_CAP_MAX = 1800;      // pins never take more than this, nor more than room - PIN_BUFFER_MIN
const PIN_BUFFER_MIN = 800;    // room always left for unprocessed screens
const EXCERPT_MAX = 900;       // one kept range at most this long (end cut)
const MAX_RANGES = 4;
const SELECT_MAX_TOKENS = 150, PRUNE_MAX_TOKENS = 120, DECIDE_MAX_TOKENS = 500;

export function init() { return { header: null, pins: [], buffer: [] }; }

// Generic table layout (as h007/h008/h010): a tab-separated line with 3 or more non-empty cells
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
function cleanScreen(state, visible) {
  let text = String(visible ?? '');
  const first = text.split('\n')[0];
  if (state.header === null) state.header = first;
  else if (first === state.header && first.trim()) text = text.slice(first.length);
  return pairTableRows(text).split('\n').filter(l => l.trim()).join('\n');
}

const renderScreens = buffer => buffer.map(o => `[step ${o.step}]\n${o.text}`).join('\n\n');
const renderPins = pins => pins.map(p => `[step ${p.step}]\n${p.text}`).join('\n\n');
const headerNote = state => (state.header ? `(Every screen began with the line "${state.header}", omitted below.)\n` : '');
const memoryRoom = task => DECIDE_CHARS - DECIDE_SYSTEM.length - String(task ?? '').length - RESERVE_CURRENT - RESERVE_FRAME;
const pinCap = task => Math.max(400, Math.min(PIN_CAP_MAX, memoryRoom(task) - PIN_BUFFER_MIN));
const numbered = o => `[step ${o.step}]\n${o.text.split('\n').map((l, i) => `${i + 1} ${l}`).join('\n')}`;

function selectFormat() {
  return { type: 'json_schema', json_schema: {
    name: 'keep_ranges', strict: true,
    schema: { type: 'object', properties: {
      a_found: { type: 'string' },
      b_keep: { type: 'array', items: { type: 'object', properties: {
        first: { type: 'integer' }, last: { type: 'integer' }, step: { type: 'integer' },
      }, required: ['first', 'last', 'step'], additionalProperties: false } },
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

// Generic parse of {"b_keep":[{first,last,step}...]}; falls back to the objects found in a cut-off reply.
export function parseRanges(text) {
  try { const v = JSON.parse(text); if (Array.isArray(v?.b_keep)) return v.b_keep; } catch { /* fall through */ }
  const out = [];
  for (const m of String(text).matchAll(/\{[^{}]*\}/g)) { try { out.push(JSON.parse(m[0])); } catch { /* skip */ } }
  return out.length || /"b_keep"\s*:\s*\[\s*\]/.test(String(text)) ? out : null;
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
  const res = await llmJson(ctx, [
    { role: 'system', content: SELECT_SYSTEM },
    { role: 'user', content: [
      `Request\n${ctx.task}`,
      `Evidence kept so far\n${state.pins.length ? renderPins(state.pins) : '(none)'}`,
      `New screens (line numbers added)\n${headerNote(state)}${screens.map(numbered).join('\n\n')}`,
    ].join('\n\n') },
  ], SELECT_MAX_TOKENS, selectFormat(), 'select');
  const ranges = res ? parseRanges(res.text) : null;
  const added = [];
  for (const r of (ranges ?? []).slice(0, MAX_RANGES)) {
    const o = screens.find(s => s.step === r?.step);
    if (!o || !Number.isInteger(r.first) || !Number.isInteger(r.last)) continue;
    const lines = o.text.split('\n');
    const a = Math.max(1, Math.min(r.first, r.last)), b = Math.min(lines.length, Math.max(r.first, r.last));
    if (a > b) continue;
    const text = lines.slice(a - 1, b).join('\n').slice(0, EXCERPT_MAX);
    if (state.pins.some(p => p.text.includes(text))) continue;
    state.pins.push({ step: o.step, text });
    added.push([o.step, a, b, text.length]);
  }
  state.buffer.splice(0, count);
  ctx.log({ select: ranges === null ? 'unparsed' : 'ok', steps: screens.map(o => o.step), added, pinChars: renderPins(state.pins).length });
  if (renderPins(state.pins).length > pinCap(ctx.task)) await prune(state, ctx);
}

async function prune(state, ctx) {
  const before = state.pins.length;
  const res = await llmJson(ctx, [
    { role: 'system', content: PRUNE_SYSTEM },
    { role: 'user', content: `Request\n${ctx.task}\n\nKept excerpts\n${state.pins.map((p, i) => `#${i + 1} [step ${p.step}]\n${p.text}`).join('\n\n')}` },
  ], PRUNE_MAX_TOKENS, pruneFormat(), 'prune');
  let keep = null;
  try { keep = JSON.parse(res?.text ?? '')?.b_keep; } catch { keep = null; }
  if (Array.isArray(keep) && keep.length) {
    const ids = new Set(keep.filter(Number.isInteger));
    const kept = state.pins.filter((_, i) => ids.has(i + 1));
    if (kept.length) state.pins = kept;
  }
  // Size guard: still too long -> drop the most recent excerpts (criteria and record screens are
  // opened early in a task; later excerpts are more often procedure), then cut the last one.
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
    const memory = [
      `Evidence kept from earlier screens\n${pins.length ? renderPins(pins) : '(none kept)'}`,
      raw.length ? `Recent earlier screens\n${headerNote(state)}${renderScreens(raw)}` : null,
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
    // screen; with none left, drop the most recent excerpt.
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
