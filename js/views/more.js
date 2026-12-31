// More: Import CSV, plan settings, categories (folder tree), rules, export and backup,
// and storage use.

import { TYPES, countMatches, sortRules } from '../categorise.js';
import { TEMPLATE_50_30_20, isNeed } from '../plan.js';
import { bytesUsed, QUOTA_BYTES, saveError } from '../store.js';
import { euro, money } from '../money.js';
import { deDate } from '../dates.js';
import { allTxns, categories, imports, rules, settings } from '../data.js';
import { ui } from '../ui-state.js';
import { ICON, catColor, empty, esc, progress, win } from '../ui.js';

function importWindow() {
  const list = imports();
  return win('Import CSV',
    '<span class="small">Export a statement from your bank as CSV, then pick the file. Sparkasse, N26, DKB, ING and Commerzbank are read straight away; for other banks you choose the columns.</span>'
    + '<button type="button" class="btn primary big" data-act="import-open">Import CSV…</button>'
    + (list.length
      ? `<div class="sunken list"><div class="lh cols-import"><span>File</span><span>Added</span><span></span></div>${list.slice(0, 8).map((i) => `<div class="lrow cols-import"><span class="stack"><span class="ellipsis">${esc(i.fileName)}</span><span class="xs muted">${esc(i.bankPreset)} · ${esc(deDate(i.importedAt.slice(0, 10)))}${i.skippedDuplicates ? ` · ${i.skippedDuplicates} already saved` : ''}</span></span><span class="num">${esc(i.rowCount)}</span><button type="button" class="btn sm" data-act="import-delete-ask" data-id="${esc(i.id)}" aria-label="Remove the transactions from ${esc(i.fileName)}">Remove</button></div>`).join('')}</div>`
      : ''),
  { icon: ICON.file, id: 'more-import' });
}

function splitWindow() {
  const s = settings();
  const pct = s.savingsMode === 'percent';
  return win('Plan settings',
    '<fieldset class="group"><legend>Income</legend><div class="cols-2">'
    + `<label class="lab"><span class="small">Net income (€ a month)</span><input class="input money" id="set-salary" data-keep inputmode="decimal" placeholder="0,00" value="${s.netSalaryCents ? esc(euro(s.netSalaryCents)) : ''}"></label>`
    + `<label class="lab"><span class="small">Payday (day of month)</span><input class="input money" id="set-payday" data-keep inputmode="numeric" value="${esc(s.paydayDayOfMonth)}"></label></div>`
    + '<span class="xs muted">The plan runs from payday to payday. Payday after the 15th counts for the next month.</span></fieldset>'
    + '<fieldset class="group"><legend>Savings</legend>'
    + `<div class="grid2"><label class="opt"><input type="radio" class="ck radio" name="set-mode" value="percent"${pct ? ' checked' : ''} data-act="set-mode"><span>A share (%)</span></label>`
    + `<label class="opt"><input type="radio" class="ck radio" name="set-mode" value="fixed"${pct ? '' : ' checked'} data-act="set-mode"><span>Save first (€)</span></label></div>`
    + `<label class="lab"><span class="small">${pct ? 'Save at least this share of your income (%)' : 'Save at least this much each month (€)'}</span><input class="input" id="set-savings" data-keep inputmode="decimal" value="${esc(pct ? s.savingsValue : euro(s.savingsValue || 0))}"></label>`
    + `<button type="button" class="btn sm" data-act="set-503020">Use 50/30/20 (save ${TEMPLATE_50_30_20}%)</button>`
    + '<div class="xs muted">Whatever the other Spaces don’t need goes to savings too.</div></fieldset>'
    + '<fieldset class="group"><legend>Buffer</legend>'
    + `<label class="lab"><span class="small">Kept for yearly bills, repairs and surprises (% of income)</span><input class="input" id="set-buffer" data-keep inputmode="decimal" value="${esc(s.bufferPercent)}"></label></fieldset>`
    + '<fieldset class="group"><legend>My own accounts</legend>'
    + `<label class="lab"><span class="small">IBANs of your other accounts, one per line. Money moved between them is a transfer, not spending.</span><textarea class="input textarea" id="set-ibans" data-keep rows="3" placeholder="DE00 0000 0000 0000 0000 00">${esc((s.ownIbans || []).join('\n'))}</textarea></label></fieldset>`
    + '<div id="split-err"></div>'
    + '<button type="button" class="btn primary big" data-act="settings-save">Save</button>',
  { icon: ICON.cash, id: 'more-split' });
}

