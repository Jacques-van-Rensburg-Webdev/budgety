// Reading and saving Budgety's data, on top of store.js: settings, categories, rules, bills,
// imports and the transactions (one store entry per month). No HTML here.

import * as store from './store.js';
import { BUILTIN_RULES, STARTER_CATEGORIES } from './categorise.js';
import { DEFAULT_PLAN } from './split.js';
import { monthOf } from './dates.js';

export const genId = () => Math.random().toString(36).slice(2, 10);

export const DEFAULT_SETTINGS = { ...DEFAULT_PLAN, ownIbans: [] };
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(store.get('settings/main') || {}) });
export const saveSettings = (patch) => store.set('settings/main', { ...settings(), ...patch });

// The starter categories and built-in rules are saved on first use, so they can be changed.
const listOf = (path, starter) => {
  if (!store.has(path)) store.set(path, { list: starter });
  return store.get(path).list;
};
export const categories = () => listOf('categories', STARTER_CATEGORIES);
export const rules = () => listOf('rules', BUILTIN_RULES);
export const bills = () => (store.get('bills') || { list: [] }).list;
export const imports = () => (store.get('imports') || { list: [] }).list;
export const saveCategories = (list) => store.set('categories', { list });
export const saveRules = (list) => store.set('rules', { list });
export const saveBills = (list) => store.set('bills', { list });
export const saveImports = (list) => store.set('imports', { list });

export const categoryById = (id) => categories().find((c) => c.id === id) || null;

// ---------- Transactions

const byNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

let cache = { version: -1, list: [] };
// Every transaction, newest first. Shared and read-only: copy before changing.
export function allTxns() {
  if (cache.version === store.getVersion()) return cache.list;
  const list = store.keys('txns/').flatMap((k) => (store.peek(k) || { list: [] }).list);
  list.sort(byNewest);
  cache = { version: store.getVersion(), list };
  return list;
}

export const txnsBetween = (from, to) => allTxns().filter((t) => t.date >= from && t.date <= to);
export const txnById = (id) => allTxns().find((t) => t.id === id) || null;
export const monthsWithTxns = () => store.keys('txns/').map((k) => k.slice(5));

// Adds new and replaces changed transactions (by id), in one save.
export function putTxns(changed) {
  if (!changed.length) return;
  const months = new Map();
  changed.forEach((t) => {
    const k = monthOf(t.date);
    if (!months.has(k)) months.set(k, new Map((store.peek(`txns/${k}`) || { list: [] }).list.map((x) => [x.id, x])));
    months.get(k).set(t.id, t);
  });
  const entries = {};
  months.forEach((map, k) => { entries[`txns/${k}`] = { list: [...map.values()].sort(byNewest) }; });
  store.setMany(entries);
}

export function removeTxns(ids) {
  const drop = new Set(ids);
  const entries = {};
  store.keys('txns/').forEach((k) => {
    const list = store.peek(k).list;
    if (!list.some((t) => drop.has(t.id))) return;
    const kept = list.filter((t) => !drop.has(t.id));
    entries[k] = kept.length ? { list: kept } : null;
  });
  if (Object.keys(entries).length) store.setMany(entries);
}
