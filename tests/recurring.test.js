// Recurring bills (js/recurring.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { billChanges, findBills, frequencyOf, refreshBills } from '../js/recurring.js';
import { addDays, addMonths } from '../js/dates.js';
import { BUILTIN_RULES, STARTER_CATEGORIES, applyRules } from '../js/categorise.js';
import { analyse, toTransactions } from '../js/csv.js';

const CATS = STARTER_CATEGORIES;
let n = 0;
const pay = (date, cents, counterparty, extra = {}) => ({ id: `t${(n += 1)}`, date, amountCents: -cents, description: extra.description || '', counterparty, categoryId: null, categorySource: null, isTransfer: false, ...extra });
const series = (start, count, stepMonths, cents, who, extra) => Array.from({ length: count }, (_, i) => pay(addMonths(start, i * stepMonths), typeof cents === 'function' ? cents(i) : cents, who, extra));
const weekly = (start, count, cents, who, extra) => Array.from({ length: count }, (_, i) => pay(addDays(start, i * 7), cents + (i % 3) * 700, who, extra));

test('frequencyOf: monthly, quarterly, yearly, weekly', () => {
  assert.equal(frequencyOf(['2026-01-01', '2026-02-01', '2026-03-03']), 'monthly');
  assert.equal(frequencyOf(['2026-01-01', '2026-02-01']), null, 'monthly needs 3 payments');
  assert.equal(frequencyOf(['2026-01-10', '2026-04-10', '2026-07-10']), 'quarterly');
  assert.equal(frequencyOf(['2025-03-01', '2026-03-01']), 'yearly');
  assert.equal(frequencyOf(['2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22']), null);
});

test('monthly, quarterly and yearly bills are found; weekly groceries are not', () => {
  const txns = [
    ...series('2026-07-01', 6, 1, 95000, 'Hausverwaltung', { description: 'Dauerauftrag Miete' }),
    ...series('2026-01-10', 4, 3, 5508, 'Rundfunk ARD ZDF DRadio'),
    ...series('2025-03-15', 2, 12, 11900, 'ADAC e.V.'),
    ...weekly('2026-07-04', 26, 4500, 'Hans Kiosk'),
  ];
  const bills = findBills(txns, CATS);
  const by = (who) => bills.find((b) => b.counterparty === who);
  assert.equal(bills.length, 3);
  assert.deepEqual([by('Hausverwaltung').frequency, by('Hausverwaltung').monthlyShareCents, by('Hausverwaltung').nextExpected], ['monthly', 95000, '2027-01-01']);
  assert.ok(by('Hausverwaltung').directDebit, 'Dauerauftrag is stronger evidence');
  assert.deepEqual([by('Rundfunk ARD ZDF DRadio').frequency, by('Rundfunk ARD ZDF DRadio').monthlyShareCents], ['quarterly', 1836]);
  assert.deepEqual([by('ADAC e.V.').frequency, by('ADAC e.V.').monthlyShareCents, by('ADAC e.V.').nextExpected], ['yearly', 992, '2027-03-15']);
  assert.equal(by('Hans Kiosk'), undefined);
});

test('regular payments in a spending category are not bills, unless the user moved one into a bill category', () => {
  const groceries = series('2026-07-03', 6, 1, 6000, 'REWE', { categoryId: 'groceries' });
  assert.equal(findBills(groceries, CATS).length, 0);
  groceries[5].categoryId = 'subscriptions';
  assert.equal(findBills(groceries, CATS).length, 1);
});

test('steady amounts; wider swings still count, at the average of the last 6', () => {
  const steady = findBills(series('2026-01-05', 4, 1, 3999, 'Vodafone'), CATS)[0];
  assert.equal(steady.steady, true);
  const swings = [6000, 9000, 7000, 12000, 8000, 7000, 9000];
  const power = findBills(series('2026-01-05', 7, 1, (i) => swings[i], 'Stadtwerke'), CATS)[0];
  assert.equal(power.steady, false);
  assert.equal(power.expectedCents, Math.round((9000 + 7000 + 12000 + 8000 + 7000 + 9000) / 6));
});

