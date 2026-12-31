// Recurring bills: finding them in the statements, keeping saved bills up to date after an
// import, and the changes to show (price up, missing). No HTML and no storage here.
//
// 1. Money-out transactions are grouped by IBAN (or counterparty), leaving out transfers.
// 2. A group is a bill when it has 3+ payments (2 for yearly) with a regular gap:
//    monthly 28–35 days, quarterly 85–95, yearly 350–380.
// 3. Steady amounts (each within 15% of the median) make it stronger; wider swings still count
//    when the gaps are regular. The expected amount is the average of the last 6 payments.
// 4. Lastschrift, Dauerauftrag or SEPA-Basislastschrift in the text is stronger evidence.
// 5. Groups in spending, savings or income categories are left out, unless the user moved one
//    of the payments into a bill category.

import { addMonths, daysBetween } from './dates.js';

export const FREQUENCIES = {
  monthly: { label: 'Monthly', min: 28, max: 35, months: 1, minPayments: 3 },
  quarterly: { label: 'Quarterly', min: 85, max: 95, months: 3, minPayments: 3 },
  yearly: { label: 'Yearly', min: 350, max: 380, months: 12, minPayments: 2 },
};
const BILL_WORDS = /lastschrift|dauerauftrag|sepa-basis/i;
export const PRICE_CHANGE = 0.05;   // over 5% off the expected amount
export const MISSING_DAYS = 10;     // days past the expected date

const low = (s) => String(s || '').toLowerCase();
// Counterparty names without numbers or punctuation, so "Spotify P72345" and "Spotify P82345" match.
export const nameKey = (s) => low(s).replace(/[^a-zäöüß]+/g, ' ').replace(/\s+/g, ' ').trim();
const whoOf = (t) => t.counterparty || t.description;
export const billKey = (t) => (t.counterpartyIban ? `iban:${t.counterpartyIban}` : `name:${nameKey(whoOf(t))}`);

export const monthlyShare = (cents, frequency) => Math.round(cents / FREQUENCIES[frequency].months);
export const nextDate = (lastSeen, frequency) => addMonths(lastSeen, FREQUENCIES[frequency].months);

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

// The frequency of payments on these dates (sorted), or null when they aren't regular. At most one
// gap in four may be off (a payment moved by a weekend or a holiday).
export function frequencyOf(dates) {
  if (dates.length < 2) return null;
  const gaps = dates.slice(1).map((d, i) => daysBetween(dates[i], d));
  const m = median(gaps);
  const entry = Object.entries(FREQUENCIES).find(([, f]) => m >= f.min && m <= f.max);
  if (!entry) return null;
  const [key, f] = entry;
  if (dates.length < f.minPayments) return null;
  const regular = gaps.filter((g) => g >= f.min && g <= f.max).length;
  return regular / gaps.length >= 0.75 ? key : null;
}

// Bill-shaped groups: money out, not transfers, not in spending / savings / income categories.
function groups(txns, categories) {
  const typeOf = new Map(categories.map((c) => [c.id, c.type]));
  const map = new Map();
  txns.forEach((t) => {
    if (t.amountCents >= 0 || t.isTransfer) return;
    const k = billKey(t);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(t);
  });
  return [...map.entries()].filter(([, list]) => {
    const types = list.map((t) => typeOf.get(t.categoryId) || null);
    if (types.includes('bill')) return true;
    return !types.some((ty) => ty === 'spending' || ty === 'savings' || ty === 'income');
  });
}

