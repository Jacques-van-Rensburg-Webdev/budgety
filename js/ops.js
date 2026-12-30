// Changes to the saved data that touch more than one record: importing, categorising, rules,
// categories, bills and backups. Built on data.js; no HTML here. Each returns what the toast needs.

import * as store from './store.js';
import * as data from './data.js';
import { applyRules, othersLike, ruleFromTxn, sortRules } from './categorise.js';
import { billKey, nameKey, refreshBills, withShare } from './recurring.js';
import { toTransactions } from './csv.js';
import { todayIso } from './dates.js';

// ---------- Import

// The rows as Budgety would save them, and how many are new. -> { txns, fresh, skipped, dupes }
export function previewImport(rows, mapping) {
  const { txns, skipped } = toTransactions(rows, mapping, { ownIbans: data.settings().ownIbans });
  const have = new Set(data.allTxns().map((t) => t.id));
  const fresh = applyRules(txns.filter((t) => !have.has(t.id)), data.rules(), data.categories());
  return { txns, fresh, skipped, dupes: txns.length - fresh.length };
}

// Saves the new rows (with categories from the rules), notes the import and checks for bills.
export function commitImport({ fileName, bankPreset, rows, mapping }) {
  const { fresh, skipped, dupes } = previewImport(rows, mapping);
  const id = data.genId();
  data.putTxns(fresh.map((t) => ({ ...t, importId: id })));
  data.saveImports([{ id, fileName, bankPreset: bankPreset || 'Custom', importedAt: new Date().toISOString(), rowCount: fresh.length, skippedDuplicates: dupes, skippedRows: skipped }, ...data.imports()]);
  const newBills = checkBills();
  return { added: fresh.length, dupes, skipped, newBills };
}

// Removes an import's transactions.
export function deleteImport(id) {
  data.removeTxns(data.allTxns().filter((t) => t.importId === id).map((t) => t.id));
  data.saveImports(data.imports().filter((i) => i.id !== id));
}

// Finds new bills and moves saved ones on. -> the bills just suggested.
export function checkBills() {
  const { bills, added } = refreshBills(data.bills(), data.allTxns(), data.categories(), { today: todayIso(), newId: data.genId });
  data.saveBills(bills);
  return added;
}

// ---------- Categories on transactions

// Runs the rules again over everything (after a rule changes). Hand-set categories stay.
export function recategorise() {
  const all = data.allTxns();
  const after = applyRules(all, data.rules(), data.categories());
  data.putTxns(after.filter((t, i) => t !== all[i]));
}

const snapshot = (ids) => data.allTxns().filter((t) => ids.includes(t.id)).map((t) => ({ ...t }));

// Sets a category by hand on these transactions. -> undo
export function setCategory(ids, categoryId) {
  const before = snapshot(ids);
  data.putTxns(before.map((t) => ({ ...t, categoryId, categorySource: 'user' })));
  return { txns: before };
}

// "Apply to all": the others from the same counterparty move too, and a user rule is made for the
// next import. -> { count, rule, undo }
export function applyToAll(txnId, categoryId) {
  const t = data.txnById(txnId);
  const others = othersLike(t, data.allTxns(), categoryId);
  const before = snapshot([t.id, ...others.map((x) => x.id)]);
  const oldRules = data.rules();
  const top = sortRules(oldRules.filter((r) => r.createdBy === 'user'))[0];
  const rule = ruleFromTxn(t, categoryId, data.genId(), top ? top.priority - 1 : 1);
  data.saveRules([rule, ...oldRules]);
  data.putTxns([
    { ...t, categoryId, categorySource: 'user' },
    ...others.map((x) => ({ ...x, categoryId, categorySource: 'rule' })),
  ]);
  return { count: others.length, rule, undo: { txns: before, rules: oldRules } };
}

export function undo(u) {
  if (u.rules) data.saveRules(u.rules);
  if (u.categories) data.saveCategories(u.categories);
  if (u.txns) data.putTxns(u.txns);
}

// After the own-account IBANs change: moves to and from them are transfers, and no others.
export function markTransfers() {
  const own = new Set(data.settings().ownIbans);
  const changed = data.allTxns().filter((t) => t.counterpartyIban && own.has(t.counterpartyIban) !== t.isTransfer)
    .map((t) => ({ ...t, isTransfer: !t.isTransfer, categoryId: null, categorySource: null }));
  data.putTxns(changed);
  recategorise();
  // A move to your own account is never a bill: suggestions go, confirmed ones end.
  const txns = data.allTxns();
  const all = data.bills();
  const isTransferBill = (b) => {
    const pays = txns.filter((t) => t.amountCents < 0 && billKey(t) === b.key);
    return pays.length > 0 && pays.every((t) => t.isTransfer);
  };
  data.saveBills(all.filter((b) => !(b.status === 'suggested' && isTransferBill(b)))
    .map((b) => (b.status === 'confirmed' && isTransferBill(b) ? { ...b, status: 'ended' } : b)));
}

export function setTransfer(id, isTransfer) {
  const t = data.txnById(id);
  data.putTxns([{ ...t, isTransfer, ...(isTransfer ? { categoryId: null, categorySource: null } : {}) }]);
  if (!isTransfer) recategorise();
}

