// What's shown right now (not saved): the tab, the month on Spending, the transaction filters and
// ticked rows, open folders, the open dialog and the waiting undo.

import { periodOf, todayIso } from './dates.js';

export const ui = {
  tab: 'home',
  month: null,          // 'YYYY-MM' of the pay period shown on Spending (null: the current one)
  filter: { q: '', cat: 'all', dir: 'all', min: '', from: '', to: '', all: false },
  shown: 100,           // transactions shown before "Show more"
  selected: new Set(),  // ticked transactions, for "Move to…"
  open: {},             // open folders in the category tree
  dialog: null,         // { type: 'import' | 'txn' | 'move' | 'category' | 'rule' | 'bill' | 'confirm', … }
  undo: null,           // what the toast's Undo puts back
  billsChecked: null,   // the last "Check for bills" result, for a message
};

export const currentPeriodKey = (payday) => periodOf(todayIso(), payday).key;
