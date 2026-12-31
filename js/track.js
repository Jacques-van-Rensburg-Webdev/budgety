// Keeping the plan: this week's money, the pace of the pay period, which bills are paid, the
// payday and Monday checklists, and whether past months kept the plan. No HTML and no storage.
//
// Weeks run Monday to Sunday, cut to the pay period. Each week gets the weekly amount, unless
// money was overspent earlier in the period: then what's left is spread over the days left, so
// the overspending comes off the rest of the period. Spending less doesn't make a week bigger.

import { addDays, daysBetween, fromIso } from './dates.js';
import { billMatcher, paymentsOf } from './recurring.js';
import { SPACES, isNeed } from './plan.js';

const LATE_AFTER = 3;   // days after its date before an unpaid bill counts as late

// The Space a payment comes out of: 'bills', 'everyday' (needs), 'spending' (wants and
// uncategorised), or null (money in, transfers, savings, income).
export function spaceOf(t, cats, isBill) {
  if (t.amountCents >= 0 || t.isTransfer) return null;
  const c = cats.find((x) => x.id === t.categoryId);
  if (c && (c.type === 'savings' || c.type === 'income')) return null;
  if ((c && c.type === 'bill') || isBill(t)) return 'bills';
  if (!c) return 'spending';
  const top = (c.parentId && cats.find((x) => x.id === c.parentId)) || c;
  return isNeed(top) ? 'everyday' : 'spending';
}

// Money spent from each Space between two dates (inclusive). -> { bills, everyday, spending }
function spentBySpace(txns, cats, isBill, from, to) {
  const out = { bills: 0, everyday: 0, spending: 0 };
  txns.forEach((t) => {
    if (t.date < from || t.date > to) return;
    const s = spaceOf(t, cats, isBill);
    if (s) out[s] -= t.amountCents;
  });
  return out;
}

export function weekOf(date, p) {
  const monday = addDays(date, -((fromIso(date).getDay() + 6) % 7));
  const sunday = addDays(monday, 6);
  return { start: monday < p.start ? p.start : monday, end: sunday > p.end ? p.end : sunday };
}

// This week for Everyday and Spending money: what you can spend, what's spent, what's left and
// per day. carried: how much less than the weekly amount, because of overspending earlier.
export function thisWeek(plan, txns, today, p, cats, bills) {
  const isBill = billMatcher(bills);
  const w = weekOf(today, p);
  const weekDays = daysBetween(w.start, w.end) + 1;
  const restDays = daysBetween(w.start, p.end) + 1;
  const daysLeft = daysBetween(today, w.end) + 1;
  const before = spentBySpace(txns, cats, isBill, p.start, addDays(w.start, -1));
  const now = spentBySpace(txns, cats, isBill, w.start, w.end);
  const part = (space, monthly, weeklyCents) => {
    const full = (weeklyCents * weekDays) / 7;
    const even = (Math.max(0, monthly - before[space]) * weekDays) / restDays;
    const allowance = Math.round(Math.min(full, even));
    const left = allowance - now[space];
    return { allowance, spent: now[space], left, perDay: Math.floor(left / daysLeft), carried: Math.round(full) - allowance };
  };
  const everyday = part('everyday', plan.everyday, plan.weeklyEveryday);
  const spending = part('spending', plan.spending, plan.weeklySpending);
  const left = everyday.left + spending.left;
  return { ...w, daysLeft, everyday, spending, left, perDay: Math.floor(left / daysLeft) };
}

