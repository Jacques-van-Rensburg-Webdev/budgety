// Reading statements (js/csv.js), with a made-up export from each bank in tests/fixtures/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyse, decode, detectDelimiter, findHeaderRow, mappingReady, parseCsv, toTransactions } from '../js/csv.js';

const fixture = (name) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const OWN = 'DE02 1203 0000 0000 2020 51';
const enc = (s) => new TextEncoder().encode(s);

function load(name) {
  const a = analyse(fixture(name));
  assert.equal(a.error, undefined, a.error);
  return { a, ...toTransactions(a.rows, a.mapping, { importId: 'imp1', ownIbans: [OWN] }) };
}

for (const [file, bank, encoding, delimiter] of [
  ['sparkasse.csv', 'Sparkasse', 'Windows-1252', ';'],
  ['dkb.csv', 'DKB', 'UTF-8', ';'],
  ['ing.csv', 'ING', 'Windows-1252', ';'],
  ['commerzbank.csv', 'Commerzbank', 'UTF-8', ';'],
  ['n26.csv', 'N26', 'UTF-8', ','],
]) {
  test(`${bank} preset: ${file}`, () => {
    const { a, txns, skipped } = load(file);
    assert.equal(a.preset, bank);
    assert.equal(a.encoding, encoding);
    assert.equal(a.delimiter, delimiter);
    assert.equal(txns.length, 88);
    assert.equal(skipped, bank === 'DKB' ? 1 : 0, 'DKB’s pending row is skipped');
    const salary = txns.find((t) => t.amountCents === 280000 && t.date === '2026-12-27');
    assert.ok(salary, 'salary on 27.12.2026');
    assert.match(salary.counterparty, /^Beispiel GmbH/);
    const rent = txns.find((t) => t.date === '2026-12-01' && t.amountCents === -95000);
    assert.match(rent.counterparty, /^Hausverwaltung Schmidt/);
    assert.match(rent.description, /Miete/);
    const baker = txns.find((t) => t.date === '2026-07-09');
    assert.match(baker.counterparty, /^Bäckerei Müller/, 'umlauts survive the encoding');
    const coffees = txns.filter((t) => t.date === '2026-11-14' && t.amountCents === -450);
    assert.equal(coffees.length, 2, 'two identical coffees are both kept');
    assert.notEqual(coffees[0].id, coffees[1].id);
    assert.equal(new Set(txns.map((t) => t.id)).size, txns.length, 'ids are unique');
    if (bank !== 'ING' && bank !== 'Commerzbank') {
      assert.equal(txns.filter((t) => t.isTransfer).length, 6, 'moves to the own savings account are transfers');
    }
  });
}

test('importing the same file twice gives the same ids', () => {
  const one = load('ing.csv').txns.map((t) => t.id);
  const two = load('ing.csv').txns.map((t) => t.id);
  assert.deepEqual(one, two);
});

test('the same statement from two banks reads the same', () => {
  const key = (t) => `${t.date} ${t.amountCents}`;
  assert.deepEqual(load('dkb.csv').txns.map(key), load('n26.csv').txns.map(key));
});

test('quotes, delimiters and line breaks inside quotes', () => {
  assert.deepEqual(parseCsv('a;"b;c";"say ""hi"""\r\n1;"two\nlines";3\n', ';'), [['a', 'b;c', 'say "hi"'], ['1', 'two\nlines', '3']]);
  assert.equal(detectDelimiter('Datum;Betrag\n01.01.2026;-1,50\n'), ';');
  assert.equal(detectDelimiter('Date,Amount\n2026-01-01,-1.50\n'), ',');
});

test('Windows-1252 bytes fall back from UTF-8; a BOM is dropped', () => {
  assert.deepEqual(decode(new Uint8Array([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72])), { text: 'Müller', encoding: 'Windows-1252' });
  assert.equal(decode(enc('\uFEFFMüller')).text, 'Müller');
});

test('the header row is found below account lines', () => {
  const rows = parseCsv('Konto;DE00\nZeitraum;01.01.2026 - 31.01.2026\n\nDatum;Text;Betrag\n02.01.2026;REWE;-5,00\n', ';');
  assert.equal(findHeaderRow(rows), 2);
});

test('an unknown bank gets a guessed mapping, with debit and credit columns', () => {
  const a = analyse(enc('Datum;Empfänger;Beschreibung;Soll;Haben\n02.01.2026;REWE;Einkauf;12,50;\n03.01.2026;Firma;Gehalt;;2.000,00\n'));
  assert.equal(a.preset, null);
  assert.ok(mappingReady(a.mapping));
  const { txns } = toTransactions(a.rows, a.mapping);
  assert.deepEqual(txns.map((t) => [t.amountCents, t.counterparty]), [[-1250, 'REWE'], [200000, 'Firma']]);
});

test('rows without a date or amount are skipped and counted', () => {
  const a = analyse(enc('Datum;Empfänger;Betrag\n02.01.2026;REWE;-5,00\n;Summe;-5,00\n03.01.2026;Lidl;\n'));
  const r = toTransactions(a.rows, a.mapping);
  assert.equal(r.txns.length, 1);
  assert.equal(r.skipped, 2);
});

test('broken files say what went wrong', () => {
  assert.match(analyse(enc('')).error, /empty/);
  assert.match(analyse(enc('Buchungstag;Empfänger;Betrag\n')).error, /no transactions/);
  assert.match(analyse(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])).error, /isn’t a CSV/);
  assert.match(analyse(enc('hello world\nthis is a letter\n')).error, /no columns/);
  assert.match(analyse(enc('a;b;c\n1;2;3\n')).error, /column names/);
});
