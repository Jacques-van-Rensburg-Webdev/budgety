// Dialogs for editing: a category (name, icon, colour, type, parent, need or want, budget, merge,
// delete), a
// rule, a bill, and "Are you sure?" questions.

import { ICONS, TYPES, countMatches } from '../categorise.js';
import { FREQUENCIES } from '../recurring.js';
import { isNeed } from '../plan.js';
import { euro, money } from '../money.js';
import { allTxns, bills, categories, rules } from '../data.js';
import { ICON, categoryOptions, esc, win } from '../ui.js';
import { FIELD_NAMES } from './more.js';

const err = (d) => (d.error ? `<div class="err" role="alert">${esc(d.error)}</div>` : '');
const saveRow = (act, label = 'Save') => `<div class="cols-save"><button type="button" class="btn primary big" data-act="${act}">${label}</button><button type="button" class="btn big" data-act="dialog-close">Cancel</button></div>`;

export function viewCategoryDialog(d) {
  const cats = categories();
  const c = d.id ? cats.find((x) => x.id === d.id) : { name: '', icon: '📦', color: 7, type: 'spending', parentId: null };
  if (!c) return '';
  const hasKids = d.id && cats.some((x) => x.parentId === d.id);
  const n = d.id ? allTxns().filter((t) => t.categoryId === d.id).length : 0;
  const parents = cats.filter((x) => !x.parentId && x.id !== d.id);
  const body = `<label class="lab"><span class="small">Name</span><input class="input" id="cat-name" data-keep value="${esc(c.name)}" placeholder="e.g. Coffee"></label>`
    + `<fieldset class="group"><legend>Icon</legend><div class="icon-grid">${ICONS.map((ic) => `<label class="icon-opt"><input type="radio" name="cat-icon" value="${esc(ic)}"${c.icon === ic ? ' checked' : ''}><span>${ic}</span></label>`).join('')}</div></fieldset>`
    + `<fieldset class="group"><legend>Colour</legend><div class="swatches">${[1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<label class="swatch" style="background:var(--cat-${k})"><input type="radio" name="cat-color" value="${k}"${Number(c.color) === k ? ' checked' : ''} aria-label="Colour ${k}"></label>`).join('')}</div></fieldset>`
    + '<div class="cols-2">'
    + `<label class="lab"><span class="small">Type</span><select class="input" id="cat-type" data-keep${c.locked ? ' disabled' : ''}>${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${c.type === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`
    + `<label class="lab"><span class="small">Inside</span><select class="input" id="cat-parent" data-keep${hasKids || c.locked ? ' disabled' : ''}><option value="">Top level</option>${parents.map((p) => `<option value="${esc(p.id)}"${c.parentId === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`
    + '</div>'
    + `<label class="lab"><span class="small">Need or want (for Spending categories${c.parentId ? '; this one follows its parent' : ''})</span><select class="input" id="cat-need" data-keep${c.parentId ? ' disabled' : ''}><option value="need"${isNeed(c) ? ' selected' : ''}>Need: comes out of Everyday</option><option value="want"${isNeed(c) ? '' : ' selected'}>Want: comes out of Spending money</option></select></label>`
    + `<label class="lab"><span class="small">Monthly budget (€, optional)</span><input class="input" id="cat-budget" data-keep inputmode="decimal" placeholder="No budget" value="${c.monthlyBudgetCents ? esc(euro(c.monthlyBudgetCents)) : ''}"></label>`
    + '<span class="xs muted">Bills are found in Bill categories; Savings and Income don’t count as spending.</span>'
    + err(d) + saveRow('cat-save')
    + (d.id ? `<fieldset class="group"><legend>Merge</legend><span class="small">Move its ${n} transactions and its rules into another category, then remove it.</span>`
      + `<div class="cols-move"><select class="input" id="cat-merge" aria-label="Merge into">${categoryOptions(cats, '', { none: 'Merge into…', skip: d.id })}</select><button type="button" class="btn sm" data-act="cat-merge"${c.locked ? ' disabled' : ''}>Merge</button></div></fieldset>`
      + (c.locked ? '<span class="xs muted">Income can’t be deleted or merged.</span>'
        : `<fieldset class="group"><legend>Delete</legend><span class="small">Where should its ${n} transactions go?</span>`
        + `<div class="cols-move"><select class="input" id="cat-delete-to" aria-label="Move its transactions to">${categoryOptions(cats, '', { none: 'Uncategorised', skip: d.id })}</select><button type="button" class="btn sm" data-act="cat-delete">Delete</button></div></fieldset>`) : '');
  return win(d.id ? `Category: ${c.name}` : 'New category', body, { icon: ICON.folder(`var(--cat-${c.color || 7})`), close: 'dialog-close' });
}

export function viewRuleDialog(d) {
  const r = d.id ? rules().find((x) => x.id === d.id) : { match: { field: 'counterparty', contains: '' }, categoryId: '', createdBy: 'user' };
  if (!r) return '';
  const cats = categories();
  const n = d.id ? countMatches(r, allTxns(), cats) : null;
  const body = (r.createdBy === 'builtin' ? '<div class="info small">A built-in rule. You can change or delete it; your own rules always come first.</div>' : '')
    + `<div class="cols-rule"><label class="lab"><span class="small">If</span><select class="input" id="rule-field" data-keep>${Object.entries(FIELD_NAMES).map(([k, v]) => `<option value="${k}"${r.match.field === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`
    + `<label class="lab"><span class="small">contains</span><input class="input" id="rule-contains" data-keep value="${esc(r.match.contains)}" placeholder="e.g. REWE"></label></div>`
    + '<div class="cols-2">'
    + `<label class="lab"><span class="small">Amount from (€)</span><input class="input" id="rule-min" data-keep inputmode="decimal" placeholder="Any" value="${r.match.minCents != null ? esc(euro(r.match.minCents)) : ''}"></label>`
    + `<label class="lab"><span class="small">up to (€)</span><input class="input" id="rule-max" data-keep inputmode="decimal" placeholder="Any" value="${r.match.maxCents != null ? esc(euro(r.match.maxCents)) : ''}"></label></div>`
    + `<label class="lab"><span class="small">Then the category is</span><select class="input" id="rule-cat" data-keep>${categoryOptions(cats, r.categoryId, { none: 'Choose a category…' })}</select></label>`
    + '<span class="xs muted">Any case. The amount is without its sign: 10 to 50 matches −10,00 € to −50,00 €.</span>'
    + (n !== null ? `<span class="small">Matches ${n} saved ${n === 1 ? 'transaction' : 'transactions'}.</span>` : '')
    + err(d) + saveRow('rule-save')
    + (d.id ? '<button type="button" class="link" data-act="rule-delete">Delete this rule</button>' : '');
  return win(d.id ? 'Edit rule' : 'New rule', body, { icon: ICON.more, close: 'dialog-close' });
}

export function viewBillDialog(d) {
  const b = d.id ? bills().find((x) => x.id === d.id) : { name: '', counterparty: '', expectedCents: 0, frequency: 'monthly', categoryId: '', nextExpected: '' };
  if (!b) return '';
  const cats = categories().filter((c) => c.type === 'bill');
  const body = `<label class="lab"><span class="small">Name</span><input class="input" id="bill-name" data-keep value="${esc(b.name)}" placeholder="e.g. Gym"></label>`
    + `<label class="lab"><span class="small">Paid to (as on the statement)</span><input class="input" id="bill-cp" data-keep value="${esc(b.counterparty)}" placeholder="e.g. McFit GmbH"></label>`
    + '<div class="cols-2">'
    + `<label class="lab"><span class="small">Amount (€)</span><input class="input money" id="bill-amount" data-keep inputmode="decimal" placeholder="0,00" value="${b.expectedCents ? esc(euro(b.expectedCents)) : ''}"></label>`
    + `<label class="lab"><span class="small">How often</span><select class="input" id="bill-freq" data-keep>${Object.entries(FREQUENCIES).map(([k, f]) => `<option value="${k}"${b.frequency === k ? ' selected' : ''}>${f.label}</option>`).join('')}</select></label></div>`
    + '<div class="cols-2">'
    + `<label class="lab"><span class="small">Category</span><select class="input" id="bill-cat" data-keep>${categoryOptions(cats, b.categoryId, { none: 'None' })}</select></label>`
    + `<label class="lab"><span class="small">Next payment</span><input class="input" type="date" id="bill-next" data-keep value="${esc(b.nextExpected || '')}"></label></div>`
    + (b.monthlyShareCents && b.frequency !== 'monthly' ? `<span class="small muted">Monthly share: ${esc(money(b.monthlyShareCents))}</span>` : '')
    + err(d) + saveRow('bill-save')
    + (d.id ? '<div class="row wrap">'
      + (b.status === 'confirmed' ? '<button type="button" class="btn sm" data-act="bill-end" data-from="dialog">End this bill</button>' : '')
      + '<button type="button" class="link" data-act="bill-delete">Delete</button></div>'
      + '<span class="xs muted">Ending a bill frees its money in the split. Deleting it means it can be suggested again.</span>' : '');
  return win(d.id ? `Bill: ${b.name}` : 'Add a bill', body, { icon: ICON.bill, close: 'dialog-close' });
}

// { text, act, label, data }: a question with one red button.
export function viewConfirmDialog(d) {
  const attrs = Object.entries(d.data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return win(d.title || 'Are you sure?', `<span>${esc(d.text)}</span><div class="cols-save"><button type="button" class="btn primary big" data-act="${d.act}"${attrs}>${esc(d.label)}</button><button type="button" class="btn big" data-act="dialog-close">Cancel</button></div>`, { close: 'dialog-close' });
}
