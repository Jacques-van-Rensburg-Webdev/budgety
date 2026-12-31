# Budgety: build spec for Claude Code

30 Dec 2026 · @Jacques van Rensburg

## Overview

Budgety is a personal monthly budgeting app. It reads bank statement CSVs, sorts spending into categories, finds recurring bills, splits net income into five Spaces (Bills, Everyday, Spending money, Buffer, Savings), and helps the user keep that plan week by week.

**Who it’s for:** one person in Germany, paid monthly in euros, who exports statements as CSV from their bank.

**Goals for v1**

- Import a CSV statement in under a minute, with no manual reformatting
- Show where the money went this month, by category and merchant
- Detect recurring bills automatically and build the monthly plan from them
- Help the user keep the plan: this week's money, pace, bills paid, payday and Monday checklists
- Let the user fix any wrong category, and have the app remember the fix

**Non-goals for v1:** direct bank sync, multiple users, shared budgets, investment tracking.

**How to use this spec with Claude Code:** build in the phases at the end, one phase per session. Each phase lists acceptance criteria; don’t start the next phase until they pass. Keep this doc in the repo as `SPEC.md` and point `CLAUDE.md` at it.

## Design style: Tippy’s Windows 95 look

Budgety uses Tippy’s look unchanged: bevelled Windows 95 windows in one column on a teal desktop, red title bars, a taskbar of tabs at the bottom, and DM Sans text. Copy `css/tokens.css`, `css/styles.css`, `css/win95.css` and `design-grid-rules.md` from Tippy, and follow the grid rules for every screen.

**Palette (from Tippy’s tokens)**

| Token | Hex | Use in Budgety |
| --- | --- | --- |
| `--desk` | #0F3D45 | Page background, theme colour |
| `--face` | #E9DFCF | Window and button faces, taskbar |
| `--paper` | #FBF6EE | Big-number displays |
| `--red` / `--red-dk` | #C9302C / #8E1B18 | Title bars, primary buttons, money out, over budget |
| `--green` / `--green-ink` | #2E9E4F / #1E6B35 | Money in, savings, progress bars |
| `--yellow` | #F6B70F | Tags such as “New bill” or “Uncategorised” |
| `--info` | #FCE7A6 | Info boxes and toasts |
| `--blue` | #2C7FB8 | Second chart series, “Rule” tags |
| `--ink` / `--muted` | #1B1B1B / #4A443B | Text |
| `--warn` | #8A4B00 | Near-budget warnings (80%+) |