function categoryTree() {
  const cats = categories();
  const tops = cats.filter((c) => !c.parentId);
  const counts = new Map();
  allTxns().forEach((t) => { if (t.categoryId) counts.set(t.categoryId, (counts.get(t.categoryId) || 0) + 1); });
  const label = (c) => `<span class="grow ellipsis">${esc(c.icon || '')} ${esc(c.name)}</span>`
    + `${c.monthlyBudgetCents ? `<span class="xs muted num">${esc(money(c.monthlyBudgetCents))}</span>` : ''}<span class="tag grey">${esc(c.type === 'spending' ? (isNeed(c.parentId ? cats.find((x) => x.id === c.parentId) : c) ? 'Need' : 'Want') : TYPES[c.type])}</span>`;
  const node = (c) => {
    const kids = cats.filter((k) => k.parentId === c.id);
    const open = ui.open[c.id];
    return `<div class="tree-item"><div class="row">`
      + (kids.length
        ? `<button type="button" class="pm-btn" data-act="toggle" data-key="${esc(c.id)}" aria-expanded="${Boolean(open)}" aria-label="${open ? 'Close' : 'Open'} ${esc(c.name)}"><span class="pm" aria-hidden="true">${open ? '−' : '+'}</span></button>`
        : '<span class="pm-space" aria-hidden="true"></span>')
      + `<button type="button" class="node" data-act="cat-open" data-id="${esc(c.id)}">${ICON.folder(catColor(c))}${label(c)}<span class="xs muted">(${counts.get(c.id) || 0})</span></button></div>`
      + (kids.length && open ? `<div class="kids">${kids.map((k) => `<button type="button" class="node" data-act="cat-open" data-id="${esc(k.id)}">${ICON.folder(catColor(k))}${label(k)}<span class="xs muted">(${counts.get(k.id) || 0})</span></button>`).join('')}</div>` : '')
      + '</div>';
  };
  return win('Categories', `<div class="sunken tree">${tops.map(node).join('')}</div>`
    + '<span class="xs muted">Tap a category to rename it, change its colour, icon, type, need or want, or budget, merge it or delete it. Needs come out of Everyday in your plan, wants out of Spending money.</span>'
    + '<button type="button" class="btn" data-act="cat-new">+ Add category</button>',
  { grey: true, id: 'more-categories', status: `${cats.length} categories` });
}

export const FIELD_NAMES = { counterparty: 'Counterparty', description: 'Description', iban: 'IBAN', any: 'Description or counterparty' };
export function ruleText(r, byId) {
  const c = byId.get(r.categoryId);
  const { minCents, maxCents } = r.match;
  const range = minCents != null || maxCents != null
    ? ` (${minCents != null ? `from ${money(minCents)}` : ''}${minCents != null && maxCents != null ? ' ' : ''}${maxCents != null ? `up to ${money(maxCents)}` : ''})` : '';
  return `${FIELD_NAMES[r.match.field]} contains ‘${r.match.contains}’${range} → ${c ? c.name : '(deleted category)'}`;
}

function ruleList(list, byId, txns, cats, movable) {
  return list.map((r, i) => `<div class="rule-row">`
    + `<button type="button" class="rule-main" data-act="rule-open" data-id="${esc(r.id)}"><span class="small">${esc(ruleText(r, byId))}</span><span class="xs muted">${countMatches(r, txns, cats)} matching</span></button>`
    + (movable ? `<span class="rule-move"><button type="button" class="btn sm" data-act="rule-move" data-id="${esc(r.id)}" data-n="-1" aria-label="Move up"${i === 0 ? ' disabled' : ''}>▲</button><button type="button" class="btn sm" data-act="rule-move" data-id="${esc(r.id)}" data-n="1" aria-label="Move down"${i === list.length - 1 ? ' disabled' : ''}>▼</button></span>` : '')
    + '</div>').join('');
}

function rulesWindow() {
  const cats = categories();
  const byId = new Map(cats.map((c) => [c.id, c]));
  const sorted = sortRules(rules());
  const txns = allTxns();
  const user = sorted.filter((r) => r.createdBy === 'user');
  const builtin = sorted.filter((r) => r.createdBy === 'builtin');
  return win('Rules',
    '<span class="small">Rules give transactions their category. Your rules always come before the built-in ones; higher in the list wins.</span>'
    + '<span class="sect">Your rules</span>'
    + (user.length ? `<div class="rules">${ruleList(user, byId, txns, cats, true)}</div>` : empty('No rules of your own yet. Fix a category with “Apply to all” to make one.'))
    + '<button type="button" class="btn" data-act="rule-new">+ Add rule</button>'
    + `<button type="button" class="node flush" data-act="toggle" data-key="__builtin" aria-expanded="${Boolean(ui.open.__builtin)}"><span class="pm" aria-hidden="true">${ui.open.__builtin ? '−' : '+'}</span><span class="small b">Built-in rules (${builtin.length})</span></button>`
    + (ui.open.__builtin ? `<div class="rules">${ruleList(builtin, byId, txns, cats, false)}</div>` : ''),
  { grey: true, id: 'more-rules', status: `${user.length} yours · ${builtin.length} built-in` });
}

function backupWindow() {
  return win('Export and backup',
    '<span class="small">Your data is only on this device. Download a backup now and then, and after a big import.</span>'
    + '<button type="button" class="btn" data-act="backup-download">Download backup (JSON)…</button>'
    + '<button type="button" class="btn" data-act="restore-pick">Restore from backup…</button>'
    + '<input type="file" id="restore-file" accept=".json,application/json" hidden>'
    + `<button type="button" class="btn" data-act="csv-download"${allTxns().length ? '' : ' disabled'}>Export transactions as CSV…</button>`,
  { grey: true, id: 'more-backup' });
}

function storageWindow() {
  const used = bytesUsed();
  const pct = Math.round((used / QUOTA_BYTES) * 100);
  const n = allTxns().length;
  return win('Storage use', progress(pct, 'Storage used')
    + `<span class="small">${(used / 1024 / 1024).toFixed(2).replace('.', ',')} MB of about 5 MB · ${n} ${n === 1 ? 'transaction' : 'transactions'}</span>`
    + (pct >= 80 ? '<div class="err">Storage is over 80% full. Download a backup, then remove old imports to make room.</div>' : '')
    + (saveError() ? `<div class="err">${esc(saveError())}</div>` : ''),
  { grey: true });
}

export function viewMore() {
  return importWindow() + splitWindow() + categoryTree() + rulesWindow() + backupWindow() + storageWindow();
}
