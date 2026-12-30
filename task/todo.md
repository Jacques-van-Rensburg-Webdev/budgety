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
