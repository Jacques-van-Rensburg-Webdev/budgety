// Keeping the plan (js/track.js): this week, pace, bills check, checklists and month results.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computePlan, DEFAULT_PLAN } from '../js/plan.js';
import { billsCheck, isTicked, pace, paydaySteps, periodResult, spaceOf, streak, thisWeek, toggleCheck, weekOf, weekSteps } from '../js/track.js';
import { billMatcher } from '../js/recurring.js';
import { period } from '../js/dates.js';

const DEC = period('2026-12', 1);   // 01.12.–31.12.2026; 01.12. is a Tuesday
const CATS = [
  { id: 'groceries', name: 'Groceries', type: 'spending' },
  { id: 'transport', name: 'Transport', type: 'spending' },
  { id: 'shopping', name: 'Shopping', type: 'spending' },
  { id: 'eating-out', name: 'Eating out', type: 'spending' },
  { id: 'fun', name: 'Fun', type: 'spending' },
  { id: 'rent', name: 'Rent', type: 'bill' },
  { id: 'savings', name: 'Savings', type: 'savings' },
];
const PLAN = computePlan({ ...DEFAULT_PLAN, netSalaryCents: 213400, savingsValue: 20, bufferPercent: 5 }, {
  billsCents: 94638,
  cats: [
    { id: 'groceries', name: 'Groceries', need: true, nowCents: 23000 },
    { id: 'shopping', name: 'Shopping', need: false, nowCents: 8100 },
    { id: 'eating-out', name: 'Eating out', need: false, nowCents: 7700 },
    { id: 'fun', name: 'Fun', need: false, nowCents: 2700 },
  ],
});
const BILLS = [
  { id: 'b1', name: 'Rent', status: 'confirmed', key: 'name:haus', counterparty: 'Haus', frequency: 'monthly', expectedCents: 78000, nextExpected: '2026-12-01' },
  { id: 'b2', name: 'BVG', status: 'confirmed', key: 'iban:DE11', counterparty: 'BVG', frequency: 'monthly', expectedCents: 5800, nextExpected: '2026-12-15' },
  { id: 'b3', name: 'Spotify', status: 'confirmed', key: 'name:spotify', counterparty: 'Spotify', frequency: 'monthly', expectedCents: 1099, nextExpected: '2026-12-20' },
  { id: 'b4', name: 'Vodafone', status: 'confirmed', key: 'name:vodafone', counterparty: 'Vodafone', frequency: 'monthly', expectedCents: 3999, nextExpected: '2026-12-10' },
  { id: 'b5', name: 'Insurance', status: 'confirmed', key: 'name:allianz', counterparty: 'Allianz', frequency: 'yearly', expectedCents: 12000, nextExpected: '2027-03-01' },
  { id: 'b6', name: 'Netflix', status: 'suggested', key: 'name:netflix', counterparty: 'Netflix', frequency: 'monthly', expectedCents: 1399, nextExpected: '2026-12-12' },
];
const tx = (date, amountCents, categoryId, counterparty, more = {}) => ({ id: `${date}${counterparty}${amountCents}`, date, amountCents, categoryId, counterparty, description: '', isTransfer: false, ...more });
const TXNS = [
  tx('2026-12-01', -78000, 'rent', 'Haus'),
  tx('2026-12-05', -10000, 'groceries', 'REWE'),
  tx('2026-12-10', -6000, 'eating-out', 'Pho Saigon'),
  tx('2026-12-14', -2000, 'shopping', 'Zalando'),
  tx('2026-12-14', -5000, null, 'Me', { isTransfer: true }),
  tx('2026-12-14', -500, null, 'Kiosk'),
  tx('2026-12-15', -1000, 'groceries', 'Lidl'),
  tx('2026-12-15', -5800, 'transport', 'BVG', { counterpartyIban: 'DE11' }),
  tx('2026-12-16', -30000, 'savings', 'Tagesgeld'),
];
const TODAY = '2026-12-16';   // a Wednesday

test('the plan example is the one from the planner', () => {
  assert.deepEqual([PLAN.everyday, PLAN.spending, PLAN.weeklyEveryday, PLAN.weeklySpending], [23000, 18500, 5300, 4300]);
});

test('which Space a payment comes out of', () => {
  const isBill = billMatcher(BILLS);
  const space = (t) => spaceOf(t, CATS, isBill);
  assert.deepEqual(TXNS.map(space), ['bills', 'everyday', 'spending', 'spending', null, 'spending', 'everyday', 'bills', null]);
  assert.equal(space(tx('2026-12-02', 2000, 'groceries', 'REWE')), null, 'money in is not spending');
});

test('weeks run Monday to Sunday, cut to the pay period', () => {
  assert.deepEqual(weekOf('2026-12-16', DEC), { start: '2026-12-14', end: '2026-12-20' });
  assert.deepEqual(weekOf('2026-12-02', DEC), { start: '2026-12-01', end: '2026-12-06' });
  assert.deepEqual(weekOf('2026-12-31', DEC), { start: '2026-12-28', end: '2026-12-31' });
});

test('this week: overspending earlier is taken off this week; spending less doesn’t add to it', () => {
  const w = thisWeek(PLAN, TXNS, TODAY, DEC, CATS, BILLS);
  assert.deepEqual([w.start, w.end, w.daysLeft], ['2026-12-14', '2026-12-20', 5]);
  // Everyday: 100 € spent before Monday. 130 € left for 18 days -> 50,56 € this week, not 53 €.
  assert.deepEqual(w.everyday, { allowance: 5056, spent: 1000, left: 4056, perDay: 811, carried: 244 });
  // Spending money: 60 € spent before Monday is under pace, so the week stays at 43 €.
  assert.deepEqual(w.spending, { allowance: 4300, spent: 2500, left: 1800, perDay: 360, carried: 0 });
  assert.deepEqual([w.left, w.perDay], [5856, 1171]);
});

