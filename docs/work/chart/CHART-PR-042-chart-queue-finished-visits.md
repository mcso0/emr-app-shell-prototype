---
id: CHART-PR-042
status: human_review
area: chart
priority: P1
updated: 2026-11-29
source_docs:
  - docs/engineering/current-status.md
  - docs/engineering/operations/release-environment-policy.md
  - docs/engineering/operations/production-release-pr-to-main-runbook.md
---

# Chart Queue Keeps Finished Visits

## Goal

When a user opens a finished chart from 차트 상세 검색, the 진료 대기열 for
that visit's day shows the visit in a 완료 group.

## Background

- PR #1158 added the 완료 group and stopped the chart server from dropping
  finished encounters. Production smoke on 2026-11-29 still showed an empty
  queue for 2026-11-14 in Cheongdam.
- Cause: `private.clair_list_reception_queue_internal_base` reads only queue
  entries in `waiting`, `called`, `in_progress`, `cancelled` and encounters in
  `waiting`, `in_consultation`, `ordered`, `ready_for_billing`, `cancelled`.
  A finished visit has a `done` consultation entry and a `completed`
  encounter, so the database drops it before the app sees it.
- Hosted readback (read-only): encounter `E-261114-F5A8D1` is `completed`
  with `chart_completed_at`; its consultation entry is `done`, entered
  2026-11-14 12:30 KST.

## Scope

- Migration `20261129131813_chart_queue_finished_visits.sql` adds
  `private.clair_list_chart_queue_internal` and the permission-gated
  `public.clair_list_chart_queue` (`chart:view`). It reads the day's
  consultation entries, including finished visits, with the same record shape
  as the reception reader plus `chartCompletedAt`. Active visits sort first.
- The chart live-queue gateway calls `clair_list_chart_queue`. The reception
  record mapper keeps `chartCompletedAt`.

## Out Of Scope

- Reception queue functions, rows, and counts. The migration has no statement
  on any `clair_list_reception_queue*` function.
- Permission policy. `chart:view` is the permission the chart route already
  requires.
- Seed data: Cheongdam finished visits keep a `waiting` billing queue entry
  (for example `E-261114-F5A8D1`). Not changed here.

## Release Order

1. Apply the migration to hosted Supabase (separate approval). It is additive.
2. Merge the PR. Merging first would break the chart queue because the RPC
   would not exist.

## Rollback

- App: revert the PR; the chart queue returns to the reception reader.
- Database: `drop function public.clair_list_chart_queue(text, date, integer);`
  and `drop function private.clair_list_chart_queue_internal(text, date, integer);`
  after the app revert.

## Remote State

- 2026-11-29: migration applied to hosted Supabase as version
  `20261129131813` with 승욱's approval ("적용 후 머지"). Readback: the six
  `clair_list_reception_queue*` function checksums equal their pre-apply
  values; `public.clair_list_chart_queue` executes for `postgres` and
  `authenticated` only; `private.clair_list_chart_queue_internal` for
  `postgres` only; Cheongdam 2026-11-14 returns 두부 `E-261114-F5A8D1`
  (`completed` / `done`).

## Verification

- Local DB rehearsal in a rolled-back transaction: day rows A–H returned
  waiting and in-progress visits first, then completed, ready-for-billing, and
  chart-completed visits; cancelled, other-day, `done`-but-unfinished, and
  billing rows were excluded. A limit of 2 kept the active visits. Without
  membership the RPC raised `workspace_membership_missing`; the internal
  function was not executable by `authenticated`; a member with
  `chart:view` received 5 rows.
- `npx playwright test tests/chart-live-queue-server.spec.ts tests/reception-queue-read-server.spec.ts`
- `npm run security:secrets`, `npm run docs:check`, `git diff --check`,
  `npm run lint`, `npx tsc --noEmit`, `npm run build`
- After apply and merge: Production 진료/차트 on 2026-11-14 in Cheongdam
  shows 두부 in the 완료 group.
