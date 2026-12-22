---
id: "ENGINEERING-PERF-PR-002"
status: "human_review"
area: "engineering"
priority: "P1"
target_pr: "User request / speed work; branch `claude/project-thread-3aujfp`"
source_docs:
  - "docs/agent-start-here.md"
  - "docs/engineering/current-status.md"
  - "docs/_meta/coding-discipline.md"
dependencies: []
updated: "2026-12-22"
---

# Order Search, Permission Lookup And Tab Switch Speed

## Goal

Make three slow spots faster without changing what users see or may do: the
order search list loaded with a chart, the permission lookup that runs in every
workspace API, and switching between work tabs.

## Scope

- Order search: `clair_list_order_catalog_chart_search_v2` checked access again
  for every catalog row. It now checks once and filters lab compositions inline.
  The API also stops sending two master-merge fields the chart never reads.
- Permission lookup: one read through the existing
  `clair_read_chart_draft_permission_snapshot` replaces five reads in two
  rounds. Every request reads again; nothing is cached.
- Tab switch: a move inside the workspace changes the URL directly and no longer
  waits for a server render of an empty page.
- Late chart queue answers no longer send the user back to the chart after they
  opened another screen.

## Out Of Scope

- Permission rules, RLS, roles, or data changes.
- Other candidates: `ShellMain` remount when the session resolves, repeated
  `/api/workspaces` reads, and parallel token refresh after a long idle.

## Findings

Measured on 2026-12-22.

| Spot | Before | After | Where |
| --- | --- | --- | --- |
| Order search API | 3.5 to 5.1 s, 3,046 KB | after the migration is applied | Production |
| Order search database function | 617 to 859 ms, 23,014 buffers | 114 to 144 ms, 8,142 buffers | Local database, synthetic data |
| Tab switch, median | 339 ms, 14 server requests | 33 ms, 1 server request | Local production build, 260 ms added delay |
| Permission lookup, median | 9.2 ms alone, 29.4 ms with six at once | 7.3 ms alone, 12.8 ms with six at once | Local PostgREST |
| Permission lookup database time, median | 14.6 ms | 6.7 ms | Production database, read-only |

- The permission gain is small for one request. It mainly lowers the number of
  database requests, from five to one per API call.
- The snapshot function is planned again on every call. A PL/pgSQL version saved
  about 1 to 3 ms more locally and was not worth another migration.

## Verification

- Order search output is byte-identical for the main user and hash-identical for
  about 44 user and workspace pairs, denied pairs included.
- `npx tsc --noEmit` and ESLint on the changed files: passed.
- New tests: `tests/workspace-tab-switch-browser.spec.ts`, two snapshot tests in
  `tests/db-workspace-permission-adapter.spec.ts`, and one payload test in
  `tests/hospital-admin-order-catalog-server.spec.ts`.
- Independent reviews covered permissions, SQL and tab navigation. The three
  problems they found are fixed in the same change.
- 210 browser tests for tabs, the shell and the chart ran side by side with
  `origin/main` (`5256e31`): 141 passed and 69 failed on both. Three tests
  differed on each side; repeated runs showed they are unstable on `main` too.
  No new failure.
- The late-queue and duplicate-history tests fail on the build without the
  review fixes and pass with them.

## Release

- `20261222093000_chart_catalog_composition_check_once.sql` is not applied by a
  merge. It needs separate owner approval. App and migration can go in either
  order. The migration stops if the function differs from the expected text.
- Rollback: swap the old and new condition in the same block; revert the PR for
  the app.
