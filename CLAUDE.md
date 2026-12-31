# Claude Code rules for Budgety

Read `SPEC.md` (what Budgety is and its build phases) and `design-grid-rules.md` before doing
anything. Then follow these rules.

- Built exactly like Tippy (`../Tippy`): plain ES modules, no dependencies, no build step.
- Money is integer cents, never floats. Format only through `js/money.js`.
- Every user or CSV string goes through `esc()` before it reaches HTML.
- Keep logic out of views: parsing, categorising, bill detection, the plan, tracking it and sums
  live in plain modules (`csv.js`, `categorise.js`, `recurring.js`, `plan.js`, `track.js`,
  `stats.js`) with tests.
- Every CSS value comes from `css/tokens.css`. Ask before adding a new token.
- Every new file goes in `sw.js` `APP_FILES` (a test fails otherwise).
- Write the tests first, then the code. `npm test` must pass before a change is done.
- Text: plain English, short and specific. Dates DD.MM.YYYY, money 1.234,56 €.
- Plan in `task/todo.md` as a checklist before writing code, and get approval first.
