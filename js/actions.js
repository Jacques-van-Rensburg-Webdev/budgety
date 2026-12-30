// What each button does (data-act): tabs, the month picker, filters, transactions, categories on
// transactions and the import dialog. Bills, categories, rules, settings and backup are in
// edit-actions.js. Every action ends by asking for a render.

import * as ops from './ops.js';
import { addMonth } from './dates.js';
import { categories } from './data.js';
import { ui } from './ui-state.js';
import { hideToast, showToast } from './ui.js';
import { openImport, readImportFile } from './views/import-dialog.js';
import { openTxn } from './views/txn-dialog.js';
import { NONE, filtered, shownMonth } from './views/spending.js';
import { EDIT_ACTIONS, EDIT_CHANGES, readRestoreFile } from './edit-actions.js';

const DEFAULT_FILTER = { q: '', cat: 'all', dir: 'all', min: '', from: '', to: '', all: false };

const ACTIONS = {
  tab: (el, go) => { ui.dialog = null; go(el.dataset.tab); return false; },
  'dialog-close': () => { ui.dialog = null; },
  undo: () => {
    if (!ui.undo) return;
    ops.undo(ui.undo);
    ui.undo = null;
    hideToast();
    showToast('Undone.');
  },

  // ---------- Home
  inbox: (el, go) => { ui.filter = { ...DEFAULT_FILTER, cat: NONE, all: true }; ui.shown = 100; go('spending', 'txns'); return false; },
  'goto-split': (el, go) => { go('more', 'more-split'); return false; },
  'goto-categories': (el, go) => { go('more', 'more-categories'); return false; },

  // ---------- Spending
  month: (el) => { ui.month = addMonth(shownMonth(), Number(el.dataset.n)); ui.shown = 100; ui.selected.clear(); },
  'month-now': () => { ui.month = null; ui.shown = 100; },
  'filter-cat': (el) => { ui.filter.cat = ui.filter.cat === el.dataset.cat ? 'all' : el.dataset.cat; ui.shown = 100; },
  donut: (el) => { ACTIONS['filter-cat'](el); },
  'filter-clear': () => { ui.filter = { ...DEFAULT_FILTER }; ui.shown = 100; },
  'show-more': () => { ui.shown += 100; },
  untick: () => { ui.selected.clear(); },
  'tick-all': () => { filtered(shownMonth(), categories()).forEach((t) => ui.selected.add(t.id)); },
  'move-open': () => { ui.dialog = { type: 'move', pending: null }; },
  'move-commit': () => {
    const ids = [...ui.selected];
    const to = ui.dialog.pending;
    ui.undo = ops.setCategory(ids, to || null);
    ui.selected.clear();
    ui.dialog = null;
    const c = categories().find((x) => x.id === to);
    showToast(`Moved ${ids.length} to ${c ? c.name : 'Uncategorised'}.`, { undo: true });
  },

  // ---------- Transaction dialog
  'txn-open': (el) => openTxn(el.dataset.id),
  'cat-apply-one': () => {
    const { id, pending } = ui.dialog;
    ui.undo = ops.setCategory([id], pending || null);
    ui.dialog.pending = null;
    showToast('Saved.', { undo: true });
  },
  'cat-apply-all': () => {
    const { id, pending } = ui.dialog;
    const r = ops.applyToAll(id, pending);
    ui.undo = r.undo;
    ui.dialog.pending = null;
    const c = categories().find((x) => x.id === pending);
    showToast(`${r.count ? `Moved ${r.count + 1}. ` : ''}New rule: “${r.rule.match.contains}” → ${c.name}.`, { undo: true });
  },

  // ---------- Import
  'import-open': () => openImport(),
  'import-columns': () => { ui.dialog.showColumns = !ui.dialog.showColumns; },
  'import-commit': (el, go) => {
    const d = ui.dialog;
    const r = ops.commitImport({ fileName: d.fileName, bankPreset: d.a.preset, rows: d.a.rows, mapping: d.a.mapping });
    ui.dialog = null;
    ui.month = null;
    const bills = r.newBills.length ? ` Found ${r.newBills.length} new ${r.newBills.length === 1 ? 'bill' : 'bills'} to check in Bills.` : '';
    showToast(`Imported ${r.added} transactions${r.dupes ? `, ${r.dupes} already saved` : ''}.${bills}`);
    go(r.newBills.length ? 'bills' : 'spending');
    return false;
  },

  ...EDIT_ACTIONS,
};

// Fields that change on their own (change event).
const CHANGES = {
  tick: (el) => { if (el.checked) ui.selected.add(el.value); else ui.selected.delete(el.value); },
  filter: (el) => { ui.filter[el.dataset.key] = el.type === 'checkbox' ? el.checked : el.value; ui.shown = 100; },
  pick: (el) => { ui.dialog.pending = el.value; },
  'map-field': (el) => { ui.dialog.a.mapping[el.dataset.field] = Number(el.value); },
  'txn-transfer': (el) => {
    ops.setTransfer(ui.dialog.id, el.checked);
    showToast(el.checked ? 'Marked as a transfer: it no longer counts as spending.' : 'No longer a transfer.');
  },
  ...EDIT_CHANGES,
};

// go(tab) switches tabs; render() redraws the screen and the dialog.
export function initActions({ go, render }) {
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-act]');
    if (!el || ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) || el.disabled) return;
    const action = ACTIONS[el.dataset.act];
    if (!action) return;
    if (action(el, go, render) !== false) render();
  });
  document.addEventListener('change', async (event) => {
    const el = event.target;
    if (el.id === 'import-file') { await readImportFile(el.files[0]); render(); return; }
    if (el.id === 'restore-file') { await readRestoreFile(el.files[0]); render(); return; }
    const change = CHANGES[el.dataset.act];
    if (change) { change(el); render(); }
  });
  // Search and amount filters update as you type.
  document.addEventListener('input', (event) => {
    const el = event.target;
    if (el.dataset.act === 'filter' && (el.dataset.key === 'q' || el.dataset.key === 'min')) { CHANGES.filter(el); render(); }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && ui.dialog) { ui.dialog = null; render(); }
  });
}
