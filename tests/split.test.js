// The salary split (js/split.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeSplit, daysLeft, perDay, withBuffer, DEFAULT_PLAN } from '../js/split.js';
import { money } from '../js/money.js';
import { period } from '../js/dates.js';

const bill = (monthlyShareCents, status = 'confirmed') => ({ monthlyShareCents, status });
const plan = (more) => ({ ...DEFAULT_PLAN, ...more });

test('the worked example: 2.800 salary, 1.350 bills, 30% savings, 600 spent, 12 days -> 34,58 € a day', () => {
  const s = computeSplit(plan({ netSalaryCents: 280000, savingsValue: 30, bufferPercent: 0 }), [bill(100000), bill(35000)]);
  assert.deepEqual([s.bills, s.left, s.savings, s.spending], [135000, 145000, 43500, 101500]);
  assert.equal(money(perDay(s.spending, 60000, 12)), '34,58 €');
});

test('12 days to payday', () => {
  const p = period('2026-12', 25); // 25.11.–24.12., payday 25.12.
  assert.equal(daysLeft('2026-12-13', p), 12);
  assert.equal(daysLeft('2026-12-24', p), 1);
});

test('the buffer is added to the bills (default 5%)', () => {
  assert.equal(withBuffer(128572, 5), 135001);
  const s = computeSplit(plan({ netSalaryCents: 280000, savingsValue: 30 }), [bill(128572)]);
  assert.equal(s.bills, 135001);
});

test('the three parts add up to the salary to the cent; the leftover cent goes to savings', () => {
  for (const [salary, share, pct, buf] of [[280001, 33333, 33, 5], [199999, 77777, 17, 7], [100, 1, 50, 0], [314159, 0, 0, 5], [271828, 100000, 100, 3]]) {
    const s = computeSplit(plan({ netSalaryCents: salary, savingsValue: pct, bufferPercent: buf }), [bill(share), bill(12345, 'suggested')]);
    assert.equal(s.bills + s.savings + s.spending, salary);
    [s.bills, s.savings, s.spending].forEach((c) => assert.ok(Number.isInteger(c)));
  }
  const odd = computeSplit(plan({ netSalaryCents: 1001, savingsValue: 50, bufferPercent: 0 }), []);
  assert.deepEqual([odd.savings, odd.spending], [501, 500]);
});

test('only confirmed bills count', () => {
  const s = computeSplit(plan({ netSalaryCents: 100000, savingsValue: 0, bufferPercent: 0 }), [bill(1000), bill(5000, 'suggested'), bill(7000, 'ended')]);
  assert.equal(s.bills, 1000);
});

test('fixed savings ("save first")', () => {
  const s = computeSplit(plan({ netSalaryCents: 280000, savingsMode: 'fixed', savingsValue: 50000, bufferPercent: 0 }), [bill(135000)]);
  assert.deepEqual([s.savings, s.spending], [50000, 95000]);
  assert.ok(computeSplit(plan({ netSalaryCents: 280000, savingsMode: 'fixed', savingsValue: 200000, bufferPercent: 0 }), [bill(135000)]).error);
});

test('bills over the salary: an error and no split', () => {
  const s = computeSplit(plan({ netSalaryCents: 100000 }), [bill(100000)]);
  assert.ok(s.error);
  assert.equal(s.spending, undefined);
});

test('no salary yet', () => {
  assert.deepEqual(computeSplit(plan({}), []), { missing: true });
});

test('per day can go negative when overspent', () => {
  assert.equal(perDay(10000, 13000, 3), -1000);
});
