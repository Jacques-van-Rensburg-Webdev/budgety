// Home: keeping the plan. This week's money, the payday and Monday checklists when they're due,
// the pay period so far, which bills are paid, budgets near the limit, and how many transactions
// need a category.

import { billsCheck, isTicked, pace, paydaySteps, streak, thisWeek, weekSteps } from '../track.js';
import { budgets, NEAR_BUDGET } from '../stats.js';
import { money } from '../money.js';
import { addDays, deDate, deDay, periodOf, todayIso } from '../dates.js';
import { allTxns, bills, categories, checks, currentPlan, settings, txnsBetween } from '../data.js';
import { ICON, esc, empty, progress, win } from '../ui.js';
import { pastResults } from './plan.js';

const PAYDAY_DAYS = 7;   // the payday checklist and last month's result show for the first week

const welcome = () => win('Welcome to Budgety',
  '<div class="info"><span class="b">Start with a bank statement</span>'
  + '<span class="small">Export a CSV from your bank (Sparkasse, N26, DKB, ING, Commerzbank or any other), then import it. Budgety sorts it into categories, finds your bills and makes a plan.</span></div>'
  + '<button type="button" class="btn primary big" data-act="import-open">Import CSV…</button>'
  + '<span class="xs muted">Everything stays on this device. Nothing is sent anywhere.</span>',
  { icon: ICON.cash });

const pct = (spent, of) => (of > 0 ? Math.round((spent / of) * 100) : spent > 0 ? 101 : 0);
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

function weekWindow(w) {
  const part = (name, x) => '<div class="stack gap-4">'
    + `<div class="row between"><span class="b">${name}</span><span class="small num">${esc(money(x.spent))} of ${esc(money(x.allowance))}</span></div>`
    + progress(pct(x.spent, x.allowance), `${name} this week`)
    + `<span class="xs ${x.left < 0 ? 'out' : 'muted'}">${x.left < 0 ? `${esc(money(-x.left))} over this week` : `${esc(money(x.left))} left`}`
    + `${x.carried > 0 ? ` · ${esc(money(x.carried))} less than usual, because you spent more earlier this month` : ''}</span></div>`;
  return win('This week', '<span>Money left to spend this week:</span>'
    + `<div class="lcd">${esc(money(w.left))}</div>`
    + `<div class="row between"><span class="lcd sm${w.perDay < 0 ? ' red' : ''}">${esc(money(w.perDay))} a day</span><span class="small muted right">${days(w.daysLeft)} left<br>until ${esc(deDate(w.end))}</span></div>`
    + part('Everyday', w.everyday) + part('Spending money', w.spending)
    + (w.left < 0 ? '<div class="err">You’ve spent more than this week’s money. Whatever you spend now comes off the rest of the month.</div>' : ''),
  { icon: ICON.cash, status: `Week ${deDay(w.start)} – ${deDate(w.end)}` });
}

function checklist(title, steps, key, list, text) {
  const ticks = checks();
  if (!steps.length || steps.every((s) => isTicked(ticks, key, list, s.id))) return '';
  return `<span class="sect">${title}</span>`
    + steps.map((s) => `<label class="opt"><input type="checkbox" class="ck" data-act="check" data-key="${esc(key)}" data-list="${esc(list)}" data-id="${esc(s.id)}"${isTicked(ticks, key, list, s.id) ? ' checked' : ''}><span>${text(s)}</span></label>`).join('');
}

function todoWindow(plan, w, p, elapsed) {
  const payday = elapsed <= PAYDAY_DAYS
    ? checklist('Payday', paydaySteps(plan), p.key, 'payday', (s) => `Move <b>${esc(money(s.cents))}</b> to ${esc(s.name)}`) : '';
  const week = checklist(`Monday ${deDay(w.start)}`, weekSteps(w), p.key, `week-${w.start}`, (s) => `Move <b>${esc(money(s.cents))}</b> from ${esc(s.name)} to your main account`);
  if (!payday && !week) return '';
  return win('To do', payday + week + '<span class="xs muted">Tick each one when you’ve moved the money in your bank.</span>', { grey: true });
}

function lastMonth(plan, elapsed) {
  if (elapsed > PAYDAY_DAYS) return '';
  const past = pastResults(plan, 12);
  const last = past[0].result;
  if (!last) return '';
  if (last.kept) {
    const n = streak(past.map((x) => x.result));
    return `<div class="info small"><span class="b">You kept the plan last month.</span><span>${esc(money(last.unspent))} of Everyday and Spending money was left: move it to savings.${n > 1 ? ` That’s ${n} months in a row.` : ''}</span></div>`;
  }
  const over = [['Everyday', last.everyday], ['Spending money', last.spending]].filter(([, x]) => !x.ok).map(([name, x]) => `${name} by ${money(x.spent - x.plan)}`).join(' and ');
  return `<div class="info small"><span class="b">Last month went over:</span><span>${esc(over)}. This month is a fresh start.</span></div>`;
}

