// The monthly plan: income split into five Spaces you can set up in your bank. No HTML and no
// storage here.
//
//   Bills           confirmed bills' monthly shares, rounded up to the next 10 €
//   Everyday        needs (groceries, transport, health…) at what they cost now
//   Spending money  wants (eating out, shopping, fun…), trimmed by the same share when they don't fit
//   Buffer          buffer % of income, rounded up to the next 10 €
//   Savings         at least savings % of income (or a fixed amount), plus anything left over
//
// Savings and the buffer are set aside first, bills and needs are paid at what they cost now, and
// wants fit into what's left. Every part is whole cents and the five add up to the income.

import { addDays, daysBetween } from './dates.js';
import { billMatcher } from './recurring.js';
import { money } from './money.js';

export const DEFAULT_PLAN = { netSalaryCents: 0, paydayDayOfMonth: 1, savingsMode: 'percent', savingsValue: 20, bufferPercent: 5 };
export const TEMPLATE_50_30_20 = 20; // 50% needs, 30% wants, 20% savings

export const SPACES = [
  { id: 'bills', name: 'Bills', color: 1 },
  { id: 'everyday', name: 'Everyday', color: 2 },
  { id: 'spending', name: 'Spending money', color: 4 },
  { id: 'buffer', name: 'Buffer', color: 6 },
  { id: 'savings', name: 'Savings & investing', color: 3 },
];

// Spending categories that are needs unless the user says otherwise; the rest are wants.
const NEED_IDS = new Set(['groceries', 'transport', 'health']);
export const isNeed = (c) => Boolean(c) && (typeof c.need === 'boolean' ? c.need : NEED_IDS.has(c.id));

export const billsSum = (bills) => bills.filter((b) => b.status === 'confirmed').reduce((s, b) => s + (b.monthlyShareCents || 0), 0);
export const roundUp10 = (cents) => Math.ceil(cents / 1000) * 1000;
const euros = (cents) => Math.round(cents / 100) * 100;
// A monthly amount as a weekly one, in whole euros.
export const weekly = (monthlyCents) => euros((monthlyCents * 12) / 52);
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);

// settings: { netSalaryCents, savingsMode, savingsValue, bufferPercent }
// input: { billsCents, cats: [{ id, name, need, nowCents }] } (from categoryAverages)
// -> { missing } | { error } | { income, bills, everyday, spending, buffer, savings, … }
export function computePlan(settings, { billsCents = 0, cats = [] } = {}) {
  const income = settings.netSalaryCents || 0;
  if (income <= 0) return { missing: true };
  const saveMin = settings.savingsMode === 'fixed'
    ? Math.max(0, Math.round(settings.savingsValue || 0))
    : Math.round((income * Math.min(100, Math.max(0, Number(settings.savingsValue) || 0))) / 100);
  const buffer = roundUp10(Math.round((income * Math.max(0, Number(settings.bufferPercent) || 0)) / 100));
  const bills = roundUp10(billsCents);
  const needs = cats.filter((c) => c.need);
  const wants = cats.filter((c) => !c.need);
  const everyday = sum(needs, (c) => c.nowCents);
  const wantsNow = sum(wants, (c) => c.nowCents);
  const fixed = bills + everyday + saveMin + buffer;
  if (fixed > income) {
    return { error: `Your bills, everyday needs, savings and buffer come to ${money(fixed)}, more than your income of ${money(income)}.`, income };
  }
  const room = income - fixed;
  const fits = wantsNow <= room;
  const planOf = (c) => (c.need || fits ? c.nowCents : Math.floor((c.nowCents * room) / wantsNow / 100) * 100);
  const planned = cats.map((c) => ({ ...c, planCents: planOf(c) }));
  const spending = sum(planned.filter((c) => !c.need), (c) => c.planCents);
  return {
    income,
    billsRaw: billsCents,
    bills,
    everyday,
    spending,
    buffer,
    savings: income - bills - everyday - spending - buffer,
    saveMin,
    wantsNow,
    trimPercent: wantsNow ? Math.round((1 - spending / wantsNow) * 100) : 0,
    cats: planned,
    weeklyEveryday: weekly(everyday),
    weeklySpending: weekly(spending),
  };
}

// Shares of the income for N26's Income Sorter, in whole percent adding up to 100.
export function sorterPercents(plan) {
  const raw = SPACES.map((s) => ({ id: s.id, exact: (plan[s.id] / plan.income) * 100 }));
  raw.forEach((r) => { r.pct = Math.floor(r.exact); });
  let rest = 100 - sum(raw, (r) => r.pct);
  [...raw].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct)).forEach((r) => { if (rest > 0) { r.pct += 1; rest -= 1; } });
  return Object.fromEntries(raw.map((r) => [r.id, r.pct]));
}

// What each spending category costs a month now: the average over the days the statements cover
// (the last 12 months at most), in whole euros. Bills (bill categories and payments to confirmed
// bills), transfers, savings and income are left out. Subcategories count in their parent; null is
// Uncategorised, counted as a want. -> { list: [{ id, name, need, nowCents }], days, from, to }
export function categoryAverages(txns, cats, bills) {
  if (!txns.length) return { list: [], days: 0, from: null, to: null };
  const dates = txns.map((t) => t.date).sort();
  const to = dates[dates.length - 1];
  const from = dates[0] > addDays(to, -364) ? dates[0] : addDays(to, -364);
  const days = daysBetween(from, to) + 1;
  const byId = new Map(cats.map((c) => [c.id, c]));
  const isBill = billMatcher(bills);
  const totals = new Map();
  txns.forEach((t) => {
    if (t.date < from || t.amountCents >= 0 || t.isTransfer) return;
    const c = byId.get(t.categoryId);
    if (c && c.type !== 'spending') return;
    if (isBill(t)) return;
    const top = c && c.parentId && byId.has(c.parentId) ? byId.get(c.parentId) : c;
    const id = top ? top.id : null;
    totals.set(id, (totals.get(id) || 0) - t.amountCents);
  });
  const list = [...totals.entries()].map(([id, cents]) => {
    const c = byId.get(id);
    return { id, name: c ? c.name : 'Uncategorised', need: isNeed(c), nowCents: euros((cents * 365) / 12 / days) };
  }).filter((c) => c.nowCents > 0).sort((a, b) => b.nowCents - a.nowCents);
  return { list, days, from, to };
}
