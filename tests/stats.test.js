// Spending sums (js/stats.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgets, byCategory, incomeOf, spentForSplit, spendingOf, topMerchants } from '../js/stats.js';

const CATS = [
  { id: 'food', name: 'Food', type: 'spending', monthlyBudgetCents: 10000 },
  { id: 'coffee', name: 'Coffee', type: 'spending', parentId: 'food' },
  { id: 'rent', name: 'Rent', type: 'bill' },
  { id: 'save', name: 'Savings', type: 'savings' },
  { id: 'inc', name: 'Income', type: 'income' },
];
const t = (amountCents, categoryId, counterparty = 'X', isTransfer = false) => ({ amountCents, categoryId, counterparty, isTransfer, description: '' });
const TX = [t(-5000, 'food', 'REWE'), t(-400, 'coffee', 'Café'), t(-3500, 'food', 'REWE'), t(-90000, 'rent', 'Haus'), t(-30000, 'save'), t(-20000, null, 'Me', true), t(-1200, null, 'Kiosk'), t(280000, 'inc'), t(1500, 'food', 'REWE')];

test('spending leaves out transfers, savings, income and money in', () => {
  assert.equal(spendingOf(TX, CATS).length, 5);
  assert.equal(incomeOf(TX), 281500);
  assert.equal(spentForSplit(TX, CATS), 5000 + 400 + 3500 + 1200, 'bills are not “spent” for the split');
});

test('by category: subcategories add up into the parent; uncategorised is null', () => {
  assert.deepEqual(byCategory(TX, CATS), [
    { id: 'rent', cents: 90000, count: 1 }, { id: 'food', cents: 8900, count: 3 }, { id: null, cents: 1200, count: 1 },
  ]);
});

test('top merchants and budgets', () => {
  assert.deepEqual(topMerchants(TX, CATS, 2).map((m) => [m.name, m.cents]), [['Haus', 90000], ['REWE', 8500]]);
  assert.deepEqual(budgets(TX, CATS).map((b) => [b.cat.id, b.spent, b.pct]), [['food', 8900, 89]]);
});