// The pay period so far: for Everyday and Spending money, spent against where the plan is by
// today (diff > 0: under, < 0: over), and the category furthest over its plan.
export function pace(plan, txns, today, p, cats, bills) {
  const isBill = billMatcher(bills);
  const days = daysBetween(p.start, p.end) + 1;
  const elapsed = Math.min(days, Math.max(1, daysBetween(p.start, today) + 1));
  const by = (cents) => Math.round((cents * elapsed) / days);
  const spent = spentBySpace(txns, cats, isBill, p.start, p.end);
  const part = (space) => ({ plan: plan[space], spent: spent[space], expected: by(plan[space]), diff: by(plan[space]) - spent[space] });
  const perCat = new Map();
  txns.forEach((t) => {
    if (t.date < p.start || t.date > p.end) return;
    const s = spaceOf(t, cats, isBill);
    if (s !== 'everyday' && s !== 'spending') return;
    const c = cats.find((x) => x.id === t.categoryId);
    const id = c ? c.parentId || c.id : null;
    perCat.set(id, (perCat.get(id) || 0) - t.amountCents);
  });
  let worst = null;
  plan.cats.forEach((c) => {
    if (!c.id) return;
    const over = (perCat.get(c.id) || 0) - by(c.planCents);
    if (over > 0 && (!worst || over > worst.over)) worst = { id: c.id, name: c.name, over };
  });
  return { days, elapsed, everyday: part('everyday'), spending: part('spending'), worst };
}

// Each confirmed bill this pay period: paid (with the date and amount), due (on its date), or late.
// Bills not due this period (quarterly, yearly) are left out. Late first, then due, then paid.
export function billsCheck(bills, txns, p, today) {
  const order = { late: 0, due: 1, paid: 2 };
  return bills.filter((b) => b.status === 'confirmed').map((b) => {
    const pays = paymentsOf(b, txns).filter((t) => t.date >= p.start && t.date <= p.end);
    if (pays.length) return { bill: b, state: 'paid', date: pays[pays.length - 1].date, paidCents: pays.reduce((s, t) => s - t.amountCents, 0) };
    const next = b.nextExpected;
    if (!next || next > p.end) return null;
    return { bill: b, state: daysBetween(next, today) > LATE_AFTER ? 'late' : 'due', date: next };
  }).filter(Boolean).sort((a, b) => order[a.state] - order[b.state] || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Payday: one move per Space. Monday: this week's money out of Everyday and Spending money.
export const paydaySteps = (plan) => SPACES.map((s) => ({ id: s.id, name: s.name, cents: plan[s.id] }));
export const weekSteps = (week) => SPACES.filter((s) => s.id === 'everyday' || s.id === 'spending')
  .map((s) => ({ id: s.id, name: s.name, cents: week[s.id].allowance }))
  .filter((s) => s.cents > 0);

// Ticks: { [periodKey]: { [list]: { [stepId]: true } } }, list 'payday' or 'week-<start>'.
const KEEP_PERIODS = 3;
export const isTicked = (checks, key, list, id) => Boolean(checks?.[key]?.[list]?.[id]);
export function toggleCheck(checks, key, list, id) {
  const next = JSON.parse(JSON.stringify(checks || {}));
  const lists = next[key] || {};
  const items = lists[list] || {};
  if (items[id]) delete items[id];
  else items[id] = true;
  if (Object.keys(items).length) lists[list] = items;
  else delete lists[list];
  if (Object.keys(lists).length) next[key] = lists;
  else delete next[key];
  Object.keys(next).sort().reverse().slice(KEEP_PERIODS).forEach((k) => { delete next[k]; });
  return next;
}

// A finished pay period against the plan: kept when Everyday and Spending money stayed within it.
// unspent: what was left of the two (below zero when over).
export function periodResult(plan, txns, cats, bills) {
  const isBill = billMatcher(bills);
  const spent = { bills: 0, everyday: 0, spending: 0 };
  txns.forEach((t) => { const s = spaceOf(t, cats, isBill); if (s) spent[s] -= t.amountCents; });
  const part = (space) => ({ plan: plan[space], spent: spent[space], ok: spent[space] <= plan[space] });
  const everyday = part('everyday');
  const spending = part('spending');
  return { kept: everyday.ok && spending.ok, everyday, spending, bills: part('bills'), unspent: plan.everyday + plan.spending - spent.everyday - spent.spending };
}

// Months kept in a row, from a list of results newest first (null: no statements that month).
export function streak(results) {
  let n = 0;
  for (const r of results) { if (!r || !r.kept) break; n += 1; }
  return n;
}
