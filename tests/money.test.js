// Money (js/money.js) and dates (js/dates.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { euro, money, parseAmount, parseEuro, pctChange } from '../js/money.js';
import { addMonths, daysBetween, parseDate, period, periodOf } from '../js/dates.js';

test('euro and money show German amounts', () => {
  assert.equal(euro(123456), '1.234,56');
  assert.equal(money(-4599), '-45,99 €');
  assert.equal(money(0), '0,00 €');
});

test('parseEuro reads typed amounts, never a sign', () => {
  assert.equal(parseEuro('42,45'), 4245);
  assert.equal(parseEuro('1.234,56'), 123456);
  assert.equal(parseEuro('42.45'), 4245);
  assert.equal(parseEuro('€ 12'), 1200);
  assert.ok(Number.isNaN(parseEuro('-5')));
  assert.ok(Number.isNaN(parseEuro('abc')));
});

test('parseAmount reads statement amounts with signs', () => {
  assert.equal(parseAmount('1.234,56'), 123456);
  assert.equal(parseAmount('-45,99'), -4599);
  assert.equal(parseAmount('45,99-'), -4599);
  assert.equal(parseAmount('1234.56'), 123456);
  assert.equal(parseAmount('-1234.56'), -123456);
  assert.equal(parseAmount('+2.800,00 €'), 280000);
  assert.equal(parseAmount('-12,00 EUR'), -1200);
  assert.equal(parseAmount('−7,5'), -750);
  assert.equal(parseAmount('1.234'), 123400);
  assert.equal(Object.is(parseAmount('-0,00'), -0), false);
  assert.ok(Number.isNaN(parseAmount('')));
  assert.ok(Number.isNaN(parseAmount('12,3,4')));
});

test('pctChange', () => {
  assert.equal(pctChange(122, 100), '+22%');
  assert.equal(pctChange(92, 100), '−8%');
  assert.equal(pctChange(5, 0), '');
});

test('parseDate reads the three statement formats', () => {
  assert.equal(parseDate('31.12.2026'), '2026-12-31');
  assert.equal(parseDate('01.02.26'), '2026-02-01');
  assert.equal(parseDate('2026-12-31'), '2026-12-31');
  assert.equal(parseDate('1.2.2026'), '2026-02-01');
  assert.equal(parseDate('31.02.2026'), '');
  assert.equal(parseDate('Buchungstag'), '');
});

test('addMonths stays inside short months; daysBetween', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-11-15', 3), '2027-02-15');
  assert.equal(daysBetween('2026-12-19', '2026-12-31'), 12);
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2, 'not thrown off by the clock change');
});

test('pay periods', () => {
  assert.deepEqual(period('2026-12', 1), { key: '2026-12', start: '2026-12-01', end: '2026-12-31' });
  assert.deepEqual(period('2026-12', 25), { key: '2026-12', start: '2026-11-25', end: '2026-12-24' });
  assert.deepEqual(period('2026-12', 10), { key: '2026-12', start: '2026-12-10', end: '2027-01-09' });
  assert.deepEqual(period('2026-03', 31), { key: '2026-03', start: '2026-02-28', end: '2026-03-30' });
  assert.equal(periodOf('2026-12-27', 25).key, '2027-01');
  assert.equal(periodOf('2026-12-24', 25).key, '2026-12');
  assert.equal(periodOf('2026-12-05', 10).key, '2026-11');
});
