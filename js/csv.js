// Reading bank statement CSVs: the encoding, the delimiter, the header row (German banks put
// account lines above it), the bank presets, column mapping, and turning rows into transactions.
// No HTML and no storage here.

import { parseAmount } from './money.js';
import { parseDate } from './dates.js';

// ---------- Bytes -> text

// UTF-8, or Windows-1252 when the bytes aren't valid UTF-8. A BOM is dropped.
export function decode(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let text; let encoding = 'UTF-8';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
    encoding = 'Windows-1252';
  }
  return { text: text.replace(/^\uFEFF/, ''), encoding };
}

// Zip (xlsx), PDF and other binary files.
export function looksBinary(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const head = bytes.subarray(0, 1024);
  if (head[0] === 0x50 && head[1] === 0x4b) return true;          // PK: xlsx, zip
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44) return true; // %PD: pdf
  return head.includes(0);
}

// ---------- Text -> rows

// ';' when most lines have one (German banks; amounts there may hold commas), else tab or ','.
export function detectDelimiter(text) {
  const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 40);
  const share = (ch) => lines.filter((l) => l.includes(ch)).length / (lines.length || 1);
  if (share(';') >= 0.5) return ';';
  if (share('\t') >= 0.5) return '\t';
  return ',';
}

// Quoted fields ("a ""b"""), delimiters and line breaks inside quotes, CRLF / LF / CR.
export function parseCsv(text, delimiter) {
  const rows = [];
  let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((f) => f.trim())).filter((r) => r.some((f) => f !== ''));
}

