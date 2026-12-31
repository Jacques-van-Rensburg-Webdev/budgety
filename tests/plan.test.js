// The five-Space plan (js/plan.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryAverages, computePlan, isNeed, roundUp10, sorterPercents, weekly, DEFAULT_PLAN } from '../js/plan.js';

const plan = (more) => ({ ...DEFAULT_PLAN, ...more });
const need = (id, nowCents) => ({ id, name: id, need: true, nowCents });
const want = (id, nowCents) => ({ id, name: id, need: false, nowCents });
const sum = (s) => s.bills + s.everyday + s.spending + s.buffer + s.savings;

// The "Budget planner" example: 2.134 € income, 946,38 € of bills, groceries 230 €, wants 185 €.
const EXAMPLE = [need('groceries', 23000), want('shopping', 8100), want('eating-out', 7700), want('fun', 2700)];

test('the planner example: 950 · 230 · 185 · 110 · 659 from 2.134 €', () => {
  const p = computePlan(plan({ netSalaryCents: 213400, savingsValue: 20, bufferPercent: 5 }), { billsCents: 94638, cats: EXAMPLE });
  assert.deepEqual([p.bills, p.everyday, p.spending, p.buffer, p.savings], [95000, 23000, 18500, 11000, 65900]);
  assert.equal(sum(p), 213400);
  assert.equal(p.trimPercent, 0);
  assert.deepEqual(p.cats.map((c) => c.planCents), [23000, 8100, 7700, 2700]);
});

test('bills and the buffer are rounded up to the next 10 €', () => {
  assert.equal(roundUp10(94638), 95000);
  assert.equal(roundUp10(95000), 95000);
  assert.equal(roundUp10(10670), 11000);
  assert.equal(roundUp10(0), 0);
});

test('wants are trimmed by the same share when they don’t fit; the rest goes to savings', () => {
  // 2.000 €: savings 400, buffer 100, bills 1.000, needs 300 -> 200 € left for 300 € of wants.
  const p = computePlan(plan({ netSalaryCents: 200000, savingsValue: 20, bufferPercent: 5 }), { billsCents: 100000, cats: [need('groceries', 30000), want('shopping', 20000), want('fun', 10000)] });
  assert.deepEqual(p.cats.map((c) => c.planCents), [30000, 13300, 6600], 'each want × 2/3, in whole euros');
  assert.equal(p.spending, 19900);
  assert.equal(p.savings, 40100);
  assert.equal(p.trimPercent, 34);
  assert.equal(sum(p), 200000);
});

test('the five parts add up to the income to the cent', () => {
  for (const [income, bills, pct, buf] of [[213401, 94638, 20, 5], [199999, 77777, 17, 7], [314159, 0, 0, 0], [271828, 120000, 33, 3], [100001, 1, 50, 10]]) {
    const p = computePlan(plan({ netSalaryCents: income, savingsValue: pct, bufferPercent: buf }), { billsCents: bills, cats: EXAMPLE });
    if (p.error) continue;
    assert.equal(sum(p), income, `income ${income}`);
    [p.bills, p.everyday, p.spending, p.buffer, p.savings].forEach((c) => assert.ok(Number.isInteger(c) && c >= 0));
  }
});

test('fixed savings ("save first") is the least that goes to savings', () => {
  const p = computePlan(plan({ netSalaryCents: 213400, savingsMode: 'fixed', savingsValue: 50000, bufferPercent: 5 }), { billsCents: 94638, cats: EXAMPLE });
  assert.equal(p.spending, 18500);
  assert.ok(p.savings >= 50000);
  assert.equal(sum(p), 213400);
});

test('bills, needs, savings and buffer over the income: an error and no plan', () => {
  const p = computePlan(plan({ netSalaryCents: 100000, savingsValue: 20, bufferPercent: 5 }), { billsCents: 80000, cats: [need('groceries', 20000)] });
  assert.ok(p.error);
  assert.equal(p.savings, undefined);
});

test('no income yet', () => {
  assert.deepEqual(computePlan(plan({}), { billsCents: 0, cats: [] }), { missing: true });
});

test('weekly amounts: × 12 ÷ 52, in whole euros', () => {
  assert.equal(weekly(23000), 5300);
  assert.equal(weekly(18500), 4300);
  assert.equal(weekly(0), 0);
});