Add category colours to `tokens.css` as `--cat-1` to `--cat-8`, built from the same palette (red, blue, green, yellow, desk teal, warn brown, shadow #8C8270, red-lt #F08A85). Charts use only these.

**Components to reuse**

- **Window** (`.win` + red `.title`) for every block of a screen. Use `.title.grey` for secondary windows.
- **Red display** (`.lcd`) for the headline numbers: money left this month, spending total, monthly bills.
- **Bevelled buttons** (`.btn`, `.btn.primary`, `.btn.big`) and **sunken inputs** (`.input`).
- **Group boxes** (`.group` with `legend`) to group fields, e.g. the plan settings.
- **Tags** (`.tag`, `.tag.blue`, `.tag.grey`) for category source and bill status.
- **Striped progress bar** (`.progress`) for budget use and savings goals; red stripes when over budget.
- **Folder tree** (`.tree`, `.node`) for categories and subcategories.
- **Dialog overlay** (`.overlay`) for import, editing a transaction and confirming bills; **toast** for “Saved” and “Undo”.
- **Taskbar tabs**: five tabs (Tippy has four; the grid rules allow five), icon above the label.

**Screens and tabs**

| Tab | Windows on it, top to bottom |
| --- | --- |
| Home | This week (red display: money left, plus €/day) · To do (payday and Monday checklists, when due) · This pay period (pace, last month’s result) · Bills this month · Budgets near or over the limit · Uncategorised inbox count |
| Plan | Your monthly plan (income, five Spaces bar) · Your five Spaces · Set it up in your bank · Budget by category · Keeping the plan · How the plan is worked out |
| Spending | Month picker · Category donut · Category list with budget bars · Transactions (search, filter, tap to edit) |
| Bills | Monthly bills total (red display) · Confirmed bills · Suggested bills to confirm · Changes (price up, missing, ended) |
| More | Import CSV · Plan settings · Categories (tree) · Rules · Export and backup · Storage use |

Write all text in plain English, short and specific, like Tippy’s labels (“Log tips…”, “Save as PDF…”). Dates show as DD.MM.YYYY, money as 1.234,56 €.

## Tech stack and architecture

Budgety is built exactly like Tippy: plain HTML, CSS and JS as ES modules, with no build step and no dependencies. Data stays on the device, and nothing is sent anywhere. Reference repo: [Jacques-van-Rensburg-Webdev/tippy](https://github.com/Jacques-van-Rensburg-Webdev/tippy).

| Part | How | Copy from Tippy |
| --- | --- | --- |
| App shell | `index.html` with header, `#screen` content and the taskbar `#tabs`; hash routing (`#/home`, `#/spending`…) | `index.html`, `js/app.js` |
| Rendering | Each view returns an HTML string; `render()` redraws on every tap and keeps fields marked `data-keep` | `js/app.js`, `js/views/` |
| Actions | One click handler reading `data-act` attributes | `js/actions.js` |
| Storage | localStorage under one key, with path-style entries and `get()` / `set()` | `js/store.js` |
| Money | Integer cents, shown the German way (1.234,56) | `js/money.js` (reuse as is) |
| Escaping | Every user or CSV string goes through `esc()` before it reaches HTML | `js/esc.js` |
| CSV parsing | Hand-written parser in `js/csv.js`: quotes, `;` or `,` delimiters, BOM, UTF-8 and Windows-1252 via `TextDecoder` | new |
| Charts | Hand-drawn SVG in `js/charts.js`: donut, bars and a line; no chart library | new |
| Offline and install | `manifest.webmanifest` and `sw.js`; add every new file to `APP_FILES` | `sw.js`, `manifest.webmanifest` |
| Tests | `npm test` runs `node --test tests/*.test.js`; no packages | `package.json`, `tests/` |
| Run it | `python3 -m http.server 8000`, then the device toolbar at 390 × 844 | README |

**Rules for the code**

- Store money as integer cents, never floats. Format only through `money.js`.
- Keep logic out of views: parsing, categorising, bill detection, the plan and tracking it live in plain modules with tests.
- Every new file goes in `sw.js` `APP_FILES`, or it won’t work offline.
- localStorage holds about 5 MB, roughly 15,000 transactions. Show a warning in Settings above 80% use, and offer the JSON export as the backup.

**Files**

```
index.html  manifest.webmanifest  sw.js  package.json  design-grid-rules.md
css/   tokens.css  styles.css  win95.css  screens.css
js/    app.js  actions.js  store.js  money.js  dates.js  esc.js  ui.js  ui-state.js
       csv.js  categorise.js  recurring.js  plan.js  track.js  stats.js  charts.js
js/views/  home.js  plan.js  spending.js  bills.js  more.js  import-dialog.js  txn-dialog.js
tests/ csv.test.js  categorise.test.js  recurring.test.js  plan.test.js  track.test.js  money.test.js
```

## Data model

Seven record types, saved in localStorage through \`store.js\` as in Tippy: \`settings/main\`, \`categories\`, \`rules\`, \`bills\`, \`imports\`, \`checks\` (checklist ticks, the last 3 pay periods), and \`txns/\<YYYY-MM>\` (one entry per month, so a month loads on its own). Every amount is integer cents; negative means money out.

```ts
Transaction {
  id: string            // hash of date + amount + description + counterparty, used to skip duplicates
  date: string          // ISO 'YYYY-MM-DD'
  amountCents: number   // -4599 = €45.99 spent
  description: string   // Verwendungszweck
  counterparty: string  // recipient / sender name
  counterpartyIban?: string
  categoryId: string | null   // null = uncategorised inbox
  categorySource: 'rule' | 'user' | 'auto' | null
  isTransfer: boolean   // own-account moves, excluded from spending
  splitParentId?: string      // set on child rows when a transaction is split
  importId: string
}

Category {
  id, name, color, icon
  parentId?: string     // subcategories
  type: 'bill' | 'spending' | 'savings' | 'income'
  need?: boolean        // spending only: Everyday (true) or Spending money (false); default by id
  monthlyBudgetCents?: number
}

Rule {
  id, priority: number  // user rules sort above built-in ones
  match: { field: 'description' | 'counterparty' | 'iban', contains: string,
           minCents?: number, maxCents?: number }
  categoryId: string
  createdBy: 'user' | 'builtin'
}

RecurringBill {
  id, name, counterparty, categoryId
  frequency: 'monthly' | 'quarterly' | 'yearly'
  expectedCents: number       // average of matched payments
  monthlyShareCents: number   // yearly ÷ 12, quarterly ÷ 3
  lastSeen: string, nextExpected: string
  status: 'suggested' | 'confirmed' | 'dismissed' | 'ended'
}

PlanSettings {
  netSalaryCents, paydayDayOfMonth: number
  savingsMode: 'percent' | 'fixed', savingsValue: number   // at least this % of income, or this amount
  bufferPercent: number       // % of income, default 5
}

Checks { [periodKey]: { payday | 'week-<YYYY-MM-DD>': { [spaceId]: true } } }

Import { id, fileName, bankPreset, importedAt, rowCount, skippedDuplicates }
```

## Feature: CSV import

The user picks a CSV file from **More → Import CSV**. Budgety reads it, shows a preview, and adds the new transactions without duplicating ones already saved.

**Steps in the import dialog**

1. Pick the file (`<input type="file" accept=".csv,text/csv">`).
2. Detect the format: encoding (UTF-8, or Windows-1252 if it has invalid UTF-8), delimiter (`;` or `,`), and the header row. German banks often put a few lines of account info above the header, so find the first row that looks like column names.
3. Match a bank preset by its headers, or else show column mapping: date, amount (or separate debit and credit columns), description, counterparty, IBAN.
4. Preview the first 10 rows as Budgety will save them, with a count: “142 new, 18 already saved, 2 rows skipped”.
5. On **Import**, save the rows, run the category rules, run bill detection, and show a toast with the result.

**Parsing rules**

- Dates: `DD.MM.YYYY`, `DD.MM.YY` and `YYYY-MM-DD`. Use the booking date (*Buchungstag*) over the value date (*Valuta*).
- Amounts: `1.234,56`, `-45,99`, `45,99-` and `1234.56`, with or without €. Reuse `parseEuro()` from `money.js`, extended for signs.
- Skip rows with no date or amount, and count them in the preview.
- Duplicate check: an id built from date + amount + description + counterparty. When two identical rows appear in the same file (two coffees at the same café on one day), add a counter to the id so both are kept.
- Mark transfers between the user’s own accounts (an IBAN listed in Settings) as `isTransfer`, so they don’t count as spending.

**Bank presets for v1:** Sparkasse, N26, DKB, ING and Commerzbank. Each preset is a small object of header names to fields in `csv.js`. Build them from real export files, with personal details removed, saved under `tests/fixtures/`.

**Edge cases:** an empty file, a file with only a header, a non-CSV file and a file in an unknown format all show an error box (`.err`) that says what went wrong in one sentence.

## Feature: categories, rules and fixing mistakes

Every transaction gets a category from rules. Anything no rule matches goes to an **Uncategorised** inbox, not a guess. The user can fix any category, and Budgety remembers the fix as a rule.

**Order of matching** (in `categorise.js`, a pure function with tests)

1. A category the user set on that transaction by hand: never overwritten.
2. User rules, by priority.
3. Built-in rules (a starter list of German merchants: REWE, Edeka, Lidl, Aldi, dm, Rossmann, DB, BVG, Netflix, Spotify, Vodafone, Telekom, Rundfunk ARD ZDF and others).
4. No match: uncategorised.

A rule matches when the description, counterparty or IBAN contains its text (any case), optionally within an amount range.

**Starter categories:** Rent, Utilities, Phone and internet, Insurance, Subscriptions, Transport, Groceries, Eating out, Shopping, Health, Fun, Gifts, Savings, Income, Other. Each has a type: bill, spending, savings or income.

**Fixing a category**

- Tap a transaction to open its dialog, then pick a new category from the tree.
- After the change, ask: “Apply to 12 other transactions from REWE?” with **Apply to all** and **Just this one**.
- **Apply to all** also creates a user rule, so future imports go to the new category. Show the rule in a toast with **Undo**.
- Bulk edit: in the transactions list, tick several rows (Tippy’s checkboxes) and choose **Move to…**.
- Charts, budgets and the plan update straight away after any change.

**Managing categories** (**More → Categories**, shown as a folder tree)

- Add, rename, recolour (from `--cat-1` to `--cat-8`) and pick an icon.
- Subcategories one level deep, e.g. Food → Groceries, Eating out, Coffee.
- Set a monthly budget and a type per category.
- **Merge** one category into another: its transactions and rules move across.
- **Delete** asks where its transactions should go first; it can’t delete Uncategorised or Income.

**Managing rules** (**More → Rules**): a list of every rule, e.g. “Counterparty contains ‘Netflix’ → Subscriptions”, with how many transactions each matches. The user can edit, delete, reorder and add rules. User rules always beat built-in ones.

Moving a transaction into a **bill** category marks it as a bill candidate for the next bill check.

## Feature: recurring bills and the monthly plan

Budgety finds recurring bills in the statements, the user confirms them, and the monthly plan is built from the confirmed bills. The user never types bills in by hand, but can add one if the app missed it.

**Detecting bills** (`recurring.js`, pure function with tests)

1. Group money-out transactions by counterparty (or IBAN when present), ignoring transfers.
2. A group is a bill candidate when it has at least 3 payments (2 for yearly) with a regular gap: monthly 28–35 days, quarterly 85–95, yearly 350–380.
3. Amounts must be steady: each within 15% of the group’s median. Wider swings (electricity, phone extras) still count when the gaps are regular, using the average of the last 6 payments.
4. Count it as stronger evidence when the description has *Lastschrift*, *Dauerauftrag* or *SEPA-Basislastschrift*.
5. Leave out groceries and other spending categories, even when regular, unless the user marks them as a bill.
6. For each bill, save its frequency, expected amount, monthly share (yearly ÷ 12, quarterly ÷ 3) and next expected date.

**Confirming bills (Bills tab)**

- New candidates appear under **Suggested** with a yellow “New bill” tag and **Add** / **Not a bill** buttons.
- Confirmed bills show name, amount, frequency, monthly share and next date.
- **+ Add a bill** for anything missed, and tap any bill to edit or end it.

**Watching bills after each import**

- **New:** “A new recurring payment to Spotify was found. Add it to bills?”
- **Price change:** “Your insurance went up from 42,00 € to 48,00 €.” when a payment is over 5% off the expected amount.
- **Missing:** when a bill is 10 days past its expected date, ask “Has this ended?” Ending it frees its money in the plan.

**The plan** (`plan.js`, pure functions with tests)

The user enters net income, payday, savings and buffer in **More → Plan settings**. The plan runs payday to payday, not by calendar month. It splits the income into five Spaces the user can set up in their bank:

```
Bills           confirmed bills' monthly shares, rounded up to the next 10 €
Everyday        needs (Groceries, Transport, Health…) at what they cost now
Spending money  wants (Eating out, Shopping, Fun…), trimmed by the same share when they don't fit
Buffer          buffer % of income, rounded up to the next 10 €
Savings         at least savings % of income (or a fixed amount), plus anything left over
```

“What they cost now” is each category’s monthly average over the days the statements cover (the last 12 months at most), in whole euros, leaving out bill categories, payments to confirmed bills, transfers, savings and income. Uncategorised spending counts as a want. Each spending category is a need or a want (the category dialog; subcategories follow their parent).

**Example (from the Budget planner):** income 2.134 €, bills 946,38 €, groceries 230 €, wants 185 €, save 20%, buffer 5%: Bills 950 €, Everyday 230 €, Spending money 185 €, Buffer 110 €, Savings 659 €. Weekly: 53 € Everyday, 43 € Spending money (× 12 ÷ 52). N26 Income Sorter: 44 · 11 · 9 · 5 · 31%.

**Rules:** whole cents, and the five parts add up to the income exactly. When bills + needs + savings + buffer are more than the income, show an error box and no plan. A 50/30/20 template sets savings to 20% in one tap.

## Feature: keeping the plan

`track.js`, pure functions with tests. Shown on Home; the Plan tab shows the full plan and past months.

- **This week** (Monday to Sunday, cut to the pay period): for Everyday and Spending money, this week’s money, what’s spent, what’s left and per day. A week gets the weekly amount, unless money was overspent earlier in the period: then what’s left is spread over the days left, so the overspending comes off the rest of the period. Spending less doesn’t make a week bigger.
- **To do:** in the first 7 days of a period, a payday checklist (“Move 950,00 € to Bills”, one per Space); every week, a Monday checklist (move this week’s money from Everyday and Spending money to the main account). Ticks are saved per period.
- **This pay period:** for Everyday and Spending money, spent against where the plan is by today (“23,32 € over plan for today”), the category furthest over its plan, and in the first 7 days last month’s result.
- **Bills this month:** each confirmed bill paid (date and amount), due, or late (more than 3 days after its date); bills not due this period are left out.
- **Keeping the plan** (Plan tab): the last 6 finished periods, kept or over, and months kept in a row. Kept means Everyday and Spending money stayed within today’s plan; bills aren’t counted.

## Feature: spending overview and charts

The Home and Spending tabs show where the money goes, for any month the user picks. All charts are hand-drawn SVG in `charts.js`, using the `--cat-*` colours, and each has a text list beside it so no number is only in the chart.

**Home**

- Red display: money left to spend this week, and the amount per day (see keeping the plan).
- Budgets at 80% or more, with Tippy’s progress bar (red when over).

**Plan**

- Five Spaces bar: one horizontal bar in five parts, with amounts and shares underneath.
- “5 transactions need a category” link to the inbox.

**Spending**

- Month picker (‹ December 2026 ›), defaulting to the current pay period.
- Donut of spending by category, with the total in the middle. Tapping a slice filters the list below.
- Category list: name, amount, % of spending, budget bar, and change against last month (“+22%”).
- Top 5 merchants for the month.
- 6-month trend: bars of monthly spending with a line for income.
- Transactions list: date, counterparty, amount, category tag. Search box and filters for category, amount and date. Tap to edit (see categories).

**Rules for charts**

- Spending means money out, excluding transfers and savings.
- Every chart has an empty state (“No spending this month yet”) instead of a blank SVG.
- Labels use German number format, and the SVG gets `role="img"` with an `aria-label` that sums it up.

## Later features

Build these after v1 works, in roughly this order. None of them should change the data model above beyond adding fields.

| Feature | What it does | Builds on |
| --- | --- | --- |
| Export and backup | Download all data as JSON and restore it; export transactions as CSV; month summary as PDF (reuse Tippy’s `js/pdf/`) | store.js |
| Subscriptions view | Lists bills in the Subscriptions category with their yearly total | Bills |
| Savings goals | “Holiday 1.500 € by June”: progress bar and the monthly amount needed | Plan |
| Budget alerts | Toast and Home warning at 80% and 100% of a category budget | Categories |
| Month-end review | A short summary window: biggest changes against last month, top merchant, savings made | Spending |
| Split transactions | Divide one payment across two categories, e.g. a supermarket shop into Groceries and Household | Transactions |
| N26 PDF statements | Read N26 PDF statements as well as CSV | Import |
| Tips | Show tips apart from income, not budgeted | Plan |
| “Can I afford it?” | Enter an amount and see the effect on this week’s money and savings | Plan |
| Bank sync | Automatic import through a PSD2 provider such as GoCardless or finAPI; needs a server, so it breaks the no-server rule | Import |

## Build phases and acceptance criteria

Build v1 in five phases, one Claude Code session each. A phase is done when every box under it is ticked and `npm test` passes.

### Phase 1: Shell and design

- [x] New repo with Tippy’s `tokens.css`, `styles.css`, `win95.css`, `design-grid-rules.md`, `money.js`, `esc.js`, `store.js` pattern and `sw.js`
- [x] Four taskbar tabs (Home, Spending, Bills, More) with hash routing and empty windows
- [ ] Installs to the home screen and opens offline
- [ ] Looks right at 390 × 844 with the grid overlay on (press G)

### Phase 2: CSV import

- [x] `csv.js` with tests for each bank preset fixture, `;` and `,` files, Windows-1252, and German amounts and dates
- [x] Import dialog with column mapping, preview and counts
- [x] Importing the same file twice adds nothing the second time
- [x] Transactions list on Spending, newest first, with search

### Phase 3: Categories and rules

- [x] `categorise.js` with tests for rule order and user overrides
- [x] Starter categories and built-in rules; unmatched rows land in Uncategorised
- [x] Fix a category with “Apply to all”, which creates a rule that the next import uses
- [x] Category tree with add, rename, recolour, merge and delete; rules list with edit and delete

### Phase 4: Bills and split

- [x] `recurring.js` with tests: monthly, quarterly and yearly bills found; weekly groceries not
- [x] Bills tab with suggested, confirmed, price change and missing states
- [x] `split.js` with tests: the worked example gives 34,58 € a day, and the three parts add up to the salary to the cent
- [x] Salary and split settings; Home shows money left and per day

### Phase 5: Charts and polish

- [x] Donut, category list with budget bars, top merchants and 6-month trend on Spending
- [x] Split bar and budget warnings on Home
- [x] Empty states for every window, and an error box for every failed import
- [x] JSON export and import of all data in More

### Phase 6: The plan and keeping it

Replaces the three-part salary split (Phase 4) with five Spaces, from the “Budget planner” page.

- [x] `plan.js` with tests: the planner example gives 950 · 230 · 185 · 110 · 659 €, and the five parts add up to the income to the cent
- [x] `track.js` with tests: this week with overspending carried over, pace, bills check, checklists, month results and months in a row
- [x] Plan tab; Home shows this week, to do, this pay period and bills this month
- [x] Plan settings, and need or want on each spending category

**Test data:** before Phase 2, export 3–6 months of real statements, remove names and IBANs, and save them in `tests/fixtures/`. Bill detection needs at least 3 months to work.

**Prompt to start each session:** “Read SPEC.md and design-grid-rules.md. Build Phase N. Follow Tippy’s code style: plain ES modules, no dependencies, money in cents. Write the tests first, then the code, and tick the Phase N boxes when they pass.”