test('this week when the whole month’s money is already spent', () => {
  const w = thisWeek(PLAN, [tx('2026-12-02', -30000, 'groceries', 'REWE'), tx('2026-12-15', -1500, 'groceries', 'Lidl')], TODAY, DEC, CATS, BILLS);
  assert.deepEqual([w.everyday.allowance, w.everyday.left, w.everyday.carried], [0, -1500, 5300]);
});

test('the first week of a period is shorter and gets its share', () => {
  const w = thisWeek(PLAN, [], '2026-12-02', DEC, CATS, BILLS);
  assert.deepEqual([w.start, w.end], ['2026-12-01', '2026-12-06']);
  assert.equal(w.everyday.allowance, 4452, '230 € × 6 ÷ 31 days, under 53 € × 6 ÷ 7');
});

test('pace: spent so far against where the plan is by today', () => {
  const p = pace(PLAN, TXNS, TODAY, DEC, CATS, BILLS);
  assert.deepEqual([p.elapsed, p.days], [16, 31]);
  assert.deepEqual(p.everyday, { plan: 23000, spent: 11000, expected: 11871, diff: 871 });
  assert.deepEqual(p.spending, { plan: 18500, spent: 8500, expected: 9548, diff: 1048 });
  assert.deepEqual(p.worst, { id: 'eating-out', name: 'Eating out', over: 2026 });
});

test('pace: no category over plan', () => {
  assert.equal(pace(PLAN, [], TODAY, DEC, CATS, BILLS).worst, null);
});

test('bills check: late first, then due by date, then paid; bills not due this period left out', () => {
  const list = billsCheck(BILLS, TXNS, DEC, TODAY);
  assert.deepEqual(list.map((b) => [b.bill.name, b.state, b.date]), [
    ['Vodafone', 'late', '2026-12-10'],
    ['Spotify', 'due', '2026-12-20'],
    ['Rent', 'paid', '2026-12-01'],
    ['BVG', 'paid', '2026-12-15'],
  ]);
  assert.equal(list.find((b) => b.bill.name === 'Rent').paidCents, 78000);
});

test('a bill a day or two after its date is still due, not late', () => {
  const [b] = billsCheck([BILLS[3]], [], DEC, '2026-12-13');
  assert.equal(b.state, 'due');
});

test('payday steps: one move per Space, adding up to the income', () => {
  const steps = paydaySteps(PLAN);
  assert.deepEqual(steps.map((s) => [s.id, s.cents]), [['bills', 95000], ['everyday', 23000], ['spending', 18500], ['buffer', 11000], ['savings', 65900]]);
  assert.equal(steps.reduce((s, x) => s + x.cents, 0), 213400);
});

test('Monday steps: this week’s amounts, leaving out a Space with nothing to move', () => {
  assert.deepEqual(weekSteps({ everyday: { allowance: 5056 }, spending: { allowance: 4300 } }).map((s) => [s.id, s.cents]), [['everyday', 5056], ['spending', 4300]]);
  assert.deepEqual(weekSteps({ everyday: { allowance: 0 }, spending: { allowance: 4300 } }).map((s) => s.id), ['spending']);
});

test('ticks are saved per pay period, and only the last 3 periods are kept', () => {
  let c = toggleCheck({}, '2026-12', 'payday', 'bills');
  assert.equal(isTicked(c, '2026-12', 'payday', 'bills'), true);
  assert.equal(isTicked(c, '2026-11', 'payday', 'bills'), false);
  c = toggleCheck(c, '2026-12', 'week-2026-12-14', 'everyday');
  assert.equal(isTicked(c, '2026-12', 'week-2026-12-14', 'everyday'), true);
  c = toggleCheck(c, '2026-12', 'payday', 'bills');
  assert.equal(isTicked(c, '2026-12', 'payday', 'bills'), false);
  ['2026-09', '2026-10', '2026-11'].forEach((k) => { c = toggleCheck(c, k, 'payday', 'bills'); });
  assert.deepEqual(Object.keys(c).sort(), ['2026-10', '2026-11', '2026-12']);
});

test('month result: kept when Everyday and Spending money stay within the plan', () => {
  const nov = [tx('2026-11-03', -20000, 'groceries', 'REWE'), tx('2026-11-10', -15000, 'shopping', 'Zalando'), tx('2026-11-01', -78000, 'rent', 'Haus')];
  const r = periodResult(PLAN, nov, CATS, BILLS);
  assert.equal(r.kept, true);
  assert.deepEqual([r.everyday.spent, r.spending.spent, r.bills.spent, r.unspent], [20000, 15000, 78000, 6500]);
  const oct = periodResult(PLAN, [tx('2026-10-03', -25000, 'groceries', 'REWE')], CATS, BILLS);
  assert.equal(oct.kept, false);
  assert.equal(oct.everyday.ok, false);
});

test('months kept in a row, newest first; a month with no statements ends the count', () => {
  const k = { kept: true }; const no = { kept: false };
  assert.equal(streak([k, k, no, k]), 2);
  assert.equal(streak([k, null, k]), 1);
  assert.equal(streak([no, k]), 0);
  assert.equal(streak([]), 0);
});
