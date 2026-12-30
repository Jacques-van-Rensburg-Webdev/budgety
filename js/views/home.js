// Home: money left until payday (and per day), the salary split bar, budgets near or over the
// limit, and how many transactions need a category.

import { computeSplit, daysLeft, perDay } from '../split.js';
import { budgets, NEAR_BUDGET, spentForSplit } from '../stats.js';
import { splitBar } from '../charts.js';
import { money } from '../money.js';
import { deDate, addDays, periodOf, todayIso } from '../dates.js';
import { allTxns, bills, categories, settings, txnsBetween } from '../data.js';
import { ICON, esc, empty, progress, win } from '../ui.js';

const welcome = () => win('Welcome to Budgety',
  '<div class="info"><span class="b">Start with a bank statement</span>'
  + '<span class="small">Export a CSV from your bank (Sparkasse, N26, DKB, ING, Commerzbank or any other), then import it. Budgety sorts it into categories and finds your bills.</span></div>'
  + '<button type="button" class="btn primary big" data-act="import-open">Import CSV…</button>'
  + '<span class="xs muted">Everything stays on this device. Nothing is sent anywhere.</span>',
  { icon: ICON.cash });

function moneyLeft(s, split, spent, p) {
  const today = todayIso();
  const payday = addDays(p.end, 1);
  if (split.missing) {
    return win('Money left', '<div class="info"><span class="b">Add your salary</span><span class="small">Enter your net salary and payday, and Budgety splits it into bills, savings and spending money.</span>'
      + '<button type="button" class="btn sm" data-act="goto-split">Salary and split…</button></div>', { icon: ICON.cash });
  }
  if (split.error) return win('Money left', `<div class="err" role="alert">${esc(split.error)}</div><button type="button" class="btn sm" data-act="tab" data-tab="bills">See bills</button>`, { icon: ICON.cash });
  const days = daysLeft(today, p);
  const left = split.spending - spent;
  const day = perDay(split.spending, spent, days);
  return win('Money left', '<span>Spending money left until payday:</span>'
    + `<div class="lcd">${esc(money(left))}</div>`
    + `<div class="row between"><span class="lcd sm${day < 0 ? ' red' : ''}">${esc(money(day))} a day</span><span class="small muted right">${days} ${days === 1 ? 'day' : 'days'} to payday<br>${esc(deDate(payday))}</span></div>`
    + `<span class="small muted">Spent ${esc(money(spent))} of ${esc(money(split.spending))} since ${esc(deDate(p.start))}. Bills and savings aren’t counted here.</span>`
    + (left < 0 ? '<div class="err">You’ve spent more than your spending money for this pay period.</div>' : ''),
  { icon: ICON.cash, status: `Pay period ${deDate(p.start)} – ${deDate(p.end)}` });
}

export function splitWindow(split) {
  if (split.missing || split.error) return '';
  const parts = [
    { label: 'Bills', cents: split.bills, color: 1 },
    { label: 'Savings', cents: split.savings, color: 3 },
    { label: 'Spending', cents: split.spending, color: 2 },
  ];
  const pct = (c) => Math.round((c / split.salary) * 100);
  return win('Salary split',
    splitBar(parts, `Salary ${money(split.salary)}: bills ${money(split.bills)}, savings ${money(split.savings)}, spending ${money(split.spending)}`)
    + `<div class="split-legend">${parts.map((p) => `<div class="stack"><span class="row small"><span class="dot" style="background:var(--cat-${p.color})" aria-hidden="true"></span>${p.label}</span><span class="b num">${esc(money(p.cents))}</span><span class="xs muted">${pct(p.cents)}%</span></div>`).join('')}</div>`,
  { grey: true, status: `Net salary ${money(split.salary)} · bills include the ${esc(settings().bufferPercent)}% buffer` });
}

function budgetWindow(txns, cats) {
  const all = budgets(txns, cats);
  const near = all.filter((b) => b.pct >= NEAR_BUDGET);
  let body;
  if (!all.length) body = empty('No budgets set yet.', '<button type="button" class="btn sm" data-act="goto-categories">Set budgets in Categories…</button>');
  else if (!near.length) body = empty(`All ${all.length} budgets are under ${NEAR_BUDGET}%.`);
  else {
    body = near.map((b) => `<div class="stack gap-4"><div class="row between"><span class="row">${esc(b.cat.icon || '')} <span class="b">${esc(b.cat.name)}</span>${b.pct > 100 ? ' <span class="tag over-tag">Over</span>' : ''}</span>`
      + `<span class="small num ${b.pct > 100 ? 'out' : 'warn-text'}">${esc(money(b.spent))} of ${esc(money(b.budget))} · ${b.pct}%</span></div>${progress(b.pct, `${b.cat.name} budget`)}</div>`).join('');
  }
  return win('Budgets near the limit', body, { grey: true });
}

export function viewHome() {
  const all = allTxns();
  if (!all.length) return welcome();
  const s = settings();
  const cats = categories();
  const p = periodOf(todayIso(), s.paydayDayOfMonth);
  const txns = txnsBetween(p.start, p.end);
  const split = computeSplit(s, bills());
  const spent = spentForSplit(txns, cats);
  const inbox = all.filter((t) => !t.isTransfer && !t.categoryId).length;
  const inboxWin = win('Uncategorised', inbox
    ? `<button type="button" class="btn big" data-act="inbox"><span class="tag">${inbox}</span> ${inbox === 1 ? 'transaction needs' : 'transactions need'} a category</button><span class="xs muted">Pick a category once and Budgety can remember it for next time.</span>`
    : empty('Every transaction has a category.'), { grey: true });
  return moneyLeft(s, split, spent, p) + splitWindow(split) + budgetWindow(txns, cats) + inboxWin;
}