test('transfers, money in and stopped payments are left out', () => {
  assert.equal(findBills(series('2026-01-02', 6, 1, 30000, 'Me', { isTransfer: true }), CATS).length, 0);
  assert.equal(findBills(series('2026-01-27', 6, 1, -280000, 'Employer'), CATS).length, 0);
  assert.equal(findBills(series('2025-01-02', 4, 1, 999, 'Old Gym'), CATS, '2026-12-30').length, 0);
});

test('payments are grouped by IBAN when there is one', () => {
  const txns = ['Netflix Intl', 'NETFLIX.COM', 'Netflix International B.V.'].map((who, i) => pay(`2026-0${i + 1}-15`, 1399, who, { counterpartyIban: 'NL91ABNA0417164300' }));
  assert.equal(findBills(txns, CATS).length, 1);
});

test('refreshBills: new ones are suggested once; dismissed ones stay dismissed; confirmed ones move on', () => {
  const txns = [...series('2026-07-03', 5, 1, 1099, 'Spotify AB'), ...series('2026-07-15', 5, 1, 1399, 'Netflix')];
  let ids = 0;
  const newId = () => `b${(ids += 1)}`;
  const first = refreshBills([], txns, CATS, { newId });
  assert.equal(first.added.length, 2);
  assert.ok(first.bills.every((b) => b.status === 'suggested'));
  const saved = first.bills.map((b) => (b.counterparty === 'Netflix' ? { ...b, status: 'dismissed' } : { ...b, status: 'confirmed' }));
  const more = [...txns, pay('2026-12-03', 1099, 'Spotify AB'), pay('2026-12-15', 1399, 'Netflix')];
  const second = refreshBills(saved, more, CATS, { newId });
  assert.equal(second.added.length, 0);
  const spotify = second.bills.find((b) => b.counterparty === 'Spotify AB');
  assert.deepEqual([spotify.status, spotify.lastSeen, spotify.nextExpected], ['confirmed', '2026-12-03', '2027-01-03']);
  assert.equal(second.bills.find((b) => b.counterparty === 'Netflix').status, 'dismissed');
});

test('changes: a price rise over 5%, and a bill 10+ days late', () => {
  const txns = [...series('2026-07-10', 5, 1, 4200, 'Allianz'), pay('2026-12-10', 4800, 'Allianz')];
  const [found] = findBills(txns.slice(0, 5), CATS);
  const bill = { ...found, id: 'x', status: 'confirmed' };
  const changes = billChanges([bill], txns, '2026-12-12');
  assert.equal(changes.length, 1);
  assert.deepEqual([changes[0].type, changes[0].from, changes[0].to], ['price', 4200, 4800]);
  assert.equal(billChanges([{ ...bill, priceAck: changes[0].txnId }], txns, '2026-12-12').length, 0, 'answered once');
  assert.equal(billChanges([bill], txns.slice(0, 5), '2026-12-20').length, 0, 'not yet 10 days late');
  const late = billChanges([bill], txns.slice(0, 5), '2026-12-21');
  assert.deepEqual([late[0].type, late[0].expected], ['missing', '2026-12-10']);
  assert.equal(billChanges([{ ...bill, missingAck: '2026-12-10' }], txns.slice(0, 5), '2026-12-21').length, 0);
});

test('the fixture statement: rent, subscriptions, phone and power are found; groceries are not', () => {
  const a = analyse(new Uint8Array(readFileSync(new URL('./fixtures/sparkasse.csv', import.meta.url))));
  const { txns } = toTransactions(a.rows, a.mapping, { ownIbans: ['DE02120300000000202051'] });
  const names = findBills(applyRules(txns, BUILTIN_RULES, CATS), CATS, '2026-12-30').map((b) => b.counterparty).sort();
  assert.deepEqual(names, ['Hausverwaltung Schmidt', 'Netflix International B.V.', 'Spotify AB', 'Stadtwerke Musterstadt', 'Vodafone GmbH']);
});
