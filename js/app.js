// Entry: the tabs (#/home, #/plan, #/spending, #/bills, #/more), rendering the current screen and the open
// dialog, and the taskbar. Every redraw comes from a tap (the data is on this device only), so it
// happens straight away; typed values in fields marked data-keep, and the focused field (with its
// cursor), survive it.

import { initGridOverlay } from './grid-overlay.js';
import { ui } from './ui-state.js';
import { ICON } from './ui.js';
import { initActions } from './actions.js';
import { viewHome } from './views/home.js';
import { viewPlan } from './views/plan.js';
import { viewSpending } from './views/spending.js';
import { viewBills } from './views/bills.js';
import { viewMore } from './views/more.js';
import { viewImportDialog } from './views/import-dialog.js';
import { viewMoveDialog, viewTxnDialog } from './views/txn-dialog.js';
import { viewBillDialog, viewCategoryDialog, viewConfirmDialog, viewRuleDialog } from './views/edit-dialogs.js';

const TABS = [
  ['home', 'Home', ICON.home, viewHome],
  ['plan', 'Plan', ICON.plan, viewPlan],
  ['spending', 'Spending', ICON.chart, viewSpending],
  ['bills', 'Bills', ICON.bill, viewBills],
  ['more', 'More', ICON.more, viewMore],
];

const DIALOGS = {
  import: viewImportDialog,
  txn: viewTxnDialog,
  move: viewMoveDialog,
  category: viewCategoryDialog,
  rule: viewRuleDialog,
  bill: viewBillDialog,
  confirm: viewConfirmDialog,
};

const screen = document.getElementById('screen');
const dialog = document.getElementById('dialog');

function renderTabs() {
  document.getElementById('tabs').innerHTML = TABS.map(([key, label, icon]) => `<button type="button" class="tab" data-act="tab" data-tab="${key}"${ui.tab === key ? ' aria-current="page"' : ''}>${icon}${label}</button>`).join('');
}

function renderDialog() {
  const view = ui.dialog && DIALOGS[ui.dialog.type];
  const html = view ? view(ui.dialog) : '';
  if (!html) {
    if (ui.dialog) ui.dialog = null;
    dialog.innerHTML = '';
    document.body.style.overflow = '';
    return;
  }
  const scroll = dialog.querySelector('.overlay')?.scrollTop || 0;
  const same = dialog.dataset.type === ui.dialog.type;
  dialog.innerHTML = `<div class="overlay" role="dialog" aria-modal="true">${html}</div>`;
  dialog.dataset.type = ui.dialog.type;
  if (same) dialog.querySelector('.overlay').scrollTop = scroll;
  document.body.style.overflow = 'hidden';
}

export function render() {
  const kept = {};
  document.querySelectorAll('#screen [data-keep][id], #dialog [data-keep][id]').forEach((el) => { kept[el.id] = el.value; });
  const active = document.activeElement;
  const focusedId = active && (screen.contains(active) || dialog.contains(active)) ? active.id : '';
  let caret = null;
  try { caret = focusedId && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null; } catch { caret = null; }
  const view = (TABS.find(([key]) => key === ui.tab) || TABS[0])[3];
  screen.innerHTML = view();
  const hadDialog = Boolean(dialog.innerHTML);
  renderDialog();
  if (!ui.dialog) delete dialog.dataset.type;
  Object.entries(kept).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el && el.dataset.keep !== undefined) el.value = value;
  });
  if (focusedId) {
    const el = document.getElementById(focusedId);
    el?.focus({ preventScroll: true });
    if (el && caret) { try { el.setSelectionRange(...caret); } catch { /* not a text field */ } }
  } else if (ui.dialog && !hadDialog) {
    dialog.querySelector('input:not([type=radio]):not([type=checkbox]), select, button.primary')?.focus({ preventScroll: true });
  }
  renderTabs();
}

const tabFromHash = () => {
  const key = window.location.hash.replace('#/', '');
  return TABS.some(([k]) => k === key) ? key : 'home';
};

function go(tab, anchor = '') {
  if (window.location.hash !== `#/${tab}`) window.location.hash = `#/${tab}`;
  ui.tab = tab;
  render();
  const target = anchor && document.getElementById(anchor);
  if (target) target.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => { if (tabFromHash() !== ui.tab) go(tabFromHash()); });

ui.tab = tabFromHash();
initActions({ go, render });
render();
initGridOverlay();

// Offline and home-screen install (sw.js). Browsers only allow it on https or localhost.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