// "Zahlungsempfänger*in" -> "zahlungsempfaengerin", "Betrag (€)" -> "betrag"
export const norm = (s) => String(s || '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]/g, '');

const DATE_WORDS = ['buchungstag', 'buchungsdatum', 'buchung', 'datum', 'date', 'bookingdate', 'valuta', 'wertstellung'];
const AMOUNT_WORDS = ['betrag', 'betrageur', 'amount', 'amounteur', 'umsatz', 'soll', 'haben', 'debit', 'credit'];

// The first row that names a date column and an amount column, with no dates or amounts in it.
export function findHeaderRow(rows) {
  for (let i = 0; i < Math.min(rows.length, 40); i += 1) {
    const cells = rows[i].map(norm);
    if (cells.filter(Boolean).length < 3) continue;
    const hasDate = cells.some((c) => DATE_WORDS.includes(c));
    const hasAmount = cells.some((c) => AMOUNT_WORDS.includes(c) || c.startsWith('betrag') || c.startsWith('amount'));
    const hasValues = rows[i].some((c) => parseDate(c));
    if (hasDate && hasAmount && !hasValues) return i;
  }
  return -1;
}

// ---------- Bank presets: header names (normalised) for each field.
// `needs` must all be in the header row. counterpartyIn: the column for money in, where a bank
// keeps payer and payee apart. cleanCounterparty: the name is cut out of the description.

export const PRESETS = [
  {
    id: 'sparkasse', name: 'Sparkasse',
    needs: ['buchungstag', 'valutadatum', 'beguenstigterzahlungspflichtiger', 'betrag'],
    map: { date: 'buchungstag', amount: 'betrag', description: 'verwendungszweck', counterparty: 'beguenstigterzahlungspflichtiger', iban: ['kontonummeriban', 'kontonummer'], kind: 'buchungstext' },
  },
  {
    id: 'dkb', name: 'DKB',
    needs: ['buchungsdatum', 'zahlungspflichtiger', 'zahlungsempfaengerin'],
    map: { date: 'buchungsdatum', amount: ['betrag', 'betrageur'], description: 'verwendungszweck', counterparty: 'zahlungsempfaengerin', counterpartyIn: 'zahlungspflichtiger', iban: 'iban', kind: 'umsatztyp', status: 'status' },
  },
  {
    id: 'dkb', name: 'DKB',
    needs: ['buchungstag', 'wertstellung', 'auftraggeberbeguenstigter'],
    map: { date: 'buchungstag', amount: ['betrageur', 'betrag'], description: 'verwendungszweck', counterparty: 'auftraggeberbeguenstigter', iban: 'kontonummer', kind: 'buchungstext' },
  },
  {
    id: 'ing', name: 'ING',
    needs: ['buchung', 'valuta', 'auftraggeberempfaenger', 'betrag'],
    map: { date: 'buchung', amount: 'betrag', description: 'verwendungszweck', counterparty: 'auftraggeberempfaenger', kind: 'buchungstext' },
  },
  {
    id: 'commerzbank', name: 'Commerzbank',
    needs: ['buchungstag', 'wertstellung', 'umsatzart', 'buchungstext', 'betrag'],
    map: { date: 'buchungstag', amount: 'betrag', description: 'buchungstext', kind: 'umsatzart' },
    cleanCounterparty: true,
  },
  {
    id: 'n26', name: 'N26',
    needs: ['amounteur'],
    map: { date: ['bookingdate', 'date'], amount: 'amounteur', description: 'paymentreference', counterparty: ['partnername', 'payee'], iban: ['partneriban', 'accountnumber'], kind: ['type', 'transactiontype'] },
  },
];

export const FIELDS = ['date', 'amount', 'debit', 'credit', 'description', 'counterparty', 'iban'];
export const FIELD_LABELS = { date: 'Date', amount: 'Amount', debit: 'Money out (debit)', credit: 'Money in (credit)', description: 'Description', counterparty: 'Counterparty', iban: 'IBAN' };

const indexOf = (headers, names) => {
  const list = Array.isArray(names) ? names : [names];
  for (const n of list) {
    const i = headers.indexOf(n);
    if (i !== -1) return i;
  }
  return -1;
};

const emptyMapping = () => ({ date: -1, amount: -1, debit: -1, credit: -1, description: -1, counterparty: -1, counterpartyIn: -1, iban: -1, kind: -1, status: -1, cleanCounterparty: false });

export function matchPreset(headers) {
  const h = headers.map(norm);
  return PRESETS.find((p) => p.needs.every((n) => h.includes(n))) || null;
}

export function presetMapping(preset, headers) {
  const h = headers.map(norm);
  const m = emptyMapping();
  Object.entries(preset.map).forEach(([field, names]) => { m[field] = indexOf(h, names); });
  m.cleanCounterparty = Boolean(preset.cleanCounterparty);
  return m;
}

// For an unknown bank: a best guess by header words, which the user checks in the dialog.
export function guessMapping(headers) {
  const h = headers.map(norm);
  const find = (words, skip = []) => h.findIndex((c, i) => !skip.includes(i) && words.some((w) => c === w || c.startsWith(w)));
  const m = emptyMapping();
  m.date = find(['buchungstag', 'buchungsdatum', 'bookingdate', 'buchung', 'datum', 'date']);
  if (m.date === -1) m.date = find(['valuta', 'wertstellung']);
  m.amount = find(['betrag', 'amount', 'umsatz']);
  if (m.amount === -1) {
    m.debit = find(['soll', 'ausgang', 'debit', 'belastung']);
    m.credit = find(['haben', 'eingang', 'credit', 'gutschrift']);
  }
  m.description = find(['verwendungszweck', 'paymentreference', 'beschreibung', 'description', 'buchungstext', 'text']);
  m.counterparty = find(['empfaenger', 'beguenstigter', 'auftraggeber', 'zahlungsempfaenger', 'payee', 'partner', 'name'], [m.description]);
  m.iban = find(['iban', 'kontonummer', 'accountnumber']);
  if (m.counterparty === -1) m.cleanCounterparty = true;
  return m;
}

// Date and an amount (or a debit or credit column) are needed to import.
export const mappingReady = (m) => m.date !== -1 && (m.amount !== -1 || m.debit !== -1 || m.credit !== -1);

// ---------- Reading a whole file

// -> { error } or { encoding, delimiter, headers, rows (data rows), preset, mapping }
export function analyse(input) {
  if (typeof input !== 'string' && looksBinary(input)) return { error: 'This isn’t a CSV file. Export your statement as CSV and try again.' };
  const { text, encoding } = typeof input === 'string' ? { text: input.replace(/^\uFEFF/, ''), encoding: 'UTF-8' } : decode(input);
  if (!text.trim()) return { error: 'This file is empty.' };
  const delimiter = detectDelimiter(text);
  const all = parseCsv(text, delimiter);
  if (all.every((r) => r.length < 2)) return { error: 'This isn’t a CSV file: it has no columns.' };
  const headerIndex = findHeaderRow(all);
  if (headerIndex === -1) return { error: 'Budgety couldn’t find the column names (like Buchungstag and Betrag) in this file.' };
  const headers = all[headerIndex];
  const rows = all.slice(headerIndex + 1);
  if (!rows.length) return { error: 'This file has column names but no transactions.' };
  const preset = matchPreset(headers);
  const mapping = preset ? presetMapping(preset, headers) : guessMapping(headers);
  return { encoding, delimiter, headers, rows, preset: preset ? preset.name : null, mapping };
}

// ---------- Rows -> transactions

// A short stable hash (cyrb53) as base 36.
export function hash(str) {
  let h1 = 0xdeadbeef; let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
export const cleanIban = (s) => String(s || '').replace(/\s/g, '').toUpperCase();

// Commerzbank and unknown banks: the name is the start of the booking text.
export function counterpartyFrom(text) {
  const cut = tidy(text).split(/\s(?:End-to-End|Karte\s|Kartenzahlung|Mandatsref|Gl(?:ae|ä)ubiger|SEPA|IBAN|BIC|KD-?NR|Kundenref|Ref\.|\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{2,4})/i)[0];
  return cut.slice(0, 40).trim();
}

export const txnKey = (t) => [t.date, t.amountCents, tidy(t.description).toLowerCase(), tidy(t.counterparty).toLowerCase()].join('|');

// -> { txns, skipped }. Rows without a date or amount, and pending ones, are skipped.
// Identical rows in one file (two coffees, same café, same day) get -2, -3 … so both are kept,
// and the same file always gives the same ids, so importing it again adds nothing.
export function toTransactions(rows, m, { importId = '', ownIbans = [] } = {}) {
  const cell = (r, i) => (i >= 0 ? tidy(r[i]) : '');
  const own = new Set(ownIbans.map(cleanIban).filter(Boolean));
  const seen = new Map();
  const txns = [];
  let skipped = 0;
  rows.forEach((r) => {
    const date = parseDate(cell(r, m.date));
    let amountCents;
    if (m.amount >= 0) amountCents = parseAmount(cell(r, m.amount));
    else {
      const out = m.debit >= 0 && cell(r, m.debit) ? Math.abs(parseAmount(cell(r, m.debit))) : 0;
      const inn = m.credit >= 0 && cell(r, m.credit) ? Math.abs(parseAmount(cell(r, m.credit))) : 0;
      amountCents = (m.debit >= 0 && cell(r, m.debit)) || (m.credit >= 0 && cell(r, m.credit)) ? inn - out : NaN;
    }
    const pending = /vorgemerkt|pending/i.test(cell(r, m.status));
    if (!date || Number.isNaN(amountCents) || pending) { skipped += 1; return; }
    const description = cell(r, m.description);
    let counterparty = amountCents > 0 && m.counterpartyIn >= 0 ? cell(r, m.counterpartyIn) : cell(r, m.counterparty);
    if (!counterparty && (m.cleanCounterparty || m.counterparty < 0)) counterparty = counterpartyFrom(description);
    const counterpartyIban = cleanIban(cell(r, m.iban));
    const t = { date, amountCents, description, counterparty, kind: cell(r, m.kind) };
    const base = hash(txnKey(t));
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    txns.push({
      id: n === 1 ? base : `${base}-${n}`,
      ...t,
      ...(counterpartyIban ? { counterpartyIban } : {}),
      categoryId: null,
      categorySource: null,
      isTransfer: Boolean(counterpartyIban && own.has(counterpartyIban)),
      importId,
    });
  });
  return { txns, skipped };
}
