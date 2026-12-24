---
id: "ENGINEERING-PERF-PR-003"
status: "human_review"
area: "engineering"
priority: "P1"
target_pr: "User request / speed work; branch `claude/project-thread-3aujfp`"
source_docs:
  - "docs/agent-start-here.md"
  - "docs/engineering/current-status.md"
  - "docs/_meta/coding-discipline.md"
dependencies:
  - "ENGINEERING-PERF-PR-002"
updated: "2026-12-24"
---

# Chart Order List Response Size

## Goal

Send less data when a chart loads its order list, without changing which orders
appear, their defaults, prices, units, or permissions.

## Scope

- API response (`mode=chart-search`): leave out eight snapshot fields and one
  repeated row field that no chart screen reads. `ChartOrderCatalogRow` is the
  type the chart receives, so a typed read of an omitted field fails type
  checking.
- Database function `clair_list_order_catalog_chart_search_v2`: stop returning
  `executionSourceBaseline` and `executionCustomizedFields`, which the app
  server already threw away.

## Out Of Scope

- Hospital admin order list, saved chart orders, and set previews: unchanged.
- Preset and dispensing lineage stay in the database function because the
  release rollout and replay snippets check them.
- Short null or repeated row fields stay. They compress to almost nothing.

## Findings

Measured on 2026-12-22 with 582 rows (506 orders, 76 sets).

| Step | Before | After | Where |
| --- | --- | --- | --- |
| Database function output | 3,378 KB | 1,814 KB | Production, read-only query |
| Database function time, median of 10 | 400 ms | 318 ms | Production, read-only query |
| API response | 1,644 KB | about 1,064 KB, calculated from field sizes | Production data |
| API response, compressed | 138 KB | 89 KB | Synthetic rows shaped like production (production is 127 KB before) |

- Medication metadata is safe to leave out: the server has already moved any
  older medication defaults into `defaultDetailInputs`.

## Verification

- The new query text returns the same rows as today apart from the two keys
  (identical hash, production, read-only).
- The four chart files change only in types: their compiled JavaScript is
  identical to `main`.
- Two independent read-only reviews (field use, SQL) found no behavior problem;
  their test suggestions are included.
- 26 chart order browser tests ran with the shorter rows and with the full rows
  `main` sends: eight failed on both. Five differed once; repeated three times
  each, four passed on both and one is unstable on both.

## Release

- `20261222143000_chart_catalog_drop_merge_history.sql` was applied to the
  hosted database on 2026-12-24 with owner approval. In the same transaction the
  output matched the previous one for four roles (582 rows each) and stayed
  empty for a non-member. App and migration can go in either order.
- Rollback: put the two lines back in the function; revert the PR for the app.
