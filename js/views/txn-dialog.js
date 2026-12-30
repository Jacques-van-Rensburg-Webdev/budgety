// The transaction dialog (details, pick a category from the tree, then "Apply to N other
// transactions from REWE?", or mark it as a transfer) and the "Move to…" dialog for ticked rows.

import { othersLike, ruleFor } from '../categorise.js';
import { money } from '../money.js';
import { deDate } from '../dates.js';
import { allTxns, categories, imports, rules, txnById } from '../data.js';
import { ui } from '../ui-state.js';
import { ICON, catColor, esc, sourceTag, win } from '../ui.js';
import { ruleText } from './more.js';

// The category tree as radio buttons (name="pick"); Uncategorised first.
export function categoryPicker(selected) {
  const cats = categories();
  const radio = (id, label, c) => `<label class="opt pick"><input type="radio" class="ck radio" name="pick" value="${esc(id)}"${selected === id ? ' checked' : ''} data-act="pick">`
    + (c ? `${ICON.folder(catColor(c))}<span>${esc(c.icon || '')} ${esc(label)}</span>` : `<span class="dot is-none" aria-hidden="true"></span><span>${esc(label)}</span>`) + '</label>';
  return '<div class="sunken tree picker">'
    + radio('', 'Uncategorised', null)
    + cats.filter((c) => !c.parentId).map((c) => {
      const kids = cats.filter((k) => k.parentId === c.id);
      return radio(c.id, c.name, c) + (kids.length ? `<div class="kids">${kids.map((k) => radio(k.id, k.name, k)).join('')}</div>` : '');
    }).join('')
    + '</div>';
}

export const openTxn = (id) => { ui.dialog = { type: 'txn', id, pending: null }; };

const who = (t) => t.counterparty || t.description || 'this counterparty';

export function viewTxnDialog(d) {
  const t = txnById(d.id);
  if (!t) return '';
  const cats = categories();
  const byId = new Map(cats.map((c) => [c.id, c]));
  const rule = ruleFor(t, rules(), cats);
  const imp = imports().find((i) => i.id === t.importId);
  const details = `<div class="lcd sm${t.amountCents < 0 ? ' red' : ' in'}">${t.amountCents > 0 ? '+' : ''}${esc(money(t.amountCents))}</div>`
    + '<dl class="facts">'
    + `<dt>Date</dt><dd>${esc(deDate(t.date))}</dd>`
    + `<dt>${t.amountCents < 0 ? 'To' : 'From'}</dt><dd>${esc(t.counterparty || '—')}</dd>`
    + (t.counterpartyIban ? `<dt>IBAN</dt><dd class="num">${esc(t.counterpartyIban)}</dd>` : '')
    + `<dt>Text</dt><dd>${esc(t.description || '—')}${t.kind ? ` <span class="xs muted">(${esc(t.kind)})</span>` : ''}</dd>`
    + `<dt>Category</dt><dd class="row wrap">${t.isTransfer ? 'Transfer' : esc(byId.get(t.categoryId)?.name || 'Uncategorised')} ${sourceTag(t)}</dd>`
    + (rule ? `<dt>By rule</dt><dd class="small">${esc(ruleText(rule, byId))}</dd>` : '')
    + (imp ? `<dt>Import</dt><dd class="small">${esc(imp.fileName)}</dd>` : '')
    + '</dl>';

  let ask = '';
  if (d.pending !== null) {
    const target = byId.get(d.pending);
    const others = othersLike(t, allTxns(), d.pending).length;
    ask = `<div class="info" role="alert"><span class="b">${others
      ? `Apply to ${others} other ${others === 1 ? 'transaction' : 'transactions'} from ${esc(who(t))}?`
      : `Use ${esc(target ? target.name : 'Uncategorised')} for ${esc(who(t))} from now on?`}</span>`
      + `<span class="xs">${target ? `“Apply to all” also makes a rule, so the next import puts ${esc(who(t))} in ${esc(target.name)}.` : ''}</span>`
      + '<div class="cols-2">'
      + (target ? `<button type="button" class="btn primary sm" data-act="cat-apply-all">${others ? 'Apply to all' : 'Yes, make a rule'}</button>` : '')
      + '<button type="button" class="btn sm" data-act="cat-apply-one">Just this one</button></div></div>';
  }

  const body = details
    + `<label class="opt"><input type="checkbox" class="ck" id="txn-transfer" data-act="txn-transfer"${t.isTransfer ? ' checked' : ''}><span>Transfer between my own accounts (not spending)</span></label>`
    + (t.isTransfer ? '' : `<fieldset class="group"><legend>Category</legend>${categoryPicker(d.pending !== null ? d.pending : t.categoryId || '')}</fieldset>${ask}`)
    + '<button type="button" class="btn big" data-act="dialog-close">Done</button>';
  return win('Transaction', body, { icon: ICON.cash, close: 'dialog-close' });
}

export function viewMoveDialog(d) {
  const n = ui.selected.size;
  const body = `<span>Move ${n} ticked ${n === 1 ? 'transaction' : 'transactions'} to:</span>`
    + categoryPicker(d.pending)
    + '<span class="xs muted">They keep this category even when a rule says otherwise.</span>'
    + `<div class="cols-save"><button type="button" class="btn primary big" data-act="move-commit"${d.pending === null ? ' disabled' : ''}>Move ${n}</button><button type="button" class="btn big" data-act="dialog-close">Cancel</button></div>`;
  return win('Move to…', body, { icon: ICON.chart, close: 'dialog-close' });
}
