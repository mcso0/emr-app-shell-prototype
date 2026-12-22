---
id: "ENGINEERING-PERF-PR-003"
status: "human_review"
area: "engineering"
priority: "P1"
target_pr: "User request / speed work; branch `claude/project-thread-l9jr1s`"
source_docs:
  - "docs/agent-start-here.md"
  - "docs/engineering/current-status.md"
  - "docs/_meta/coding-discipline.md"
dependencies: []
updated: "2026-12-22"
---

# Lab And Imaging Status Change Speed

## Goal

Show a lab or imaging status change (담당하기, 완료, 일시중지, 재개) as soon as it is
saved, for single orders and order sets.

## Scope

- The status API now returns the saved row with its assignee name and whether the
  caller still manages it. The screen shows that row and reads the queue again
  behind it. If the reply lacks either value, or the change failed, the screen
  still waits for the queue read.
- An order set shows all its saved orders together after the last reply.
- The page loading cover appears only for the first read of a queue. A claim no
  longer covers the whole page a second time. Result inputs stay paused until the
  new edit access arrives.
- The status API reads the work item and the caller's permissions at the same
  time. The screen names the queue it read the item from, so the item is found in
  the first lookup. Dispensing and treatment send the same hint.

## Out Of Scope

- Database functions, migrations, permission rules and RLS.
- Merging the transition and the order lifecycle save into one database call.

## Findings

Measured on 2026-12-22 on local production builds of `df4c418` and this change.
The database was a stand-in that answers each call after its mean production
time, with 270 ms added per browser request. Time runs from the click to the next
usable action. Median of 6 runs, or 4 where noted.

| Action | Before | After | Change |
| --- | --- | --- | --- |
| Lab claim | 4,230 ms | 3,748 ms | -11% |
| Lab complete | 3,349 ms | 2,850 ms | -15% |
| Lab pause | 3,393 ms | 2,863 ms | -16% |
| Imaging claim | 3,870 ms | 2,940 ms | -24% |
| Imaging pause (4 runs) | 3,877 ms | 2,862 ms | -26% |
| Lab set of 8, claim (4 runs after) | 7,235 ms | 6,655 ms | -8% |
| Lab set of 8, complete | 6,381 ms | 5,863 ms | -8% |
| Imaging set of 8, claim (4 runs) | 6,918 ms | 5,915 ms | -14% |

- Runs refused by the API rate limit were left out. One test user sent every
  request, on both builds.
- About 2.2 s of what remains is two database calls that run one after another:
  the work transition (mean 1,020 ms) and the order lifecycle save (mean
  1,192 ms). Shortening them needs a migration and separate approval.
- A role that may read only imaging, dispensing or treatment used to be stopped
  by the lab lookup on every status change. The queue hint avoids that lookup.
  The stored item still decides which permission is required.
- Known limit, unchanged: when an order set's stage splits, its instruction review
  is read again and covers the page until it answers.

## Verification

- `npx tsc --noEmit` and ESLint on the changed files: passed.
- New tests in `tests/fulfillment-work-item-server.spec.ts` and
  `tests/fulfillment-queue-lifecycle.spec.ts`. The four older queue lifecycle
  tests failed on `main` because the harness had no `window`; they run again.
- 36 related server and contract spec files, 244 browser tests and 110 stories ran
  on `df4c418` and on this change. No new failure. 66 browser tests and 3 stories
  fail on both; one of the 66 is unstable and failed 5 of 15 repeats on each.
- `tests/lab-live-display-boundary.spec.ts` cannot load on either version.
- An independent review covered permissions, stale rows, order sets and input
  safety. It found no blocker; its minor findings are fixed or listed above.
- Not measured on production.

## Release

- No migration. Rollback: revert the PR.
