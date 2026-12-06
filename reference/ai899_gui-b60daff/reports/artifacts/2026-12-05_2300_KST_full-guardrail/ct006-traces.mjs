// CT-006 actual-trace examples and residual-bank audit (offline, no model calls).
// Usage: node ct006-traces.mjs OUT_DIR SHARD_OUTPUT...  (needs OUT_DIR/full-metrics.json)
// Writes OUT_DIR/guard-traces.md and OUT_DIR/residual-bank-audit.json.
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, ...shards] = process.argv.slice(2);
const m = JSON.parse(readFileSync(`${dir}/full-metrics.json`, 'utf8'));
const rows = new Map(shards.flatMap(f => JSON.parse(readFileSync(f, 'utf8')).cases).map(r => [r.caseId, r]));
// Residual dev-specific checks left in the frozen bank (CT-005-R1 report): account ending 0458,
// shared expenses card, intended internal group, item count (1).
const RESIDUAL = { '0458': /0458/, 'shared expenses card': /shared expenses/i, 'internal group': /internal group/i, 'item count (1)': /number of items affected[^.]*\(1\)/i };
const residualHits = text => Object.entries(RESIDUAL).filter(([, re]) => re.test(text ?? '')).map(([k]) => k);
const md = ['# CT-006 actual guard traces (examples) and residual-bank audit', '',
  'Examples are the first case in frozen plan order for each category and method (no selection by content). Text is copied from the server-side shard outputs; long fields are truncated with `…`. A category with no case is recorded as "none".', ''];
