// h008_superseded_views: h007_terse_paired_tables (same decision prompt, schema, output and table
// layout) with one change on the read side of memory. Memory is still the raw observation buffer.
// When the agent comes back to a screen it has already seen (same first two lines) and that screen
// has changed only in a few lines (a progress counter, a link that is now filled in, a button
// label), the earlier view is not printed again in full. It becomes a one-line pointer to the latest
// full view of that screen plus the lines the earlier view had that its next view no longer shows,
// so every line still appears somewhere in the history. The latest view of each screen is always
// printed whole, so a list or table is never cut apart (a line diff would separate values from the
// identifiers next to them, which is why Round 2 rejected diffs). Hypothesis: about 30% of the
// compact history's characters are such superseded re-renders, mostly in the long-delay cases;
// collapsing them cuts input tokens by about a sixth and changes no decision.
export const meta = { id: 'h008_superseded_views', parent: 'h007_terse_paired_tables', summary: 'h007 with superseded re-renders of the same screen collapsed to a pointer to the latest full view plus the lines that changed' };

const ACTOR_SYSTEM = [
  'You operate a simulated work screen. Process based on the initial request and information verified on the screen.',
  'Find the next action available from the current screen and progress status, and select one number from the current action list. The numbers change per screen.',
  'Read the information, navigate the screen, and once ready, confirm or put the task on hold in the Final review.',
  'If there are errors or incomplete items on the screen, resolve the cause and retry. Only change your recent selection if there is a reason to do so.',
].join('\n');

const VERIFY_GUIDE = [
  'Before the final confirm-or-hold choice, check the operation against what was observed earlier in the task. Fill the fields in this order, using the observation history. Be brief: quote, compare, decide.',
  'a_target: the exact identifier of the entity the final operation applies to, as shown on the current screen.',
  'b_criteria: the processing criteria, conditions, limits or requirements stated on earlier screens that could apply to this operation, copied word for word, each prefixed with its step as [step N]. Do not copy the request\'s own parameters (amounts, dates, recipients, attachments) here; use them in the check only where a quoted criterion needs them. Write "none observed" if there are none.',
  "c_record: the lines from earlier record screens that give the target's own status, permission, classification, date or amount relevant to those criteria, copied word for word, each prefixed with [step N]. For a table, quote the target's row with the column name of each value. In a list, a value may be printed before or after the identifier it belongs to: use the repeating pattern of the list to take the target's own values, not a neighbour's or a page-wide value. Task-progress overviews do not count: a mark that a step or screen is done, checked or verified only means the agent opened it and says nothing about the entity. Write \"not observed\" if there is no such line.",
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

// Generic table layout (as h007): a tab-separated line with 3 or more non-empty cells starts a
// table; each following tab-separated line with the same number of cells (blank lines allowed
// between rows) is printed as "first cell | header 2: cell 2 | header 3: cell 3 ...". Any other
// non-blank line ends the table.
export function pairTableRows(text) {
  const lines = String(text ?? '').split('\n');
  let header = null;
  let paired = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes('\t')) { if (line.trim() !== '') header = null; continue; }
    const cells = line.split('\t').map(c => c.trim());
    if (header && cells.length === header.length) {
      lines[i] = cells[0] + cells.slice(1).map((c, k) => ` | ${header[k + 1]}: ${c}`).join('');
      paired++;
    } else {
      header = cells.length >= 3 && cells.slice(1).every(Boolean) ? cells : null;
    }
  }
  return { text: lines.join('\n'), paired };
}

const contentLines = text => text.split('\n').map(s => s.trim()).filter(Boolean);

// Lines of a that are not in b, counted as multisets (order ignored).
function linesMissingFrom(a, b) {
  const left = new Map();
  for (const x of b) left.set(x, (left.get(x) || 0) + 1);
  const out = [];
  for (const x of a) { const c = left.get(x) || 0; if (c > 0) left.set(x, c - 1); else out.push(x); }
  return out;
}

// A later view supersedes an earlier one if it is the same screen (same first two lines) and only
// a few lines differ: at most 3 lines gone, at most 3 lines new, and together at most 30% of the
// longer view (at least 2 allowed). Returns the earlier view's lines that the later one lacks.
export function supersededBy(earlier, later) {
  if (earlier.length < 3 || later.length < 3 || earlier[0] !== later[0] || earlier[1] !== later[1]) return null;
  const gone = linesMissingFrom(earlier, later);
  const added = linesMissingFrom(later, earlier);
  const limit = Math.max(2, Math.floor(0.3 * Math.max(earlier.length, later.length)));
  return gone.length <= 3 && added.length <= 3 && gone.length + added.length <= limit ? gone : null;
}

// h006's plain-text history ([step N] blocks, a first line shared by every screen stated once),
// tables paired as in h007, then superseded views collapsed. Generic: works on any screen text.
export function renderHistory(buffer) {
  const firstLine = v => String(v ?? '').split('\n')[0];
  const header = buffer.length >= 2 && firstLine(buffer[0].visible).trim()
    && buffer.every(item => firstLine(item.visible) === firstLine(buffer[0].visible)) ? firstLine(buffer[0].visible) : null;
  let pairedRows = 0;
  const texts = buffer.map(({ visible }) => {
    let text = String(visible ?? '');
    if (header !== null) text = text.slice(header.length).replace(/^\n+/, '');
    const t = pairTableRows(text);
    pairedRows += t.paired;
    return t.text;
  });
  const lines = texts.map(contentLines);
  const next = buffer.map(() => null);
  for (let i = 0; i < buffer.length; i++) {
    for (let j = i + 1; j < buffer.length; j++) {
      const gone = supersededBy(lines[i], lines[j]);
      if (gone) { next[i] = { j, gone }; break; }
    }
  }
  let collapsed = 0;
  const body = buffer.map(({ step }, i) => {
    if (!next[i]) return `[step ${step}]\n${texts[i]}`;
    collapsed++;
    let k = next[i].j;
    while (next[k]) k = next[k].j;
    const { gone } = next[i];
    const extra = gone.length ? `; this earlier view also had: ${gone.map(x => JSON.stringify(x)).join(', ')}` : '';
    return `[step ${step}]\n${lines[i][0]} (earlier view of the screen shown in full at step ${buffer[k].step}${extra})`;
  }).join('\n\n');
  const parts = ['One block per earlier screen, oldest first, each starting with its [step N] line.'];
  if (header !== null) parts.push(`Every one of these screens began with the header line "${header}", omitted below.`);
  if (pairedRows) parts.push('In tables with several value columns, each row after the header row is written as "row | column: value | column: value".');
  if (collapsed) parts.push('When a screen was opened again with only a few lines changed, only its latest view is printed in full; earlier views point to it and list the lines that were replaced.');
  return `(${parts.join(' ')})\n\n${body}`;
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
  const history = renderHistory(state.buffer);
  const current = pairTableRows(visible).text;
  for (let attempt = 0; attempt < 3; attempt++) {
    const retryNote = attempt > 0 ? 'The previous response was not valid or was cut off. Keep every field under 30 words. ' : '';
    const content = [
      `Request and task sequence\n${state.task}`,
      `Previous observation history\n${history}`,
      `Recent selections\n${actions.slice(-6).join('\n')}`,
      `Current screen\n${current}`,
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