function paceWindow(plan, pc, p) {
  const part = (name, x) => '<div class="stack gap-4">'
    + `<div class="row between"><span class="b">${name}</span><span class="small num">${esc(money(x.spent))} of ${esc(money(x.plan))}</span></div>`
    + progress(pct(x.spent, x.plan), `${name} this month`)
    + `<span class="xs ${x.diff < 0 ? 'out' : 'in'}">${x.diff < 0 ? `${esc(money(-x.diff))} over plan for today` : `${esc(money(x.diff))} under plan for today`}</span></div>`;
  return win('This pay period', lastMonth(plan, pc.elapsed)
    + part('Everyday', pc.everyday) + part('Spending money', pc.spending)
    + (pc.worst ? `<div class="info small"><span><b>${esc(pc.worst.name)}</b> is ${esc(money(pc.worst.over))} over its plan so far.</span></div>` : '')
    + '<button type="button" class="btn sm" data-act="goto-plan">See your plan…</button>',
  { grey: true, status: `Day ${pc.elapsed} of ${pc.days} · payday ${deDate(addDays(p.end, 1))}` });
}

function billsWindow(list) {
  const tag = (b) => (b.state === 'paid' ? '<span class="tag blue">Paid</span>' : b.state === 'late' ? '<span class="tag over-tag">Late</span>' : '<span class="tag grey">Due</span>');
  const text = (b) => (b.state === 'paid' ? `${money(b.paidCents)} on ${deDate(b.date)}` : b.state === 'late' ? `was due on ${deDate(b.date)}` : `due on ${deDate(b.date)}`);
  const body = list.length
    ? `<div class="sunken list">${list.map((b) => `<div class="lrow cols-bill"><span class="stack"><span class="b ellipsis">${esc(b.bill.name)}</span><span class="xs muted">${esc(text(b))}</span></span>${tag(b)}</div>`).join('')}</div>`
      + (list.some((b) => b.state === 'late') ? '<span class="xs muted">A late bill may just not be in your last import yet. Import a newer statement to check.</span>' : '')
    : empty(bills().some((b) => b.status === 'confirmed') ? 'No bills due this pay period.' : 'No confirmed bills yet.', '<button type="button" class="btn sm" data-act="tab" data-tab="bills">See bills</button>');
  const paid = list.filter((b) => b.state === 'paid').length;
  return win('Bills this month', body, { grey: true, status: list.length ? `${paid} of ${list.length} paid` : '' });
}

function budgetWindow(txns, cats) {
  const near = budgets(txns, cats).filter((b) => b.pct >= NEAR_BUDGET);
  if (!near.length) return '';
  return win('Budgets near the limit', near.map((b) => `<div class="stack gap-4"><div class="row between"><span class="row">${esc(b.cat.icon || '')} <span class="b">${esc(b.cat.name)}</span>${b.pct > 100 ? ' <span class="tag over-tag">Over</span>' : ''}</span>`
    + `<span class="small num ${b.pct > 100 ? 'out' : 'warn-text'}">${esc(money(b.spent))} of ${esc(money(b.budget))} · ${b.pct}%</span></div>${progress(b.pct, `${b.cat.name} budget`)}</div>`).join(''), { grey: true });
}

function planProblem(plan) {
  if (plan.missing) {
    return win('This week', '<div class="info"><span class="b">Add your income</span><span class="small">Enter your net income and payday, and Budgety makes a plan from your bills and spending, then helps you keep it week by week.</span>'
      + '<button type="button" class="btn sm" data-act="goto-split">Plan settings…</button></div>', { icon: ICON.cash });
  }
  return win('This week', `<div class="err" role="alert">${esc(plan.error)}</div><button type="button" class="btn sm" data-act="goto-plan">See your plan</button>`, { icon: ICON.cash });
}

export function viewHome() {
  const all = allTxns();
  if (!all.length) return welcome();
  const today = todayIso();
  const cats = categories();
  const b = bills();
  const p = periodOf(today, settings().paydayDayOfMonth);
  const txns = txnsBetween(p.start, p.end);
  const { plan } = currentPlan();
  const inbox = all.filter((t) => !t.isTransfer && !t.categoryId).length;
  const inboxWin = inbox
    ? win('Uncategorised', `<button type="button" class="btn big" data-act="inbox"><span class="tag">${inbox}</span> ${inbox === 1 ? 'transaction needs' : 'transactions need'} a category</button><span class="xs muted">Uncategorised spending counts as Spending money until you sort it.</span>`, { grey: true })
    : '';
  if (plan.missing || plan.error) return planProblem(plan) + billsWindow(billsCheck(b, txns, p, today)) + budgetWindow(txns, cats) + inboxWin;
  const w = thisWeek(plan, txns, today, p, cats, b);
  const pc = pace(plan, txns, today, p, cats, b);
  return weekWindow(w) + todoWindow(plan, w, p, pc.elapsed) + paceWindow(plan, pc, p) + billsWindow(billsCheck(b, txns, p, today)) + budgetWindow(txns, cats) + inboxWin;
}
