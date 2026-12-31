# Budgety: build log

Built from `SPEC.md` (30.12.2026) in one session, all five phases.

## Phase 1: Shell and design
- [x] Tippy's tokens, styles, win95, grid rules, money, esc, store pattern and sw.js copied
- [x] Four taskbar tabs with hash routing
- [x] Manifest, icons and service worker (active in Chrome; home-screen install still to try on a phone)
- [x] Checked at 390 × 844 in headless Chrome: no sideways scrolling on any screen

## Phase 2: CSV import
- [x] csv.js + tests: 5 bank fixtures, ; and , files, Windows-1252, German amounts and dates
- [x] Import dialog: column mapping, preview of 10 rows, counts
- [x] Same file twice adds nothing (test)
- [x] Transactions list on Spending, newest first, search and filters

## Phase 3: Categories and rules
- [x] categorise.js + tests for rule order and user overrides
- [x] Starter categories, built-in rules, Uncategorised inbox
- [x] "Apply to all" makes a rule the next import uses (test), toast with Undo
- [x] Category tree: add, rename, recolour, icon, budget, merge, delete; rules list: add, edit, delete, reorder

## Phase 4: Bills and split
- [x] recurring.js + tests: monthly, quarterly, yearly found; weekly groceries not
- [x] Bills tab: suggested, confirmed, price change, missing, ended
- [x] split.js + tests: worked example gives 34,58 € a day; parts add up to the cent
- [x] Salary and split settings; Home shows money left and per day

## Phase 5: Charts and polish
- [x] Donut, category list with budget bars, top merchants, 6-month trend
- [x] Split bar and budget warnings on Home
- [x] Empty states everywhere; an error box for every failed import
- [x] JSON export and restore, CSV export, storage use with 80% warning

## Review
- Logic modules: csv, categorise, recurring, split, stats, ops (all tested, 58 tests).
- Added beyond the file list in SPEC.md: data.js, ops.js, stats.js, edit-actions.js,
  views/edit-dialogs.js, share.js, and the transaction `kind` field (booking text, e.g.
  "Lastschrift") used as bill evidence.
- Fixtures are made up in each bank's format, not real exports. Replace them with real ones
  (names and IBANs removed) and check each preset still matches.
- Refunds (money in at a shop) don't reduce spending; built-in rules leave them in the inbox.
- PayPal payments share one IBAN, so subscriptions paid through PayPal may not be found as bills.

---

# Plan: five-Space budget, and help keeping it (approved 30.12.2026, built 31.12.2026)

Based on the "Budget planner" page (30.12.2026). It replaces the three-part salary split
(bills · savings · spending) with five Spaces, then helps you stick to it week by week.

## A. The plan (logic first, in `js/plan.js`, tests in `tests/plan.test.js`)
- [x] Tests first: the planner's example gives Bills 950 €, Everyday 230 €, Spending money
      185 €, Buffer 110 €, Savings 659 € from 2.134 €; the five parts add up to the income to the cent
- [x] Each spending category is a **need** or a **want** (new `need: true|false` field;
      Groceries, Transport, Health = need; Eating out, Shopping, Fun, Gifts, Other = want)
- [x] Order, as in the planner: savings % and buffer % first, then bills (confirmed bills,
      rounded up to 10 €) and needs at what they cost now, then wants fit into what's left,
      each trimmed by the same share. Anything left over goes to Savings
- [x] Error box when bills + needs + savings + buffer come to more than the income
- [x] Weekly amounts: Everyday and Spending money × 12 ÷ 52, rounded to whole euros
- [x] N26 Income Sorter percentages for each Space, adding up to 100%
- [x] "Now" for each category = monthly average over the imported months; Plan = after trimming

## B. Keeping the plan (logic in `js/track.js`, tests in `tests/track.test.js`)
- [x] Tests first for each item below
- [x] **This week** (Monday to Sunday): Everyday and Spending money spent vs. the weekly
      amount, money left and per day. Overspending one week takes it off the rest of the
      pay period (carry-over), so the month still adds up
- [x] **Pay period pace**: for each Space, spent so far vs. where you should be by today
      ("12 € ahead", "30 € over"), and the category that's over its plan the most
- [x] **Bills check**: each bill either paid this period, still due (date), or late
- [x] **Payday checklist**: "Move 950 € to Bills…", one tick per Space, saved for each pay
      period. **Monday checklist**: move 53 € and 43 € to your main account
- [x] **Month result** at the end of each pay period: kept the plan or not, per Space,
      saved this period, and a count of months kept in a row

## C. Screens
- [x] New **Plan** tab (fifth tab; the grid rules allow 5): your plan for X €, the five
      Spaces with what goes in each, "Set it up in your bank" steps, budget by category
      (Now · Plan · Change), how the plan is worked out
- [x] **Home**: This week window at the top (red display: money left this week), then
      pace per Space, the payday or Monday checklist when it's due, and bills check.
      Replaces the old salary split bar
- [x] **More → Salary and split** becomes **Plan settings**: income, payday, savings %,
      buffer %; need/want toggle on each category in the category dialog
- [x] Existing saved settings keep working (savingsValue and bufferPercent carry over)
- [x] New files in `sw.js` APP_FILES; SPEC.md updated (tabs, split section, data model fields)
- [x] Checked at 390 × 844; `npm test` passes

## Not in this plan
- N26 PDF statements (the planner reads them; Budgety reads CSV only). Possible next step
- Tips shown separately from income, and detecting income automatically (Budgety uses the
  salary you type in)

## Note
Tracking is only as current as your last import. Importing a CSV once a week (e.g. Monday,
with the checklist) keeps the week and pace windows right.

## Review
- 29 new tests (plan.test.js 14, track.test.js 15); 78 in all, passing. split.js and its 9
  tests are gone: the plan replaces the three-part split.
- Checked at 390 × 844 in headless Chrome with sample data: no sideways scrolling on Home, Plan
  or More; ticking a checklist item, need/want in the category dialog, and Plan settings all save.
- Changed from the plan: "Budget by category" shows Now and Plan (a cut shows in red under Plan)
  instead of a Change column, which didn't fit at 390 pt. Month results show money "left"
  (unspent Everyday + Spending money) instead of "saved", since moves to savings Spaces are
  transfers Budgety can't see.
- Home hides "Budgets near the limit" and "Uncategorised" when there's nothing to show, to keep
  the new windows near the top.
- Bills found only in spending categories (e.g. BVG in Transport) aren't suggested as bills,
  as before, so they count in Everyday. Move one payment into a bill category to change that.
- Past months are measured against today's plan, not the plan as it was then.