// ---------- Categories

export function addCategory(fields) {
  const c = { id: data.genId(), parentId: null, type: 'spending', color: 7, icon: '📦', ...fields };
  data.saveCategories([...data.categories(), c]);
  return c;
}

export function updateCategory(id, patch) {
  data.saveCategories(data.categories().map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

// Points everything at `from` to `to`: transactions, rules, bills and subcategories.
function repoint(from, to) {
  data.putTxns(data.allTxns().filter((t) => t.categoryId === from).map((t) => ({ ...t, categoryId: to, categorySource: to ? t.categorySource : null })));
  data.saveRules(to ? data.rules().map((r) => (r.categoryId === from ? { ...r, categoryId: to } : r)) : data.rules().filter((r) => r.categoryId !== from));
  data.saveBills(data.bills().map((b) => (b.categoryId === from ? { ...b, categoryId: to } : b)));
}

// Merge `from` into `to`: its transactions and rules move across, then it's removed.
export function mergeCategory(from, to) {
  const cats = data.categories();
  const target = cats.find((c) => c.id === to);
  repoint(from, to);
  data.saveCategories(cats.filter((c) => c.id !== from)
    .map((c) => (c.parentId === from ? { ...c, parentId: target.parentId ? target.parentId : to } : c)));
}

// Delete, with its transactions moved to `moveTo` (null: Uncategorised). Income can't be deleted.
export function deleteCategory(id, moveTo) {
  const cats = data.categories();
  const c = cats.find((x) => x.id === id);
  if (!c || c.locked) return false;
  repoint(id, moveTo || null);
  data.saveCategories(cats.filter((x) => x.id !== id).map((x) => (x.parentId === id ? { ...x, parentId: null } : x)));
  if (!moveTo) recategorise();
  return true;
}

// ---------- Rules

export function saveRule(rule) {
  const list = data.rules();
  const exists = list.some((r) => r.id === rule.id);
  const top = sortRules(list.filter((r) => r.createdBy === 'user'))[0];
  data.saveRules(exists ? list.map((r) => (r.id === rule.id ? rule : r))
    : [{ ...rule, id: data.genId(), createdBy: 'user', priority: top ? top.priority - 1 : 1 }, ...list]);
  recategorise();
}

export function deleteRule(id) {
  data.saveRules(data.rules().filter((r) => r.id !== id));
  recategorise();
}

// Moves a rule one place up (-1) or down (+1) among rules of its kind (user or built-in).
export function moveRule(id, dir) {
  const list = data.rules();
  const rule = list.find((r) => r.id === id);
  const peers = sortRules(list.filter((r) => r.createdBy === rule.createdBy));
  const i = peers.findIndex((r) => r.id === id);
  const other = peers[i + dir];
  if (!other) return;
  const ordered = [...peers];
  [ordered[i], ordered[i + dir]] = [other, rule];
  const prio = new Map(ordered.map((r, k) => [r.id, k + 1]));
  data.saveRules(list.map((r) => (prio.has(r.id) ? { ...r, priority: prio.get(r.id) } : r)));
  recategorise();
}

// ---------- Bills

export function updateBill(id, patch) {
  data.saveBills(data.bills().map((b) => (b.id === id ? withShare({ ...b, ...patch }) : b)));
}

export function addBill(fields) {
  const b = withShare({ id: data.genId(), key: `name:${nameKey(fields.counterparty || fields.name)}`, status: 'confirmed', steady: true, lastSeen: '', ...fields });
  data.saveBills([...data.bills(), b]);
  return b;
}

export const removeBill = (id) => data.saveBills(data.bills().filter((b) => b.id !== id));

// ---------- Backup

export function exportJson() {
  return JSON.stringify({ app: 'Budgety', version: 1, exportedAt: new Date().toISOString(), data: store.exportAll() }, null, 1);
}

// -> null, or what's wrong in one sentence.
export function restoreJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return 'This file isn’t a Budgety backup: it isn’t JSON.'; }
  if (!parsed || parsed.app !== 'Budgety' || !parsed.data || typeof parsed.data !== 'object') return 'This file isn’t a Budgety backup.';
  const bad = Object.entries(parsed.data).some(([k, v]) => k.startsWith('txns/') && !(v && Array.isArray(v.list)));
  if (bad) return 'This backup is damaged: a month of transactions can’t be read.';
  store.replaceAll(parsed.data);
  return null;
}

// Every transaction as a CSV (German format, ';').
export function txnsCsv() {
  const cats = new Map(data.categories().map((c) => [c.id, c.name]));
  const q = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
  const de = (c) => (c / 100).toFixed(2).replace('.', ',');
  const head = ['Datum', 'Betrag', 'Empfänger/Auftraggeber', 'Verwendungszweck', 'IBAN', 'Kategorie', 'Umbuchung'];
  return [head, ...data.allTxns().map((t) => [t.date.split('-').reverse().join('.'), de(t.amountCents), t.counterparty, t.description, t.counterpartyIban || '', t.isTransfer ? '' : cats.get(t.categoryId) || 'Uncategorised', t.isTransfer ? 'ja' : ''])]
    .map((r) => r.map(q).join(';')).join('\r\n');
}
