---
id: "CHART-PERF-PR-001"
status: "human_review"
area: "chart"
priority: "P1"
target_pr: "User request / chart INP investigation; branch `claude/project-thread-bo3zam`, no PR yet"
source_docs:
  - "docs/agent-start-here.md"
  - "docs/engineering/current-status.md"
  - "docs/_meta/coding-discipline.md"
dependencies: []
updated: "2026-12-05"
---

# Chart Order Table Interaction Latency

## Goal

Reduce the click-to-paint delay (INP) of the chart Plan/Order table without
changing order data, permissions, saving, or the visible table design.

The Vercel Toolbar reports an "INP issue" for most clicks on the chart screen.
The measured cause is that the Plan/Order table rebuilds every cell on almost
every click.

## Scope

Step 1 of a three-step plan. Only `src/features/chart/module.tsx` changes.

- Keep the table inputs (`visibleOrderRows`, `collapsedSetOrderIds`, the order
  count by type, and the invalid order id sets) stable across unrelated
  `OrderArea` renders.
- Give the table one cell and header renderer identity per column. The column
  definitions still rebuild when row data or saving state changes, but React no
  longer remounts every cell.
- Turn off the TanStack Table page index auto reset. The table has no
  pagination, and the reset rendered the whole table a second time after every
  data or sort change.
- Clear the legacy actual-dispense custom reason after it is saved. The cell
  remount used to clear it as a side effect.

## Out Of Scope

- Step 2: layout provider value, layout store subscriptions, and the URL
  parameter sync that reloads chart data on panel toggles.
- Step 3: forced layout in `EmrTableCellText` and `ChartDiagnosisHistoryItem`,
  and an automated latency regression test.
- Row-level memoization of the shared `EmrDataTable`.
- Any schema, RLS, permission, API, or saved data change.
- Vercel Speed Insights or any paid monitoring.

## Done When

- A row selection, sort, popup open, width toggle, or panel toggle does not
  remount the order table cells.
- A sort or filter change renders the table once, not twice.
- Typing in an editable order cell keeps the input focused.
- Existing chart order table browser tests pass.

## Findings

Measured on 2026-12-05. Production was measured with the Vercel Toolbar blocked,
on a chart with 28 order rows. Local numbers use the mock scenario with 5 order
rows.

- `ChartOrderTable` rebuilt its `columns` on every `OrderArea` render because
  `rows` and `collapsedSetOrderIds` were new objects each render. A rebuilt
  `cell` function is a new component type, so every cell unmounted and
  remounted. Production: about 2,650 component mounts per click.
- The same remount ran on every keystroke in a controlled cell input. On
  `origin/main` the 청구서명 input loses focus after one typed character.
- TanStack Table queued `resetPageIndex` after each data change, which wrote
  table state and rendered the whole table again about 50 ms later.
- Panel toggles change URL search parameters. In the local development build
  this re-ran session, workspace access, notification, and chart data loading,
  and produced 40 to 65 commits. This belongs to step 2 and is not fixed here.

## Verification

Run on 2026-12-05 against a local mock-mode server. Production behavior after
release is recorded in the Result section.

- `npx tsc --noEmit`: passed
- `npx eslint src/features/chart/module.tsx`: passed
- `npm run docs:check`: passed
- `npx playwright test tests/chart-order-table-contract.spec.ts tests/chart-order-table-density.spec.ts tests/chart-order-cell-geometry.spec.ts tests/chart-order-scroll-fade.spec.ts tests/chart-order-save-session-browser.spec.ts tests/chart-plan-v2-browser.spec.ts`:
  33 tests, 17 failures that also fail on `origin/main` (`86999390`), no new
  failure. Two load-timeout failures passed 3 of 3 on rerun.
- `npx playwright test tests/chart.spec.ts`: 127 tests, 36 failures that also
  fail on `origin/main`, no new failure. One touch-input failure passed 3 of 3
  on rerun.
- New regression test `Plan/Order editable cells stay mounted while typing and
  selecting` in `tests/chart-order-table-contract.spec.ts`: fails on
  `origin/main` at the focus assertion, passes with this change. On the local
  development server the chart takes 3 to 6 seconds to show the table for both
  versions, so the 5-second visibility wait in this file can time out locally.
- Typing check: typing three characters into a 청구서명 input keeps the same
  input element focused. On `origin/main` focus moves to `body` after the first
  character.

After the rebase onto `origin/main` `eddde7e6` (PR #1232, order set rows), the
set-collapse rule from that PR is kept inside the memoized inputs. Rechecked on
the rebased code: `npx tsc --noEmit`, focused ESLint, the four order set tests
in `tests/chart.spec.ts`, the typing check, and the single-render check for row
select and sort.

Local production build, mock scenario with 5 order rows, CPU throttled 4x.
Values are event durations in ms for repeated runs; "mounts" is the number of
React components mounted inside the order table per interaction.

| Interaction | Before | After | Mounts before | Mounts after |
| --- | --- | --- | ---: | ---: |
| Row select | 184 to 208 | 80 to 128 | 388 | 2 |
| Select all | 192 to 256 | 104 to 168 | 388 | 0 |
| Sort by order name | 136 to 184 | 96 to 200 | 388 | 0 |
| Quick add open | 200 to 312 | 152 to 264 | 776 | 0 |
| Quick add close | 152 to 240 | 88 to 104 | 388 | 0 |
| Detail order open | 240 to 256 | 144 to 184 | 776 | 0 |
| Width toggle | 216 to 336 | 144 to 200 | 388 | 0 |
| History panel open | 256 to 968 | 216 to 792 | 1552 | 0 |
| History panel close | 264 to 360 | 208 to 232 | 1552 | 0 |
| Side panel collapse | 320 to 368 | 232 to 272 | 1940 | 0 |
| Side panel expand | 408 to 440 | 264 to 280 | 2328 | 0 |
| Filter to all | 200 | 168 to 200 | 638 | 546 |

The "filter to all" mounts are rows that enter the table, which is expected.
A sort or filter change now produces one table render instead of two.

## Result

Implemented on `claude/project-thread-bo3zam`. Panel toggles are faster but
still above the 200 ms warning line under throttling; their remaining cost is
the step 2 scope (layout subscriptions and URL-driven reloads). The local data
set has 5 rows, so the production gain on a 28-row chart is not proven by these
numbers and is checked after release.
