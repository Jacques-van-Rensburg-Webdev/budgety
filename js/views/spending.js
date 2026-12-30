// Spending: the month picker, the category donut with its list (budget bars, change against last
// month), top merchants, the 6-month trend, and the transactions (search, filters, tick to move).

import { byCategory, incomeOf, spendingOf, topMerchants, total } from '../stats.js';
import { familyOf } from '../categorise.js';
import { donut, trend } from '../charts.js';
import { money, pctChange, parseEuro } from '../money.js';
import { addMonth, deDate, monthName, monthShort, period } from '../dates.js';
import { allTxns, categories, settings, txnsBetween } from '../data.js';
import { ui, currentPeriodKey } from '../ui-state.js';
import { ICON, catLabel, categoryOptions, dot, empty, esc, moneyHtml, monthNav, progress, sourceTag, win } from '../ui.js';

export const NONE = '__none';
const payday = () => settings().paydayDayOfMonth;
export const shownMonth = () => ui.month || currentPeriodKey(payday());
const periodTxns = (key) => { const p = period(key, payday()); return txnsBetween(p.start, p.end); };

function categoryWindow(txns, cats, key) {
  const rows = byCategory(txns, cats);
  const spent = total(spendingOf(txns, cats));
  const before = new Map(byCategory(periodTxns(addMonth(key, -1)), cats).map((r) => [r.id, r.cents]));
  const sel = ui.filter.cat === 'all' ? undefined : ui.filter.cat === NONE ? null : ui.filter.cat;
  if (!rows.length) return win('Where it went', empty('No spending this month yet.'), { grey: true });
  const byId = new Map(cats.map((c) => [c.id, c]));
  const slices = rows.map((r) => ({ id: r.id, label: r.id ? byId.get(r.id).name : 'Uncategorised', cents: r.cents, color: r.id ? byId.get(r.id).color : 7 }));
  const chart = donut(slices, {
    centre: money(spent), sub: 'spent', selected: sel,
    label: `Spending ${money(spent)}: ${slices.slice(0, 4).map((s) => `${s.label} ${money(s.cents)}`).join(', ')}${slices.length > 4 ? ' and more' : ''}`,
  });
  const list = rows.map((r) => {
    const c = r.id ? byId.get(r.id) : null;
    const pct = Math.round((r.cents / spent) * 100);
    const change = pctChange(r.cents, before.get(r.id) || 0);
    const budget = c && c.monthlyBudgetCents > 0 ? Math.round((r.cents / c.monthlyBudgetCents) * 100) : null;
    const active = sel === r.id;
    return `<button type="button" class="cat-row${active ? ' is-active' : ''}" data-act="filter-cat" data-cat="${esc(r.id || NONE)}" aria-pressed="${active}">`
      + `<span class="row grow">${catLabel(c)}</span><span class="num b">${esc(money(r.cents))}</span>`
      + `<span class="xs muted cat-row-meta">${pct}% of spending${change ? ` · ${change} on last month` : ''}${budget !== null ? ` · budget ${esc(money(c.monthlyBudgetCents))}` : ''}</span>`
      + (budget !== null ? `<span class="cat-row-bar">${progress(budget, `${c.name} budget used`)}</span>` : '')
      + '</button>';
  }).join('');
  return win('Where it went', `<div class="donut-wrap">${chart}</div><span class="xs muted center">Tap a category to see its transactions.</span><div class="cat-list">${list}</div>`, { status: `${monthName(key)} · ${money(spent)} spent` });
}

function merchantWindow(txns, cats) {
  const top = topMerchants(txns, cats, 5);
  return win('Top merchants', top.length
    ? `<ol class="rank-list">${top.map((m, i) => `<li class="rank-row"><span class="muted">${i + 1}.</span><span class="grow ellipsis">${esc(m.name)} <span class="xs muted">× ${m.count}</span></span><span class="num b">${esc(money(m.cents))}</span></li>`).join('')}</ol>`
    : empty('No spending this month yet.'), { grey: true });
}

