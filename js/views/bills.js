// Bills: the monthly bills total, confirmed bills, suggested bills to confirm, and changes
// (price up, missing, ended).

import { FREQUENCIES, billChanges } from '../recurring.js';
import { billsSum, withBuffer } from '../split.js';
import { money } from '../money.js';
import { deDate, todayIso } from '../dates.js';
import { allTxns, bills, categories, settings } from '../data.js';
import { ui } from '../ui-state.js';
import { ICON, empty, esc, win } from '../ui.js';

const freq = (f) => FREQUENCIES[f].label;
const byName = (a, b) => a.name.localeCompare(b.name);

function confirmedWindow(list, cats) {
  const byId = new Map(cats.map((c) => [c.id, c]));
  if (!list.length) return win('Confirmed bills', empty('No bills yet. Add the suggested ones below, or add one by hand.'), { grey: true });
  return win('Confirmed bills', `<div class="sunken list">${list.sort(byName).map((b) => {
    const c = byId.get(b.categoryId);
    return `<button type="button" class="lrow cols-bill" data-act="bill-open" data-id="${esc(b.id)}">`
      + `<span class="stack"><span class="b ellipsis">${esc(c?.icon || '🧾')} ${esc(b.name)}</span><span class="xs muted">${esc(freq(b.frequency))}${b.nextExpected ? ` · next ${esc(deDate(b.nextExpected))}` : ''}</span></span>`
      + `<span class="stack right"><span class="num b">${esc(money(b.expectedCents))}</span>${b.frequency === 'monthly' ? '' : `<span class="xs muted num">${esc(money(b.monthlyShareCents))} a month</span>`}</span></button>`;
  }).join('')}</div><span class="xs muted">Tap a bill to change or end it.</span>`, { grey: true, status: `${list.length} ${list.length === 1 ? 'bill' : 'bills'} · ${money(billsSum(list))} a month` });
}

function suggestedWindow(list) {
  const body = list.length
    ? list.map((b) => '<div class="suggest">'
      + `<div class="row between"><span class="tag">New bill</span>${b.directDebit ? '<span class="tag grey">Direct debit</span>' : ''}</div>`
      + `<span>A new recurring payment to <b>${esc(b.name)}</b> was found. Add it to bills?</span>`
      + `<span class="small muted">${esc(freq(b.frequency))} · ${esc(money(b.expectedCents))}${b.steady ? '' : ' on average'} · last paid ${esc(deDate(b.lastSeen))}</span>`
      + `<div class="cols-2"><button type="button" class="btn primary sm" data-act="bill-confirm" data-id="${esc(b.id)}">Add</button><button type="button" class="btn sm" data-act="bill-dismiss" data-id="${esc(b.id)}">Not a bill</button></div>`
      + '</div>').join('')
    : empty('No new bills found. Budgety checks after each import.');
  return win('Suggested bills', body, { grey: true, status: list.length ? `${list.length} to check` : '' });
}

function changesWindow(changes, ended) {
  const rows = changes.map((ch) => {
    const b = ch.bill;
    if (ch.type === 'price') {
      const up = ch.to > ch.from;
      return `<div class="change"><span class="tag${up ? ' over-tag' : ' blue'}">${up ? 'Price up' : 'Price down'}</span>`
        + `<span>Your ${esc(b.name)} payment went ${up ? 'up' : 'down'} from ${esc(money(ch.from))} to ${esc(money(ch.to))}.</span>`
        + `<div class="cols-2"><button type="button" class="btn sm" data-act="price-accept" data-id="${esc(b.id)}" data-cents="${ch.to}" data-txn="${esc(ch.txnId)}">Use ${esc(money(ch.to))}</button><button type="button" class="btn sm" data-act="price-keep" data-id="${esc(b.id)}" data-txn="${esc(ch.txnId)}">Keep ${esc(money(ch.from))}</button></div></div>`;
    }
    return `<div class="change"><span class="tag">Missing</span>`
      + `<span>${esc(b.name)} was due on ${esc(deDate(ch.expected))} and hasn’t been paid (${ch.late} days late). Has this ended?</span>`
      + `<div class="cols-2"><button type="button" class="btn sm" data-act="bill-end" data-id="${esc(b.id)}">Yes, it ended</button><button type="button" class="btn sm" data-act="missing-snooze" data-id="${esc(b.id)}" data-expected="${esc(ch.expected)}">Not yet</button></div></div>`;
  }).join('');
  const endedRows = ended.length
    ? `<span class="sect">Ended</span>${ended.sort(byName).map((b) => `<div class="row between ended-row"><span class="stack"><span>${esc(b.name)}</span><span class="xs muted">${esc(money(b.expectedCents))} · ${esc(freq(b.frequency))}${b.lastSeen ? ` · last paid ${esc(deDate(b.lastSeen))}` : ''}</span></span><button type="button" class="btn sm" data-act="bill-restart" data-id="${esc(b.id)}">Start again</button></div>`).join('')}`
    : '';
  return win('Changes', (rows || empty('No price changes or missing payments.')) + endedRows, { grey: true });
}

export function viewBills() {
  const all = bills();
  const cats = categories();
  const confirmed = all.filter((b) => b.status === 'confirmed');
  const suggested = all.filter((b) => b.status === 'suggested');
  const ended = all.filter((b) => b.status === 'ended');
  const sum = billsSum(all);
  const buffer = settings().bufferPercent;
  const changes = billChanges(all, allTxns(), todayIso());
  const top = win('Monthly bills', '<span>Your bills cost each month:</span>'
    + `<div class="lcd">${esc(money(sum))}</div>`
    + `<span class="small muted">With the ${esc(buffer)}% buffer, the split keeps ${esc(money(withBuffer(sum, buffer)))} for bills. Quarterly and yearly bills count as their monthly share.</span>`
    + (ui.billsChecked !== null ? `<div class="info small">${ui.billsChecked ? `Found ${ui.billsChecked} new ${ui.billsChecked === 1 ? 'bill' : 'bills'}. Check them below.` : 'No new bills found.'}</div>` : '')
    + '<div class="cols-2"><button type="button" class="btn" data-act="bill-new">+ Add a bill</button><button type="button" class="btn" data-act="bills-check">Check for bills</button></div>',
  { icon: ICON.bill });
  return top + confirmedWindow(confirmed, cats) + suggestedWindow(suggested) + changesWindow(changes, ended);
}