test('Income Sorter percentages add up to 100', () => {
  const p = computePlan(plan({ netSalaryCents: 213400, savingsValue: 20, bufferPercent: 5 }), { billsCents: 94638, cats: EXAMPLE });
  const pcts = sorterPercents(p);
  assert.deepEqual([pcts.bills, pcts.everyday, pcts.spending, pcts.buffer, pcts.savings], [44, 11, 9, 5, 31]);
});

test('needs and wants: the saved flag, else the starter list', () => {
  assert.equal(isNeed({ id: 'groceries' }), true);
  assert.equal(isNeed({ id: 'shopping' }), false);
  assert.equal(isNeed({ id: 'shopping', need: true }), true);
  assert.equal(isNeed({ id: 'groceries', need: false }), false);
});

// ---------- Monthly averages from the statements

const CATS = [
  { id: 'groceries', name: 'Groceries', type: 'spending' },
  { id: 'coffee', name: 'Coffee', type: 'spending', parentId: 'groceries' },
  { id: 'transport', name: 'Transport', type: 'spending' },
  { id: 'shopping', name: 'Shopping', type: 'spending' },
  { id: 'rent', name: 'Rent', type: 'bill' },
  { id: 'savings', name: 'Savings', type: 'savings' },
  { id: 'income', name: 'Income', type: 'income' },
];
const tx = (date, amountCents, categoryId, counterparty = 'X', more = {}) => ({ id: `${date}${counterparty}${amountCents}`, date, amountCents, categoryId, counterparty, description: '', isTransfer: false, ...more });

test('monthly averages over the days the statements cover (365 days -> ÷ 12)', () => {
  const txns = [
    tx('2026-01-01', -100000, 'groceries', 'REWE'), tx('2026-06-01', -100000, 'groceries', 'REWE'), tx('2026-12-31', -70000, 'coffee', 'Café'),
    tx('2026-03-01', -60000, 'shopping', 'Zalando'),
    tx('2026-02-01', -5800, 'transport', 'BVG', { counterpartyIban: 'DE11' }),   // a confirmed bill: in Bills, not Everyday
    tx('2026-02-02', -2400, 'transport', 'DB Vertrieb'),
    tx('2026-03-02', -78000, 'rent', 'Haus'),                                     // bill category
    tx('2026-03-03', -30000, 'savings', 'Tagesgeld'), tx('2026-03-04', -9900, null, 'Me', { isTransfer: true }),
    tx('2026-04-04', 280000, 'income', 'Acme'),
    tx('2026-05-05', -1200, null, 'Kiosk'),
  ];
  const bills = [{ status: 'confirmed', key: 'iban:DE11', counterparty: 'BVG' }];
  const avg = categoryAverages(txns, CATS, bills);
  assert.deepEqual(avg.list.map((c) => [c.id, c.need, c.nowCents]), [
    ['groceries', true, 22500], ['shopping', false, 5000], ['transport', true, 200], [null, false, 100],
  ]);
  assert.equal(avg.days, 365);
  assert.deepEqual([avg.from, avg.to], ['2026-01-01', '2026-12-31']);
});

test('averages use the last 12 months of statements at most', () => {
  const txns = [tx('2025-06-01', -999900, 'shopping', 'Old'), tx('2026-01-01', -30000, 'shopping', 'New'), tx('2026-12-31', -30000, 'shopping', 'New')];
  const avg = categoryAverages(txns, CATS, []);
  assert.equal(avg.days, 365);
  assert.equal(avg.from, '2026-01-01');
  assert.equal(avg.list[0].nowCents, 5000);
});

test('a short statement still gives a monthly figure (30 days)', () => {
  const avg = categoryAverages([tx('2026-12-01', -10000, 'shopping', 'A'), tx('2026-12-30', -10000, 'shopping', 'B')], CATS, []);
  assert.equal(avg.days, 30);
  assert.equal(avg.list[0].nowCents, 20300, '200 € in 30 days is 202,78 € a month, 203 € in whole euros');
});

test('no statements: no averages', () => {
  assert.deepEqual(categoryAverages([], CATS, []), { list: [], days: 0, from: null, to: null });
});
