// Everything saved on this device (localStorage, one key), under paths:
//   'settings/main'   { netSalaryCents, paydayDayOfMonth, savingsMode, savingsValue, bufferPercent, ownIbans }
//   'categories'      { list: [Category] }
//   'rules'           { list: [Rule] }
//   'bills'           { list: [RecurringBill] }
//   'imports'         { list: [Import] }
//   'checks'          { [periodKey]: { payday | week-<date>: { [space]: true } } }   checklist ticks
//   'txns/<YYYY-MM>'  { list: [Transaction] }   one entry per month, so a month loads on its own
// Screens read through data.js and write with set(). Nothing is sent anywhere.

const KEY = 'budgety';
export const QUOTA_BYTES = 5 * 1024 * 1024;   // what browsers usually allow

let data = null;
let version = 0;   // goes up on every change, so data.js can keep what it worked out
let lastError = null;
const clone = (o) => JSON.parse(JSON.stringify(o));

function storage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function load() {
  if (data) return data;
  try {
    const saved = JSON.parse(storage()?.getItem(KEY) || '{}');
    data = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    data = {};
  }
  return data;
}

function save() {
  version += 1;
  try {
    storage()?.setItem(KEY, JSON.stringify(data));
    lastError = null;
  } catch {
    // Storage full or blocked: the change lasts for this visit only.
    lastError = 'Your browser’s storage is full, so the last change is only kept until you close Budgety. Export a backup in More.';
  }
}

export const getVersion = () => version;
export const saveError = () => lastError;
export const has = (path) => load()[path] !== undefined;

export function get(path) {
  const value = load()[path];
  return value === undefined ? null : clone(value);
}

// Read without copying: for big lists that are only read. Don't change what it returns.
export const peek = (path) => load()[path];

export function set(path, value) {
  load()[path] = clone(value);
  save();
}

// Several paths in one save. value null removes the path.
export function setMany(entries) {
  load();
  Object.entries(entries).forEach(([path, value]) => {
    if (value === null) delete data[path];
    else data[path] = clone(value);
  });
  save();
}

export const keys = (prefix = '') => Object.keys(load()).filter((k) => k.startsWith(prefix)).sort();

// Bytes used (localStorage counts UTF-16, two bytes a character).
export const bytesUsed = () => JSON.stringify(load()).length * 2;

export const exportAll = () => clone(load());

export function replaceAll(obj) {
  data = clone(obj);
  save();
}

// For tests: forget what was loaded.
export function reset() { data = null; version += 1; }
