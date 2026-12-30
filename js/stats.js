// Sums for the Home and Spending screens: spending by category and merchant, income, budgets and
// the 6-month trend. No HTML and no storage here.
//
// Spending means money out, leaving out transfers and the Savings and Income categories.
// Money spent for the split ("spent so far") also leaves out bills: they come out of the bills part.

import { topOf } from './categorise.js';

const typeMap = (cats) => new Map(cats.map((c) => [c.id, c.type]));

export function spendingOf(txns, cats) {
  const types = typeMap(cats);
  return txns.filter((t) => t.amountCents < 0 && !t.isTransfer && !['savings', 'income'].includes(types.get(t.categoryId)));
}

export const total = (txns) => txns.reduce((s, t) => s + Math.abs(t.amountCents), 0);
export const incomeOf = (txns) => txns.filter((t) => t.amountCents > 0 && !t.isTransfer).reduce((s, t) => s + t.amountCents, 0);
export const spentForSplit = (txns, cats) => {
  const types = typeMap(cats);
  return total(spendingOf(txns, cats).filter((t) => types.get(t.categoryId) !== 'bill'));
};

// Spending by top-level category (subcategories add up into their parent), biggest first.
// The id null is Uncategorised. -> [{ id, cents, count }]
export function byCategory(txns, cats) {
  const ids = new Set(cats.map((c) => c.id));
  const map = new Map();
  spendingOf(txns, cats).forEach((t) => {
    const id = t.categoryId && ids.has(t.categoryId) ? topOf(t.categoryId, cats) : null;
    const cur = map.get(id) || { id, cents: 0, count: 0 };
    cur.cents += Math.abs(t.amountCents);
    cur.count += 1;
    map.set(id, cur);
  });
  return [...map.values()].sort((a, b) => b.cents - a.cents);
}

// The biggest counterparties by spending. -> [{ name, cents, count }]
export function topMerchants(txns, cats, n = 5) {
  const map = new Map();
  spendingOf(txns, cats).forEach((t) => {
    const name = (t.counterparty || t.description || 'Unknown').trim();
    const k = name.toLowerCase();
    const cur = map.get(k) || { name, cents: 0, count: 0 };
    cur.cents += Math.abs(t.amountCents);
    cur.count += 1;
    map.set(k, cur);
  });
  return [...map.values()].sort((a, b) => b.cents - a.cents).slice(0, n);
}

// Categories with a budget: spent this period, and the share of the budget used.
// A top-level budget counts its subcategories too. -> [{ cat, spent, budget, pct }]
export function budgets(txns, cats) {
  const spend = spendingOf(txns, cats);
  return cats.filter((c) => c.monthlyBudgetCents > 0).map((c) => {
    const ids = new Set([c.id, ...cats.filter((x) => x.parentId === c.id).map((x) => x.id)]);
    const spent = total(spend.filter((t) => ids.has(t.categoryId)));
    return { cat: c, spent, budget: c.monthlyBudgetCents, pct: Math.round((spent / c.monthlyBudgetCents) * 100) };
  }).sort((a, b) => b.pct - a.pct);
}

export const NEAR_BUDGET = 80;   // % of a budget that shows a warning
