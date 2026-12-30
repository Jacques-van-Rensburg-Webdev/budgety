// The salary split, payday to payday: bills, savings and spending money, and the money per day
// until payday. No HTML and no storage here.
//
//   bills    = sum of confirmed bills' monthly shares × (1 + buffer)
//   left     = salary − bills
//   savings  = left × savings %, or a fixed amount ("save first")
//   spending = left − savings
//   per day  = (spending − spent so far this period) ÷ days left until payday
//
// Every part is whole cents; the leftover cent goes to savings, so the parts add up to the salary.

import { addDays, daysBetween } from './dates.js';
import { money } from './money.js';

export const DEFAULT_PLAN = { netSalaryCents: 0, paydayDayOfMonth: 1, savingsMode: 'percent', savingsValue: 20, bufferPercent: 5 };
export const TEMPLATE_50_30_20 = 20; // 50% needs, 30% wants, 20% savings

export const billsSum = (bills) => bills.filter((b) => b.status === 'confirmed').reduce((s, b) => s + (b.monthlyShareCents || 0), 0);
export const withBuffer = (cents, bufferPercent) => Math.round((cents * (100 + (Number(bufferPercent) || 0))) / 100);

// -> { error } or { salary, billsRaw, bills, left, savings, spending }. No salary yet -> { missing: true }.
export function computeSplit(plan, bills) {
  const salary = plan.netSalaryCents || 0;
  if (salary <= 0) return { missing: true };
  const billsRaw = billsSum(bills);
  const billsC = withBuffer(billsRaw, plan.bufferPercent);
  if (billsC > salary) return { error: `Your bills with the buffer (${money(billsC)}) come to more than your salary (${money(salary)}).`, bills: billsC, salary };
  const left = salary - billsC;
  let savings;
  let spending;
  if (plan.savingsMode === 'fixed') {
    savings = Math.max(0, Math.round(plan.savingsValue || 0));
    if (savings > left) return { error: 'Your fixed savings are more than what’s left after bills.', bills: billsC, salary };
    spending = left - savings;
  } else {
    const pct = Math.min(100, Math.max(0, Number(plan.savingsValue) || 0));
    spending = Math.floor((left * (100 - pct)) / 100);
    savings = left - spending;
  }
  return { salary, billsRaw, bills: billsC, left, savings, spending };
}

// Days from today until payday (payday itself not counted); today counts as a day left.
export const daysLeft = (today, period) => Math.max(1, daysBetween(today, addDays(period.end, 1)));

// Money per day until payday (can go below zero when overspent).
export const perDay = (spendingCents, spentCents, days) => Math.floor((spendingCents - spentCents) / Math.max(1, days));
