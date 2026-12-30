// Categories and rules (js/categorise.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILTIN_RULES, STARTER_CATEGORIES, applyRules, categorise, othersLike, ruleFromTxn, ruleMatches, sortRules } from '../js/categorise.js';
import { analyse, toTransactions } from '../js/csv.js';

const CATS = STARTER_CATEGORIES;
const t = (counterparty, amountCents = -1000, extra = {}) => ({ id: counterparty + amountCents, date: '2026-12-01', amountCents, description: '', counterparty, categoryId: null, categorySource: null, isTransfer: false, ...extra });
const userRule = (contains, categoryId, priority = 1, more = {}) => ({ id: `u-${contains}-${priority}`, priority, match: { field: 'counterparty', contains, ...more }, categoryId, createdBy: 'user' });
const cat = (txn, rules = BUILTIN_RULES) => categorise(txn, sortRules(rules), CATS);

test('built-in rules know German merchants, in any case', () => {
  assert.deepEqual(cat(t('REWE Markt GmbH')), { categoryId: 'groceries', categorySource: 'auto' });
  assert.equal(cat(t('rossmann 123')).categoryId, 'shopping');
  assert.equal(cat(t('DB Vertrieb GmbH')).categoryId, 'transport');
  assert.equal(cat(t('Netflix International B.V.')).categoryId, 'subscriptions');
  assert.equal(cat(t('Rundfunk ARD, ZDF, Deutschlandradio')).categoryId, 'utilities');
  assert.equal(cat(t('Amazon Prime Video')).categoryId, 'subscriptions', 'longer names win over “Amazon”');
  assert.equal(cat(t('Amazon EU S.a.r.L.')).categoryId, 'shopping');
});

test('no match goes to the inbox, not a guess', () => {
  assert.deepEqual(cat(t('Hans Wurst Tattoo')), { categoryId: null, categorySource: null });
});

test('income rules only match money in; built-in spending rules skip refunds', () => {
  assert.equal(cat(t('Beispiel GmbH', 280000, { description: 'Lohn/Gehalt 12/2026' })).categoryId, 'income');
  assert.equal(cat(t('Beispiel GmbH', -5000, { description: 'Rückzahlung Gehalt' })).categoryId, null);
  assert.equal(cat(t('REWE Markt GmbH', 1299)).categoryId, null);
});

test('user rules beat built-in ones; then priority decides', () => {
  const rules = [...BUILTIN_RULES, userRule('REWE', 'eating-out', 2), userRule('REWE Markt', 'gifts', 1)];
  assert.deepEqual(cat(t('REWE Markt GmbH'), rules), { categoryId: 'gifts', categorySource: 'rule' });
  assert.equal(cat(t('REWE To Go'), rules).categoryId, 'eating-out');
  assert.equal(sortRules(rules)[0].createdBy, 'user');
});

test('a hand-set category is never overwritten', () => {
  const mine = t('REWE Markt GmbH', -1000, { categoryId: 'fun', categorySource: 'user' });
  assert.deepEqual(cat(mine, [...BUILTIN_RULES, userRule('REWE', 'gifts')]), { categoryId: 'fun', categorySource: 'user' });
  const [after] = applyRules([mine], [userRule('REWE', 'gifts')], CATS);
  assert.equal(after.categoryId, 'fun');
});

test('rules match description, counterparty or IBAN, within an amount range', () => {
  const r1 = { ...userRule('miete', 'rent'), match: { field: 'description', contains: 'Miete' } };
  assert.ok(ruleMatches(r1, t('X', -95000, { description: 'MIETE Dez' })));
  const r2 = { ...userRule('', 'rent'), match: { field: 'iban', contains: 'de89 3704 0044 0532 0130 00' } };
  assert.ok(ruleMatches(r2, t('X', -1, { counterpartyIban: 'DE89370400440532013000' })));
  const r3 = userRule('Amazon', 'gifts', 1, { minCents: 5000, maxCents: 10000 });
  assert.ok(ruleMatches(r3, t('Amazon', -7500)));
  assert.ok(!ruleMatches(r3, t('Amazon', -2000)));
  assert.ok(!ruleMatches(r3, t('Amazon', -20000)));
});

test('rules for a deleted category are ignored', () => {
  assert.equal(categorise(t('REWE'), sortRules([userRule('REWE', 'gone'), ...BUILTIN_RULES]), CATS).categoryId, 'groceries');
});

test('transfers stay out of categories', () => {
  const [x] = applyRules([t('REWE', -100, { isTransfer: true })], BUILTIN_RULES, CATS);
  assert.equal(x.categoryId, null);
});

test('“Apply to all”: the others from the same counterparty, and the rule it makes', () => {
  const list = [t('REWE', -100, { id: 'a' }), t('rewe ', -200, { id: 'b' }), t('Lidl', -300, { id: 'c' }), t('REWE', -400, { id: 'd', categoryId: 'fun' })];
  assert.deepEqual(othersLike(list[0], list, 'fun').map((x) => x.id), ['b']);
  const rule = ruleFromTxn(list[0], 'fun', 'r1');
  const after = applyRules([t('REWE Markt', -5, { id: 'new' })], [rule, ...BUILTIN_RULES], CATS);
  assert.equal(after[0].categoryId, 'fun', 'the next import uses the new rule');
  assert.equal(after[0].categorySource, 'rule');
});

test('the fixture statement: groceries, bills and salary sorted; the rest in the inbox', () => {
  const a = analyse(new Uint8Array(readFileSync(new URL('./fixtures/n26.csv', import.meta.url))));
  const { txns } = toTransactions(a.rows, a.mapping, { ownIbans: ['DE02120300000000202051'] });
  const done = applyRules(txns, BUILTIN_RULES, CATS);
  const by = (who) => done.find((x) => x.counterparty.startsWith(who)).categoryId;
  assert.equal(by('REWE'), 'groceries');
  assert.equal(by('Lidl'), 'groceries');
  assert.equal(by('Netflix'), 'subscriptions');
  assert.equal(by('Vodafone'), 'phone');
  assert.equal(by('Hausverwaltung'), 'rent');
  assert.equal(by('Allianz'), 'insurance');
  assert.equal(by('Beispiel'), 'income');
  assert.equal(by('Bäckerei'), 'eating-out');
  assert.equal(done.filter((x) => !x.isTransfer && !x.categoryId).length, 0);
});
