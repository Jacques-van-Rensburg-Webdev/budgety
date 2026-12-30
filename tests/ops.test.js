// Importing and changing saved data (js/ops.js), with an in-memory localStorage, and the
// offline file list in sw.js.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { analyse } from '../js/csv.js';
import * as store from '../js/store.js';
import * as data from '../js/data.js';
import * as ops from '../js/ops.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
beforeEach(() => { mem.clear(); store.reset(); });

const file = (name) => analyse(new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url))));
const importFile = (name) => { const a = file(name); return ops.commitImport({ fileName: name, bankPreset: a.preset, rows: a.rows, mapping: a.mapping }); };

test('importing the same file twice adds nothing the second time', () => {
  const first = importFile('sparkasse.csv');
  assert.equal(first.added, 88);
  assert.equal(data.allTxns().length, 88);
  assert.ok(first.newBills.length >= 4, 'bills are suggested after the import');
  const second = importFile('sparkasse.csv');
  assert.deepEqual([second.added, second.dupes], [0, 88]);
  assert.equal(data.allTxns().length, 88);
  assert.equal(data.imports().length, 2);
  assert.equal(store.keys('txns/').length, 6, 'one entry per month');
});

test('“Apply to all” moves the others and makes a rule the next import uses', () => {
  importFile('ing.csv');
  const kiosk = data.allTxns().find((t) => t.counterparty === 'Bäckerei Müller');
  const r = ops.applyToAll(kiosk.id, 'fun');
  assert.equal(r.count, 5);
  assert.ok(data.allTxns().filter((t) => t.counterparty === 'Bäckerei Müller').every((t) => t.categoryId === 'fun'));
  // A new statement with another visit: the rule puts it in Fun.
  const a = analyse('Buchung;Valuta;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Betrag\n02.01.2027;02.01.2027;Bäckerei Müller;Kartenzahlung;Brötchen;-3,20\n');
  ops.commitImport({ fileName: 'jan.csv', bankPreset: a.preset, rows: a.rows, mapping: a.mapping });
  const jan = data.allTxns().find((t) => t.date === '2027-01-02');
  assert.deepEqual([jan.categoryId, jan.categorySource], ['fun', 'rule']);
  ops.undo(r.undo);
  assert.equal(data.txnById(kiosk.id).categoryId, 'eating-out', 'undo puts it back');
  assert.ok(!data.rules().some((x) => x.id === r.rule.id));
});

test('hand-set categories survive a rule change', () => {
  importFile('n26.csv');
  const rewe = data.allTxns().find((t) => t.counterparty.startsWith('REWE'));
  ops.setCategory([rewe.id], 'gifts');
  ops.saveRule({ match: { field: 'counterparty', contains: 'REWE' }, categoryId: 'eating-out' });
  assert.equal(data.txnById(rewe.id).categoryId, 'gifts');
  assert.ok(data.allTxns().filter((t) => t.counterparty.startsWith('REWE') && t.id !== rewe.id).every((t) => t.categoryId === 'eating-out'));
});

test('merge and delete categories; Income can’t be deleted', () => {
  importFile('n26.csv');
  const groceries = data.allTxns().filter((t) => t.categoryId === 'groceries').length;
  ops.mergeCategory('groceries', 'eating-out');
  assert.ok(!data.categories().some((c) => c.id === 'groceries'));
  assert.ok(data.rules().filter((r) => r.match.contains === 'REWE').every((r) => r.categoryId === 'eating-out'));
  assert.ok(data.allTxns().filter((t) => t.categoryId === 'eating-out').length >= groceries);
  ops.deleteCategory('eating-out', null);
  assert.equal(data.allTxns().filter((t) => t.categoryId === 'eating-out').length, 0);
  assert.equal(ops.deleteCategory('income', null), false);
});

test('own IBANs make transfers', () => {
  importFile('dkb.csv');
  assert.equal(data.allTxns().filter((t) => t.isTransfer).length, 0);
  data.saveSettings({ ownIbans: ['DE02120300000000202051'] });
  ops.markTransfers();
  assert.equal(data.allTxns().filter((t) => t.isTransfer).length, 6);
  assert.ok(!data.bills().some((b) => b.counterparty === 'Max Mustermann' && b.status === 'suggested'), 'the savings move is no longer a suggested bill');
});

test('backup: export and restore', () => {
  importFile('n26.csv');
  const json = ops.exportJson();
  mem.clear(); store.reset();
  assert.equal(data.allTxns().length, 0);
  assert.match(ops.restoreJson('nope'), /isn’t JSON/);
  assert.match(ops.restoreJson('{"a":1}'), /isn’t a Budgety backup/);
  assert.equal(ops.restoreJson(json), null);
  assert.equal(data.allTxns().length, 88);
  assert.match(ops.txnsCsv().split('\r\n')[0], /Datum/);
});

test('sw.js lists every app file, so it all works offline', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const root = new URL('../', import.meta.url);
  const walk = (dir) => readdirSync(new URL(dir, root)).flatMap((f) => (statSync(new URL(`${dir}/${f}`, root)).isDirectory() ? walk(`${dir}/${f}`) : [`${dir}/${f}`]));
  [...walk('js'), ...walk('css'), 'index.html', 'manifest.webmanifest'].forEach((f) => assert.ok(sw.includes(`'${f}'`), `${f} is missing from APP_FILES`));
});