// Bills found in the transactions. today: payments that stopped more than a period ago aren't
// suggested.
export function findBills(txns, categories = [], today = null) {
  const found = [];
  groups(txns, categories).forEach(([key, list]) => {
    const sorted = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    // One payment a day is enough to count (a split booking on the same day isn't a new period).
    const byDay = [...new Map(sorted.map((t) => [t.date, t])).values()];
    const frequency = frequencyOf(byDay.map((t) => t.date));
    if (!frequency) return;
    const last = byDay[byDay.length - 1];
    const nextExpected = nextDate(last.date, frequency);
    if (today && daysBetween(addMonths(nextExpected, FREQUENCIES[frequency].months), today) > 0) return;
    const amounts = byDay.map((t) => -t.amountCents);
    const med = median(amounts);
    const steady = amounts.every((a) => Math.abs(a - med) <= med * 0.15);
    const recent = amounts.slice(-6);
    const expectedCents = Math.round(recent.reduce((s, a) => s + a, 0) / recent.length);
    const categoryCounts = new Map();
    byDay.forEach((t) => { if (t.categoryId) categoryCounts.set(t.categoryId, (categoryCounts.get(t.categoryId) || 0) + 1); });
    const categoryId = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    found.push({
      key,
      name: String(whoOf(last)).trim().slice(0, 40),
      counterparty: String(last.counterparty || '').trim(),
      categoryId,
      frequency,
      expectedCents,
      monthlyShareCents: monthlyShare(expectedCents, frequency),
      lastSeen: last.date,
      nextExpected,
      steady,
      directDebit: byDay.some((t) => BILL_WORDS.test(`${t.kind || ''} ${t.description}`)),
      payments: byDay.length,
    });
  });
  // Stronger evidence first.
  return found.sort((a, b) => (b.directDebit - a.directDebit) || (b.steady - a.steady) || (b.expectedCents - a.expectedCents));
}

// The payments of a saved bill: by its key, or by its counterparty name for bills added by hand.
export function paymentsOf(bill, txns) {
  const name = nameKey(bill.counterparty);
  return txns
    .filter((t) => t.amountCents < 0 && !t.isTransfer && (billKey(t) === bill.key || (name && nameKey(whoOf(t)).includes(name))))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Is a transaction a payment to one of the confirmed bills? Same matching as paymentsOf, built
// once for many transactions.
export function billMatcher(bills) {
  const confirmed = bills.filter((b) => b.status === 'confirmed');
  const keys = new Set(confirmed.map((b) => b.key).filter(Boolean));
  const names = confirmed.map((b) => nameKey(b.counterparty)).filter(Boolean);
  return (t) => t.amountCents < 0 && !t.isTransfer && (keys.has(billKey(t)) || names.some((n) => nameKey(whoOf(t)).includes(n)));
}

// After an import: saved bills get their latest payment date, and bills not seen before are
// added as 'suggested'. Dismissed bills stay dismissed. -> { bills, added }
export function refreshBills(bills, txns, categories, { today = null, newId = () => Math.random().toString(36).slice(2, 10) } = {}) {
  const found = findBills(txns, categories, today);
  const out = bills.map((b) => {
    const pays = paymentsOf(b, txns);
    const last = pays[pays.length - 1];
    if (!last || (b.lastSeen && last.date <= b.lastSeen)) return b;
    return { ...b, lastSeen: last.date, nextExpected: nextDate(last.date, b.frequency) };
  });
  const added = [];
  found.forEach((f) => {
    if (out.some((b) => b.key === f.key || (b.counterparty && nameKey(b.counterparty) === nameKey(f.counterparty) && nameKey(f.counterparty)))) return;
    const bill = { id: newId(), ...f, status: 'suggested' };
    delete bill.payments;
    added.push(bill);
  });
  return { bills: [...out, ...added], added };
}

// What to ask about confirmed bills: a price change on the latest payment (steady bills only),
// or a payment more than 10 days late. Answered questions (priceAck, missingAck) aren't asked again.
export function billChanges(bills, txns, today) {
  const changes = [];
  bills.filter((b) => b.status === 'confirmed').forEach((b) => {
    const pays = paymentsOf(b, txns);
    const last = pays[pays.length - 1];
    if (last && b.steady !== false && b.priceAck !== last.id) {
      const paid = -last.amountCents;
      if (Math.abs(paid - b.expectedCents) > b.expectedCents * PRICE_CHANGE) {
        changes.push({ type: 'price', bill: b, from: b.expectedCents, to: paid, txnId: last.id });
      }
    }
    const lastSeen = last && (!b.lastSeen || last.date > b.lastSeen) ? last.date : b.lastSeen;
    const next = lastSeen ? nextDate(lastSeen, b.frequency) : b.nextExpected;
    if (next && daysBetween(next, today) > MISSING_DAYS && b.missingAck !== next) {
      changes.push({ type: 'missing', bill: b, expected: next, late: daysBetween(next, today) });
    }
  });
  return changes;
}

// The bill's monthly share, from a typed amount and frequency.
export const withShare = (bill) => ({ ...bill, monthlyShareCents: monthlyShare(bill.expectedCents, bill.frequency) });

// "Not yet" on a missing bill: not asked again for this expected date.
export const snoozed = (bill, expected) => ({ ...bill, missingAck: expected });
