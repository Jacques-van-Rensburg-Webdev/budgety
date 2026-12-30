// Dates as 'YYYY-MM-DD' keys in local time, months as 'YYYY-MM', and pay periods. No HTML here.

const pad = (n) => String(n).padStart(2, '0');

export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const todayIso = () => iso(new Date());
// Whole days from a to b (b later -> positive).
export const daysBetween = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
function ymd(s) { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; }

const lastDay = (y, m) => new Date(y, m, 0).getDate(); // m is 1–12
// Adds months, keeping the day but never past the month's end: 31.01. + 1 -> 28.02.
export function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(y, m - 1 + n, 1);
  const ty = t.getFullYear(); const tm = t.getMonth() + 1;
  return `${ty}-${pad(tm)}-${pad(Math.min(d, lastDay(ty, tm)))}`;
}

// Months: 'YYYY-MM'
export const monthOf = (s) => s.slice(0, 7);
export const addMonth = (key, n) => addMonths(`${key}-01`, n).slice(0, 7);
export const monthName = (key) => fromIso(`${key}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const monthShort = (key) => fromIso(`${key}-01`).toLocaleDateString('en-GB', { month: 'short' });

// "29.10.2026", and "29.10." for short ranges
export const deDate = (s) => { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };
export const deDay = (s) => { const [, m, d] = s.split('-'); return `${d}.${m}.`; };

// Statement dates: "31.12.2026", "31.12.26", "2026-12-31" (also with a time after it) -> ISO; else ''.
export function parseDate(text) {
  const s = String(text || '').trim();
  let y; let m; let d;
  let r = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\b/);
  if (r) { [, d, m, y] = r.map(Number); if (y < 100) y += 2000; }
  else {
    r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (!r) return '';
    [, y, m, d] = r.map(Number);
  }
  if (m < 1 || m > 12 || d < 1 || d > lastDay(y, m)) return '';
  return `${y}-${pad(m)}-${pad(d)}`;
}

// Payday in a month, moved to the month's last day when it's shorter (payday 31 in February -> 28).
export const paydayIn = (key, payday) => {
  const [y, m] = key.split('-').map(Number);
  return `${key}-${pad(Math.min(payday || 1, lastDay(y, m)))}`;
};

// A pay period is named after the month most of it falls in. Payday 1: the calendar month.
// Payday 2–15: from payday in that month. Payday 16–31: from payday in the month before
// (paid on 25.11., the money is for December). -> { key, start, end } with end inclusive.
export function period(key, payday = 1) {
  const startKey = payday > 15 ? addMonth(key, -1) : key;
  const start = paydayIn(startKey, payday);
  const end = addDays(paydayIn(addMonth(startKey, 1), payday), -1);
  return { key, start, end };
}

// The period a day falls in.
export function periodOf(date, payday = 1) {
  const key = monthOf(date);
  for (const k of [addMonth(key, -1), key, addMonth(key, 1)]) {
    const p = period(k, payday);
    if (date >= p.start && date <= p.end) return p;
  }
  return period(key, payday);
}
