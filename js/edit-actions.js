// What the buttons on Bills, Plan and More (and their dialogs) do: bills, plan settings, checklist
// ticks, categories, rules, imports and backups.

import * as ops from './ops.js';
import { parseEuro } from './money.js';
import { TEMPLATE_50_30_20 } from './plan.js';
import { toggleCheck } from './track.js';
import { todayIso } from './dates.js';
import { bills, categories, checks, currentPlan, imports, rules, saveChecks, saveSettings, settings } from './data.js';
import { cleanIban } from './csv.js';
import { ui } from './ui-state.js';
import { showToast } from './ui.js';
import { shareFile } from './share.js';
import { snoozed } from './recurring.js';

const val = (id) => document.getElementById(id)?.value ?? '';
const checked = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;
const fail = (message) => { ui.dialog.error = message; };
// "" -> null; a valid amount -> cents; otherwise NaN
const optionalCents = (text) => (String(text).trim() ? parseEuro(text) : null);

export const EDIT_ACTIONS = {
  // ---------- Bills
  'bills-check': () => { ui.billsChecked = ops.checkBills().length; },
  'bill-confirm': (el) => { ops.updateBill(el.dataset.id, { status: 'confirmed' }); showToast('Added to bills. The plan now includes it.'); },
  'bill-dismiss': (el) => { ops.updateBill(el.dataset.id, { status: 'dismissed' }); showToast('Okay, not a bill. It won’t be suggested again.'); },
  'bill-end': (el) => {
    const id = el.dataset.from === 'dialog' ? ui.dialog.id : el.dataset.id;
    ops.updateBill(id, { status: 'ended' });
    if (el.dataset.from === 'dialog') ui.dialog = null;
    showToast('Bill ended. Its money is free in the plan.');
  },
  'bill-restart': (el) => { ops.updateBill(el.dataset.id, { status: 'confirmed', missingAck: null }); showToast('Bill started again.'); },
  'price-accept': (el) => { ops.updateBill(el.dataset.id, { expectedCents: Number(el.dataset.cents), priceAck: el.dataset.txn }); showToast('Amount updated.'); },
  'price-keep': (el) => { ops.updateBill(el.dataset.id, { priceAck: el.dataset.txn }); },
  'missing-snooze': (el) => {
    const b = bills().find((x) => x.id === el.dataset.id);
    ops.updateBill(b.id, snoozed(b, el.dataset.expected));
  },
  'bill-new': () => { ui.dialog = { type: 'bill', id: null }; },
  'bill-open': (el) => { ui.dialog = { type: 'bill', id: el.dataset.id }; },
  'bill-save': () => {
    const name = val('bill-name').trim();
    const cents = parseEuro(val('bill-amount'));
    if (!name) return fail('Give the bill a name.');
    if (Number.isNaN(cents) || cents <= 0) return fail('Enter the amount, like 42,00.');
    const fields = { name, counterparty: val('bill-cp').trim() || name, expectedCents: cents, frequency: val('bill-freq'), categoryId: val('bill-cat') || null, nextExpected: val('bill-next') };
    if (ui.dialog.id) ops.updateBill(ui.dialog.id, fields);
    else ops.addBill(fields);
    ui.dialog = null;
    showToast('Bill saved.');
    return undefined;
  },
  'bill-delete': () => { ops.removeBill(ui.dialog.id); ui.dialog = null; showToast('Bill deleted.'); },

  // ---------- Plan settings
  'goto-plan': (el, go) => { go('plan'); return false; },
  'set-503020': () => {
    saveSettings({ savingsMode: 'percent', savingsValue: TEMPLATE_50_30_20 });
    showToast(`50/30/20: at least ${TEMPLATE_50_30_20}% of your income goes to savings.`);
  },
  'settings-save': () => {
    const salary = String(val('set-salary')).trim() ? parseEuro(val('set-salary')) : 0;
    const payday = Number(val('set-payday'));
    const mode = checked('set-mode') || 'percent';
    const savingsText = val('set-savings');
    const savings = mode === 'percent' ? Number(String(savingsText).replace(',', '.')) : parseEuro(savingsText || '0');
    const buffer = Number(String(val('set-buffer')).replace(',', '.'));
    const box = document.getElementById('split-err');
    const problem = Number.isNaN(salary) ? 'Enter your income as an amount, like 2.134,00.'
      : !Number.isInteger(payday) || payday < 1 || payday > 31 ? 'Payday is a day of the month, from 1 to 31.'
        : Number.isNaN(savings) || savings < 0 || (mode === 'percent' && savings > 100) ? (mode === 'percent' ? 'Savings are a share from 0 to 100%.' : 'Enter the savings amount, like 300,00.')
          : Number.isNaN(buffer) || buffer < 0 || buffer > 50 ? 'The buffer is a share of your income, from 0 to 50%.' : '';
    if (problem) { box.innerHTML = `<div class="err" role="alert">${problem}</div>`; return false; }
    const ibans = val('set-ibans').split(/[\n,;]+/).map(cleanIban).filter(Boolean);
    const before = settings().ownIbans.join();
    saveSettings({ netSalaryCents: salary, paydayDayOfMonth: payday, savingsMode: mode, savingsValue: mode === 'percent' ? savings : savings, bufferPercent: buffer, ownIbans: ibans });
    if (before !== ibans.join()) ops.markTransfers();
    const { plan } = currentPlan();
    showToast(plan.error ? plan.error : 'Saved. Your plan is updated.');
    return undefined;
  },

  // ---------- Categories
  'toggle': (el) => { ui.open[el.dataset.key] = !ui.open[el.dataset.key]; },
  'cat-new': () => { ui.dialog = { type: 'category', id: null }; },
  'cat-open': (el) => { ui.dialog = { type: 'category', id: el.dataset.id }; },
  'cat-save': () => {
    const name = val('cat-name').trim();
    const budget = optionalCents(val('cat-budget'));
    if (!name) return fail('Give the category a name.');
    if (Number.isNaN(budget)) return fail('Enter the budget as an amount, like 300,00, or leave it empty.');
    const clash = categories().find((c) => c.name.toLowerCase() === name.toLowerCase() && c.id !== ui.dialog.id);
    if (clash) return fail(`There is already a category called ${clash.name}.`);
    const cur = categories().find((c) => c.id === ui.dialog.id);
    const fields = {
      name,
      icon: checked('cat-icon') || '📦',
      color: Number(checked('cat-color') || 7),
      type: cur?.locked ? cur.type : val('cat-type'),
      parentId: cur?.locked ? null : val('cat-parent') || null,
      monthlyBudgetCents: budget || null,
      need: val('cat-need') === 'need',
    };
    if (cur) ops.updateCategory(cur.id, fields);
    else ops.addCategory(fields);
    ui.dialog = null;
    showToast('Category saved.');
    return undefined;
  },
  'cat-merge': () => {
    const to = val('cat-merge');
    if (!to) return fail('Choose the category to merge into.');
    const from = categories().find((c) => c.id === ui.dialog.id);
    const target = categories().find((c) => c.id === to);
    ui.dialog = { type: 'confirm', title: 'Merge category', text: `Move everything in ${from.name} into ${target.name}, and remove ${from.name}?`, act: 'cat-merge-commit', label: 'Merge', data: { from: from.id, to } };
    return undefined;
  },
  'cat-merge-commit': (el) => { ops.mergeCategory(el.dataset.from, el.dataset.to); ui.dialog = null; showToast('Categories merged.'); },
  'cat-delete': () => {
    const c = categories().find((x) => x.id === ui.dialog.id);
    const to = val('cat-delete-to');
    const target = categories().find((x) => x.id === to);
    ui.dialog = { type: 'confirm', title: 'Delete category', text: `Delete ${c.name}? Its transactions go to ${target ? target.name : 'Uncategorised'}${target ? ', and its rules too' : ', and its rules are deleted'}.`, act: 'cat-delete-commit', label: 'Delete', data: { id: c.id, to } };
  },
  'cat-delete-commit': (el) => { ops.deleteCategory(el.dataset.id, el.dataset.to || null); ui.dialog = null; showToast('Category deleted.'); },

  // ---------- Rules
  'rule-new': () => { ui.dialog = { type: 'rule', id: null }; },
  'rule-open': (el) => { ui.dialog = { type: 'rule', id: el.dataset.id }; },
  'rule-move': (el) => { ops.moveRule(el.dataset.id, Number(el.dataset.n)); },
  'rule-save': () => {
    const contains = val('rule-contains').trim();
    const minCents = optionalCents(val('rule-min'));
    const maxCents = optionalCents(val('rule-max'));
    const categoryId = val('rule-cat');
    if (!contains) return fail('Enter the text the rule looks for.');
    if (Number.isNaN(minCents) || Number.isNaN(maxCents)) return fail('Enter amounts like 10,00, or leave them empty.');
    if (minCents != null && maxCents != null && minCents > maxCents) return fail('The first amount must be the smaller one.');
    if (!categoryId) return fail('Choose a category.');
    const cur = rules().find((r) => r.id === ui.dialog.id);
    const match = { field: val('rule-field'), contains, ...(minCents != null ? { minCents } : {}), ...(maxCents != null ? { maxCents } : {}) };
    ops.saveRule(cur ? { ...cur, match, categoryId } : { match, categoryId });
    ui.dialog = null;
    showToast('Rule saved. Transactions sorted again.');
    return undefined;
  },
  'rule-delete': () => { ops.deleteRule(ui.dialog.id); ui.dialog = null; showToast('Rule deleted.'); },

  // ---------- Imports and backup
  'import-delete-ask': (el) => {
    const i = imports().find((x) => x.id === el.dataset.id);
    ui.dialog = { type: 'confirm', title: 'Remove import', text: `Remove the ${i.rowCount} transactions added from ${i.fileName}?`, act: 'import-delete', label: 'Remove', data: { id: i.id } };
  },
  'import-delete': (el) => { ops.deleteImport(el.dataset.id); ui.dialog = null; showToast('Import removed.'); },
  'backup-download': () => {
    shareFile(ops.exportJson(), `budgety-backup-${todayIso()}.json`, 'application/json', 'Budgety backup');
    showToast('Backup ready.');
  },
  'csv-download': () => {
    shareFile(`\uFEFF${ops.txnsCsv()}`, `budgety-transactions-${todayIso()}.csv`, 'text/csv', 'Budgety transactions');
  },
  'restore-pick': () => { document.getElementById('restore-file')?.click(); return false; },
  'restore-commit': () => {
    const error = ops.restoreJson(ui.pendingRestore);
    ui.pendingRestore = null;
    ui.dialog = null;
    ui.selected.clear();
    showToast(error || 'Backup restored.');
  },
};

export const EDIT_CHANGES = {
  'set-mode': (el) => {
    if (el.value === settings().savingsMode) return;
    const { plan } = currentPlan();
    saveSettings({ savingsMode: el.value, savingsValue: el.value === 'percent' ? TEMPLATE_50_30_20 : (plan.saveMin || 0) });
  },
  // A tick on the payday or Monday checklist (Home).
  check: (el) => { saveChecks(toggleCheck(checks(), el.dataset.key, el.dataset.list, el.dataset.id)); },
};

export async function readRestoreFile(file) {
  if (!file) return;
  ui.pendingRestore = await file.text();
  ui.dialog = { type: 'confirm', title: 'Restore backup', text: `Replace everything in Budgety with the backup in ${file.name}? What’s saved now is lost, so download a backup first if you need it.`, act: 'restore-commit', label: 'Restore' };
}