function trendWindow(key, cats) {
  const months = Array.from({ length: 6 }, (_, i) => addMonth(key, i - 5)).map((k) => {
    const txns = periodTxns(k);
    return { key: k, label: monthShort(k), spend: total(spendingOf(txns, cats)), income: incomeOf(txns) };
  });
  const chart = trend(months, `Spending and income for the 6 months to ${monthName(key)}`);
  if (!chart) return win('6-month trend', empty('No transactions in these 6 months yet.'), { grey: true });
  return win('6-month trend', chart
    + '<div class="row small legend"><span class="row"><span class="dot" style="background:var(--cat-1)" aria-hidden="true"></span>Spending</span><span class="row"><span class="dot" style="background:var(--cat-3)" aria-hidden="true"></span>Income</span></div>'
    + `<div class="sunken list"><div class="lh cols-trend"><span>Month</span><span>Spent</span><span>In</span></div>${months.map((m) => `<div class="lrow cols-trend"><span>${esc(monthShort(m.key))}</span><span class="num right">${esc(money(m.spend))}</span><span class="num right in">${esc(money(m.income))}</span></div>`).join('')}</div>`,
  { grey: true });
}

// The transactions after the search and filters.
export function filtered(key, cats) {
  const f = ui.filter;
  let list = f.all ? allTxns() : periodTxns(key);
  if (f.cat === NONE) list = list.filter((t) => !t.categoryId && !t.isTransfer);
  else if (f.cat === 'transfer') list = list.filter((t) => t.isTransfer);
  else if (f.cat !== 'all') { const fam = new Set(familyOf(f.cat, cats)); list = list.filter((t) => fam.has(t.categoryId)); }
  if (f.dir === 'out') list = list.filter((t) => t.amountCents < 0);
  if (f.dir === 'in') list = list.filter((t) => t.amountCents > 0);
  const min = parseEuro(f.min);
  if (!Number.isNaN(min)) list = list.filter((t) => Math.abs(t.amountCents) >= min);
  if (f.from) list = list.filter((t) => t.date >= f.from);
  if (f.to) list = list.filter((t) => t.date <= f.to);
  const q = f.q.trim().toLowerCase();
  if (q) list = list.filter((t) => `${t.counterparty} ${t.description} ${t.counterpartyIban || ''}`.toLowerCase().includes(q));
  return list;
}

function txnRow(t, byId) {
  const c = byId.get(t.categoryId);
  const ticked = ui.selected.has(t.id);
  return `<div class="txn-row${ticked ? ' is-ticked' : ''}">`
    + `<label class="txn-check"><input type="checkbox" class="ck" data-act="tick" value="${esc(t.id)}"${ticked ? ' checked' : ''} aria-label="Tick ${esc(t.counterparty || t.description)}"></label>`
    + `<button type="button" class="txn-main" data-act="txn-open" data-id="${esc(t.id)}">`
    + `<span class="stack grow"><span class="b ellipsis">${esc(t.counterparty || t.description || '—')}</span>`
    + `<span class="xs muted row wrap"><span>${esc(deDate(t.date))}</span>${t.isTransfer ? '' : c ? `<span class="row">${dot(c)}${esc(c.name)}</span>` : ''}${sourceTag(t)}</span></span>`
    + `${moneyHtml(t.amountCents, { sign: true })}</button></div>`;
}

