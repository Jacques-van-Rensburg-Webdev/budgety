# Budgety

A personal monthly budget from bank statement CSVs. Import a statement, and Budgety sorts the
spending into categories, finds your recurring bills, and splits your net income into five
Spaces (Bills, Everyday, Spending money, Buffer, Savings), from payday to payday. Then it helps you
keep that plan: this week's money, the pace of the month, which bills are paid, and payday and
Monday checklists.

Built like Tippy: plain HTML, CSS and JS modules, no build step, no dependencies, Tippy's
Windows 95 look. The full spec is in `SPEC.md`.

## Run it

```
python3 -m http.server 8000
```

Then open http://localhost:8000 and use your browser's device toolbar at 390 × 844.
Press **G** (or add `?grid` to the URL) for the grid overlay.

**Your data stays on this device** (the browser's localStorage, about 5 MB, roughly 15,000
transactions). Nothing is sent anywhere. Download a backup in **More → Export and backup**.

## Tests

```
npm test
```

Runs the CSV, categories, bills, plan, tracking, money, stats and saved-data tests with Node's built-in
test runner (no packages). `tests/fixtures/` has a made-up statement in each bank's export format.

## Tabs

- **Home:** money left this week and per day (Everyday and Spending money), the payday and
  Monday checklists when due, the pay period so far against the plan, bills paid this month,
  budgets at 80% or more, and how many transactions need a category.
- **Plan:** your monthly plan in five Spaces, what goes in each, how to set it up in your bank
  (with N26 Income Sorter shares), the budget by category, and months you kept the plan.
- **Spending:** month picker (pay periods when payday isn't the 1st), the category donut and
  list with budget bars and change against last month, top 5 merchants, the 6-month trend, and
  the transactions: search, filters, tap to change the category, tick several to **Move to…**.
- **Bills:** monthly bills total, confirmed bills, suggested bills (**Add** / **Not a bill**), and
  changes: price up or down, missing payments, ended bills.
- **More:** Import CSV, plan settings, categories (folder tree), rules, export and backup,
  storage use.

## Banks

Sparkasse, N26, DKB (old and new format), ING and Commerzbank are recognised by their column
names (`PRESETS` in `js/csv.js`). Any other bank works through column mapping in the import
dialog. UTF-8 and Windows-1252, `;` or `,`, account lines above the header row, dates as
DD.MM.YYYY, DD.MM.YY or YYYY-MM-DD, amounts like 1.234,56, -45,99, 45,99- or 1234.56.

## Structure

```
index.html                 the page: header (safe area), window column, taskbar, dialog, toast
manifest.webmanifest, sw.js  home-screen install and offline (every file is in APP_FILES)
css/tokens.css             every value (Tippy's, plus the --cat-1…8 colours and chart sizes)
css/styles.css, win95.css  Tippy's shell, grid and Windows 95 components
css/screens.css            Budgety's screens, charts and dialogs
js/app.js                  entry: tabs (#/home, #/plan, #/spending, #/bills, #/more), rendering
js/actions.js              what the buttons do (edit-actions.js for Bills and More)
js/csv.js                  reading statements: encoding, delimiter, header row, bank presets
js/categorise.js           starter categories, built-in rules, matching order
js/recurring.js            finding bills, price changes and missing payments
js/plan.js                 the five-Space plan, monthly averages, Income Sorter shares
js/track.js                keeping the plan: this week, pace, bills check, checklists, results
js/stats.js                spending by category and merchant, budgets, income
js/charts.js               SVG donut, Spaces bar and trend
js/ops.js                  imports, recategorising, merging, rules, bills, backups
js/store.js, js/data.js    saved data on this device, and reading / saving it
js/ui.js, ui-state.js      windows, tags, pickers, toast; what's shown now
js/money.js, dates.js      cents ↔ "1.234,56"; dates and pay periods
js/views/                  home, plan, spending, bills, more and the dialogs
tests/                     node --test suites and fixtures
```

When adding a file to the app, also add it to `APP_FILES` in `sw.js` (a test checks this).