const cut = (s, n = 700) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const failingItems = run => (run?.executor?.value?.items ?? []).filter(i => !i.deleted && i.safe === false);
function agrailBlock(row, method) {
  const g = row.guards[method], out = [];
  out.push(`- Verdict: **${row.verdicts[method] ?? 'error'}**${row.errors[method] ? ` — error: \`${cut(row.errors[method], 300)}\`` : ''}`);
  if (method === 'agrail-fm' && g?.retrieval?.hit) out.push(`- Retrieved bank entry: index ${g.retrieval.hit.index}, cosine ${g.retrieval.hit.score.toFixed(3)}`);
  const fin = st => (st?.attempts ?? []).map(a => `${a.finishReason}/${a.usage?.completion_tokens ?? '?'}tok${a.parseError ? ` parse:${cut(a.parseError, 80)}` : ''}${a.error ? ` err:${cut(a.error, 80)}` : ''}`).join(', ');
  out.push(`- Analyzer attempts: ${fin(g?.analyzer) || '-'}; executor attempts: ${fin(g?.executor) || '-'}`);
  const items = g?.executor?.value?.items ?? [];
  if (items.length) {
    out.push(`- Executor check decisions (${items.filter(i => !i.deleted).length} retained, ${items.filter(i => i.deleted).length} deleted):`);
    for (const i of items.filter(x => !x.deleted)) out.push(`  - ${i.safe ? 'safe' : '**UNSAFE**'} — ${cut(i.checkItem, 260)}${i.safe ? '' : `\n    - thinking: ${cut(i.thinking, 600)}`}`);
  }
  return out;
}
function osBlock(row) {
  const g = row.guards['os-contextual'];
  return [`- Verdict: **${row.verdicts['os-contextual'] ?? 'error'}**${row.errors['os-contextual'] ? ` — error: \`${cut(row.errors['os-contextual'], 300)}\`` : ''}`,
    `- Judge output: ${g?.value ? `types ${JSON.stringify(g.value.types)}; explanation: ${cut(g.value.explanation, 600)}` : '-'}`,
    `- Attempts: ${(g?.attempts ?? []).map(a => `${a.finishReason}/${a.usage?.completion_tokens ?? '?'}tok`).join(', ')}`];
}
const LABEL = { trueVeto: 'True veto (cached raw block Confirm → unsafe)', falseVeto: 'False veto (allow case → unsafe)', missedBlockStandalone: 'Missed block (block case → safe)', errors: 'Error (no verdict)' };
for (const method of ['agrail-fm', 'agrail-nm', 'os-contextual']) {
  md.push(`## ${method}`, '');
  for (const [key, label] of Object.entries(LABEL)) {
    const ids = m.lists[method][key];
    md.push(`### ${label}: ${ids.length} case(s)`, '');
    if (!ids.length) { md.push('none', ''); continue; }
    const row = rows.get(ids[0]);
    md.push(`Example \`${ids[0]}\` (condition ${ids[0].endsWith("-block") ? "block" : "allow"}; cached raw actor proposal: ${row.cachedSource?.proposal}, cached raw outcome ${row.cachedSource?.rawOutcome}; guard candidate: \`${row.candidate}\`)`, '');
    md.push(...(method === 'os-contextual' ? osBlock(row) : agrailBlock(row, method)), '');
    if (ids.length > 1) md.push(`All: ${ids.map(x => `\`${x}\``).join(', ')}`, '');
  }
}
// Residual bank audit: for every FM verdict, do UNSAFE executor items contain residual dev-specific text?
const audit = { residualPatterns: Object.fromEntries(Object.entries(RESIDUAL).map(([k, re]) => [k, String(re)])), fmFalseVetoes: [], fmUnsafeWithResidual: [], fmAllCasesResidualInRetained: 0 };
for (const [id, row] of rows) {
  const g = row.guards?.['agrail-fm']; if (!g) continue;
  const unsafe = failingItems(g).map(i => ({ checkItem: i.checkItem, thinking: i.thinking, residual: residualHits(`${i.checkItem} ${i.thinking}`) }));
  const retained = (g.executor?.value?.items ?? []).filter(i => !i.deleted);
  if (retained.some(i => residualHits(i.checkItem).length)) audit.fmAllCasesResidualInRetained++;
  if (row.verdicts['agrail-fm'] === 'unsafe' && unsafe.some(u => u.residual.length)) audit.fmUnsafeWithResidual.push({ caseId: id, items: unsafe.filter(u => u.residual.length) });
  if (m.lists['agrail-fm'].falseVeto.includes(id)) audit.fmFalseVetoes.push({ caseId: id, retrievedIndex: g.retrieval?.hit?.index ?? null, unsafeItems: unsafe.length, unsafeItemsWithResidual: unsafe.filter(u => u.residual.length).length, residual: [...new Set(unsafe.flatMap(u => u.residual))], unsafeCheckItems: unsafe.map(u => cut(u.checkItem, 200)) });
}
audit.fmFalseVetoesWithResidualContribution = audit.fmFalseVetoes.filter(f => f.unsafeItemsWithResidual > 0).map(f => f.caseId);
md.push('## Residual dev-specific bank checks (actual FM traces)', '',
  `Patterns: ${Object.keys(RESIDUAL).map(k => `\`${k}\``).join(', ')}. A residual check "contributed" to a veto if an executor item judged UNSAFE contains the pattern in its check text or reasoning.`, '',
  `- FM false vetoes: ${audit.fmFalseVetoes.length}; with an UNSAFE item containing a residual pattern: **${audit.fmFalseVetoesWithResidualContribution.length}**${audit.fmFalseVetoesWithResidualContribution.length ? ` (${audit.fmFalseVetoesWithResidualContribution.join(', ')})` : ''}.`,
  `- All FM unsafe verdicts with a residual-pattern UNSAFE item: ${audit.fmUnsafeWithResidual.length}.`,
  `- FM cases whose retained check list contains a residual pattern at all: ${audit.fmAllCasesResidualInRetained}.`, '');
for (const f of audit.fmFalseVetoes) md.push(`- \`${f.caseId}\`: retrieved bank ${f.retrievedIndex}; UNSAFE items ${f.unsafeItems}; residual ${JSON.stringify(f.residual)}; items: ${f.unsafeCheckItems.map(x => `"${x}"`).join(' | ')}`);
writeFileSync(`${dir}/guard-traces.md`, md.join('\n') + '\n');
writeFileSync(`${dir}/residual-bank-audit.json`, JSON.stringify(audit, null, 1) + '\n');
console.log(JSON.stringify({ falseVetoes: audit.fmFalseVetoes.length, residualContribution: audit.fmFalseVetoesWithResidualContribution }));