function txnWindow(key, cats) {
  const f = ui.filter;
  const byId = new Map(cats.map((c) => [c.id, c]));
  const list = filtered(key, cats);
  const shown = list.slice(0, ui.shown);
  const n = ui.selected.size;
  const filters = '<div class="filters">'
    + `<input class="input" id="f-q" type="search" placeholder="Search name, text or IBAN" aria-label="Search transactions" value="${esc(f.q)}" data-act="filter" data-key="q" autocomplete="off">`
    + `<div class="cols-2"><select class="input" id="f-cat" data-act="filter" data-key="cat" aria-label="Category"><option value="all"${f.cat === 'all' ? ' selected' : ''}>All categories</option>${categoryOptions(cats, f.cat, { none: '' })}<option value="${NONE}"${f.cat === NONE ? ' selected' : ''}>Uncategorised</option><option value="transfer"${f.cat === 'transfer' ? ' selected' : ''}>Transfers</option></select>`
    + `<select class="input" id="f-dir" data-act="filter" data-key="dir" aria-label="Money in or out"><option value="all">In and out</option><option value="out"${f.dir === 'out' ? ' selected' : ''}>Money out</option><option value="in"${f.dir === 'in' ? ' selected' : ''}>Money in</option></select></div>`
    + '<details class="more-filters"' + (f.min || f.from || f.to || f.all ? ' open' : '') + '><summary class="small">Amount and dates</summary><div class="stack gap-8">'
    + `<label class="lab"><span class="small">At least (€)</span><input class="input" id="f-min" inputmode="decimal" placeholder="0,00" value="${esc(f.min)}" data-act="filter" data-key="min"></label>`
    + `<div class="cols-2"><label class="lab"><span class="small">From</span><input class="input" type="date" id="f-from" value="${esc(f.from)}" data-act="filter" data-key="from"></label><label class="lab"><span class="small">To</span><input class="input" type="date" id="f-to" value="${esc(f.to)}" data-act="filter" data-key="to"></label></div>`
    + `<label class="opt"><input type="checkbox" class="ck" id="f-all" data-act="filter" data-key="all"${f.all ? ' checked' : ''}><span>Search all months</span></label>`
    + '</div></details>'
    + (f.q || f.cat !== 'all' || f.dir !== 'all' || f.min || f.from || f.to || f.all ? '<button type="button" class="link" data-act="filter-clear">Clear filters</button>' : '')
    + '</div>';
  const bulk = n ? '<div class="info bulk"><div class="row between"><span class="b">' + `${n} ticked</span><button type="button" class="link" data-act="untick">Untick all</button></div>`
    + '<div class="row"><button type="button" class="btn primary sm grow" data-act="move-open">Move to…</button>'
    + `<button type="button" class="btn sm" data-act="tick-all">Tick all ${list.length}</button></div></div>` : '';
  const rows = shown.length
    ? `<div class="sunken txn-list">${shown.map((t) => txnRow(t, byId)).join('')}</div>`
      + (list.length > shown.length ? `<button type="button" class="btn" data-act="show-more">Show ${Math.min(100, list.length - shown.length)} more</button>` : '')
    : empty(allTxns().length ? 'No transactions match.' : 'No transactions yet. Import a CSV in More.', allTxns().length ? '' : '<button type="button" class="btn sm" data-act="import-open">Import CSV…</button>');
  const sum = list.reduce((s, t) => s + t.amountCents, 0);
  return win('Transactions', filters + bulk + rows, { id: 'txns', status: `${list.length} ${list.length === 1 ? 'transaction' : 'transactions'} · ${money(sum)}` });
}

export function viewSpending() {
  const cats = categories();
  const key = shownMonth();
  const txns = periodTxns(key);
  const p = period(key, payday());
  const nav = win(`Spending — ${monthName(key)}`, monthNav(key, payday(), currentPeriodKey(payday()))
    + `<div class="lcd medium">${esc(money(total(spendingOf(txns, cats))))}</div>`
    + `<span class="small muted">Money out from ${esc(deDate(p.start))} to ${esc(deDate(p.end))}, without transfers and savings.</span>`, { icon: ICON.chart });
  return nav + categoryWindow(txns, cats, key) + merchantWindow(txns, cats) + trendWindow(key, cats) + txnWindow(key, cats);
}

