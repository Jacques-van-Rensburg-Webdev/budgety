// Plan: your monthly plan in five Spaces, what goes in each, how to set it up in your bank, the
// budget by category, months kept so far, and how the plan is worked out.

import { SPACES, sorterPercents } from '../plan.js';
import { periodResult, streak } from '../track.js';
import { FREQUENCIES } from '../recurring.js';
import { splitBar } from '../charts.js';
import { money } from '../money.js';
import { addMonth, deDate, monthName, period, periodOf, todayIso } from '../dates.js';
import { allTxns, bills, categories, currentPlan, settings, txnsBetween } from '../data.js';
import { ICON, empty, esc, win } from '../ui.js';

const HISTORY = 6;   // finished pay periods shown under "Keeping the plan"

const ordinal = (n) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suffix}`;
};
const dayOf = (iso) => Number(iso.slice(8, 10));
const settingsBtn = '<button type="button" class="btn sm" data-act="goto-split">Plan settings…</button>';

// The finished pay periods before the current one, newest first: { key, result } (result null
// when there are no statements for that period).
export function pastResults(plan, n = HISTORY) {
  const payday = settings().paydayDayOfMonth;
  const cats = categories();
  const b = bills();
  const now = periodOf(todayIso(), payday).key;
  return Array.from({ length: n }, (_, i) => {
    const p = period(addMonth(now, -(i + 1)), payday);
    const txns = txnsBetween(p.start, p.end);
    return { key: p.key, result: txns.length ? periodResult(plan, txns, cats, b) : null };
  });
}

function summaryWindow(plan, avg) {
  const s = settings();
  const pcts = sorterPercents(plan);
  const parts = SPACES.map((x) => ({ label: x.name, cents: plan[x.id], color: x.color }));
  const wants = plan.trimPercent
    ? `Your wants are trimmed by ${plan.trimPercent}% to <b>${esc(money(plan.spending))}</b> a month, so you can still put <b>${esc(money(plan.savings))}</b> into savings.`
    : `Your wants get <b>${esc(money(plan.spending))}</b> a month, so you can put <b>${esc(money(plan.savings))}</b> into savings every month.`;
  const short = avg.days && avg.days < 60
    ? `<div class="info small">This plan is based on only ${avg.days} days of statements. Import 3 months or more for a better one.</div>` : '';
  return win('Your monthly plan', '<span>For an income of</span>'
    + `<div class="lcd medium">${esc(money(plan.income))}</div>`
    + `<span>Bills and everyday needs stay as they are. ${wants}</span>`
    + splitBar(parts, `Plan for ${money(plan.income)}: ${parts.map((p) => `${p.label} ${money(p.cents)}`).join(', ')}`)
    + `<div class="split-legend">${SPACES.map((x) => `<div class="stack"><span class="row small"><span class="dot" style="background:var(--cat-${x.color})" aria-hidden="true"></span><span class="ellipsis">${esc(x.name)}</span></span><span class="b num">${esc(money(plan[x.id]))}</span><span class="xs muted">${pcts[x.id]}%</span></div>`).join('')}</div>`
    + short
    + `<div class="row between"><span class="small muted">${s.savingsMode === 'fixed' ? `Save at least ${esc(money(plan.saveMin))}` : `Save at least ${esc(s.savingsValue)}%`} · buffer ${esc(s.bufferPercent)}%</span>${settingsBtn}</div>`,
  { icon: ICON.cash, status: avg.from ? `Based on your statements from ${deDate(avg.from)} to ${deDate(avg.to)}` : 'No statements yet' });
}

const item = (name, right) => `<div class="row between plan-item"><span class="ellipsis">${name}</span><span class="num">${right}</span></div>`;

function spacesWindow(plan) {
  const confirmed = bills().filter((b) => b.status === 'confirmed').sort((a, b) => b.monthlyShareCents - a.monthlyShareCents);
  const needs = plan.cats.filter((c) => c.need);
  const wants = plan.cats.filter((c) => !c.need);
  const group = (space, extra, text, items) => `<fieldset class="group"><legend class="b">${esc(space.name)}</legend><div class="stack gap-4">`
    + `<div class="row between"><span class="lcd sm">${esc(money(plan[space.id]))}</span><span class="small muted right">a month${extra ? `<br>${extra}` : ''}</span></div>`
    + `<span class="small">${text}</span>${items}</div></fieldset>`;
  const billItems = confirmed.length
    ? confirmed.map((b) => item(esc(b.name), `${esc(money(b.expectedCents))}${b.frequency === 'monthly' ? (b.nextExpected ? ` · around the ${ordinal(dayOf(b.nextExpected))}` : '') : ` · ${esc(FREQUENCIES[b.frequency].label.toLowerCase())}`}`)).join('')
    : '<span class="xs muted">No confirmed bills yet. Confirm the suggested ones in Bills.</span>';
  const catItems = (list) => (list.length ? list.map((c) => item(esc(c.name), `${c.planCents !== c.nowCents ? `<span class="muted">${esc(money(c.nowCents))} → </span>` : ''}${esc(money(c.planCents))}`)).join('') : '<span class="xs muted">Nothing here in your statements yet.</span>');
  const [bills_, everyday, spending, buffer, savings] = SPACES;
  return win('Your five Spaces',
    group(bills_, '', 'Rent, subscriptions, phone, insurance and every fixed cost below. Point your direct debits, standing orders and subscriptions at this Space.', billItems)
    + group(everyday, `≈ ${esc(money(plan.weeklyEveryday))} a week`, 'Groceries, transport, health and other needs that vary.', catItems(needs))
    + group(spending, `≈ ${esc(money(plan.weeklySpending))} a week`, 'Eating out, shopping, hobbies, going out. When it’s gone, it’s gone.', catItems(wants))
    + group(buffer, '', 'Yearly bills, gifts, repairs, surprises. Top it up; don’t raid savings.', '')
    + group(savings, '', `At least ${esc(money(plan.saveMin))}, plus whatever the other Spaces don’t need.`, ''),
  { grey: true });
}

function bankWindow(plan) {
  const pcts = sorterPercents(plan);
  const biggest = bills().filter((b) => b.status === 'confirmed').sort((a, b) => b.monthlyShareCents - a.monthlyShareCents)[0];
  const moves = SPACES.map((x) => `<b>${esc(money(plan[x.id]))}</b> to ${esc(x.name)}`).join(', ');
  const sorter = SPACES.map((x) => `${pcts[x.id]}% ${esc(x.name)}`).join(', ');
  return win('Set it up in your bank', '<ol class="steps">'
    + '<li>Create four Spaces: <b>Bills</b>, <b>Everyday</b>, <b>Spending money</b> and <b>Buffer</b>. Keep using your savings account for <b>Savings</b>.</li>'
    + `<li>On payday, move ${moves}. With N26 Income Sorter that’s ${sorter}.</li>`
    + `<li>Switch your direct debits and standing orders to come out of the Bills Space${biggest ? ` (biggest: ${esc(biggest.name)})` : ''}.</li>`
    + `<li>Every Monday, move this week’s money (about <b>${esc(money(plan.weeklyEveryday))}</b> from Everyday and <b>${esc(money(plan.weeklySpending))}</b> from Spending money) to your main account, and pay by card from there. Home shows the exact amounts.</li>`
    + '<li>Use the Buffer for anything that isn’t monthly. Leave Savings alone; if the Buffer runs dry, spend less from Spending money next month instead.</li>'
    + '</ol>', { grey: true });
}

function categoryWindow(plan) {
  if (!plan.cats.length) return win('Budget by category', empty('No spending in your statements yet.', '<button type="button" class="btn sm" data-act="import-open">Import CSV…</button>'), { grey: true });
  const cut = (c) => (c.planCents < c.nowCents ? `<span class="xs out num">${esc(money(c.planCents - c.nowCents))}</span>` : '');
  const now = plan.cats.reduce((s, c) => s + c.nowCents, 0);
  const planned = plan.cats.reduce((s, c) => s + c.planCents, 0);
  return win('Budget by category', '<span class="small">What each category costs a month now, next to the plan. Fixed costs are in Bills, so these are the parts that vary. A red amount is what the plan cuts.</span>'
    + '<div class="sunken list"><div class="lh cols-plan"><span>Category</span><span class="right">Now</span><span class="right">Plan</span></div>'
    + plan.cats.map((c) => `<div class="lrow cols-plan"><span class="stack"><span class="ellipsis">${esc(c.name)}</span><span class="xs muted">${c.need ? 'Need' : 'Want'}</span></span><span class="num right">${esc(money(c.nowCents))}</span><span class="stack right"><span class="num b">${esc(money(c.planCents))}</span>${cut(c)}</span></div>`).join('')
    + `<div class="lrow cols-plan b"><span>Total</span><span class="num right">${esc(money(now))}</span><span class="num right">${esc(money(planned))}</span></div></div>`
    + '<span class="xs muted">Need or want? Change it in More → Categories.</span>',
  { grey: true });
}

function historyWindow(plan) {
  const past = pastResults(plan);
  const rows = past.filter((p) => p.result);
  if (!rows.length) return win('Keeping the plan', empty('No finished pay periods in your statements yet. Your results show here after your first full month.'), { grey: true });
  const n = streak(past.map((p) => p.result));
  const line = (label, part) => `<span class="xs${part.ok ? ' muted' : ' out'}">${label} ${esc(money(part.spent))} of ${esc(money(part.plan))}</span>`;
  return win('Keeping the plan', `<span class="b">${n ? `You’ve kept the plan ${n} ${n === 1 ? 'month' : 'months'} in a row.` : 'You went over last month. This month is a fresh start.'}</span>`
    + `<div class="sunken list">${rows.map(({ key, result: r }) => `<div class="lrow cols-bill"><span class="stack"><span class="b">${esc(monthName(key))}</span>${line('Everyday', r.everyday)}${line('Spending money', r.spending)}</span>`
      + `<span class="stack right"><span class="tag${r.kept ? ' blue' : ' over-tag'}">${r.kept ? 'Kept' : 'Over'}</span><span class="xs ${r.unspent < 0 ? 'out' : 'in'} num">${r.unspent < 0 ? `${esc(money(-r.unspent))} over` : `${esc(money(r.unspent))} left`}</span></span></div>`).join('')}</div>`
    + '<span class="xs muted">Kept means Everyday and Spending money stayed within today’s plan. Bills aren’t counted: the Buffer covers a bill that went up.</span>',
  { grey: true });
}

function howWindow() {
  return win('How the plan is worked out', '<div class="stack gap-8 small">'
    + '<span><b>Income</b> is the net income you enter in Plan settings.</span>'
    + '<span><b>Now</b> for each category is what it cost a month on average, over the days your statements cover (the last 12 months at most).</span>'
    + '<span><b>Bills</b> are your confirmed bills, with yearly and quarterly ones as their monthly share, rounded up to the next 10 €.</span>'
    + '<span>The plan sets aside savings and the buffer first, pays bills and everyday needs at what they cost now, then fits your wants into what’s left, trimming each one by the same share. Anything left over goes to savings.</span>'
    + '<span>Transfers between your own accounts, savings and income don’t count as spending. Uncategorised spending counts as a want, so give it a category.</span>'
    + '</div>', { grey: true });
}

export function viewPlan() {
  const { plan, avg } = currentPlan();
  if (plan.missing) {
    return win('Your monthly plan', '<div class="info"><span class="b">Add your income</span><span class="small">Enter your net income and payday. Budgety splits it into five Spaces from your bills and what you spend now.</span></div>' + settingsBtn, { icon: ICON.cash });
  }
  if (plan.error) {
    return win('Your monthly plan', `<div class="err" role="alert">${esc(plan.error)}</div><span class="small">Lower your savings or buffer in Plan settings, or check your bills.</span><div class="row">${settingsBtn}<button type="button" class="btn sm" data-act="tab" data-tab="bills">See bills</button></div>`, { icon: ICON.cash });
  }
  if (!allTxns().length) {
    return summaryWindow(plan, avg) + win('Your five Spaces', empty('Import a statement to fill in your Spaces.', '<button type="button" class="btn sm" data-act="import-open">Import CSV…</button>'), { grey: true });
  }
  return summaryWindow(plan, avg) + spacesWindow(plan) + bankWindow(plan) + categoryWindow(plan) + historyWindow(plan) + howWindow();
}
