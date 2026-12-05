---
id: "CLINICAL-FULFILLMENT-PR-014"
type: "Work Item"
title: "Chart Status Changes Visible On Work Screens"
description: "Shows work cancelled from the chart as cancelled on the lab and imaging screens, and tells the user who has that work open that it was cancelled or completed."
status: "human_review"
area: "clinical-fulfillment"
priority: "P0"
tags: [fulfillment, lab, imaging, dispensing, queue, cancellation, notice]
source_docs:
  - "docs/engineering/data-model/order-fulfillment-handoff-contract.md"
  - "docs/work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-013-order-set-work-bundle.md"
dependencies: []
updated: "2026-12-05"
---

# Chart Status Changes Visible On Work Screens

## Goal

A work status change made in chart Plan/Order is visible on the screen that performs the work, and the person doing or assigned to that work is told about it with the reason.

## Background

Reported by the owner on 2026-12-05, after the work status shortcut menu (PR #1233): an order cancelled from the chart still looked like waiting work on the clinical lab screen.

Findings (2026-12-05, hosted demo database read-only):

- The server is correct. `clair_mutate_chart_order_execution_origin_base` sets the task and its work item to `cancelled` with `cancelled_at` and `reason`, including the children of a set. The work item trigger broadcasts `queue_changed`. The queue read `clair_list_fulfillment_work_items_v2` returns cancelled rows with `reason` and `cancelledAt`.
- The lab and imaging screens had no cancelled state. `mapFulfillmentToLabStatus` and `mapFulfillmentToImagingStatus` mapped `cancelled` to the waiting status, and the queue order status mapped it to in progress.
- The dispensing and treatment queue already maps `cancelled` to its `취소` group.
- A re-request already opens the change review dialog for the assignee (`TaskInstructionReview`, `useRerequestReviewOnEntry`), with the reason as part of the change text. Cancellation and completion had no equivalent.

The owner decided (2026-12-05): cancelled work stays in the queue under a `취소` group; the notice is a dialog for the user who has the work open or is assigned to it, also shown when they open it; it covers cancellation and completion the same way re-request is shown; implement without a separate design draft.

## Scope

- `LabResultStatus` and `ImagingStudyStatus` gain `cancelled` (label `취소`). The lab and imaging queues show a `취소` group, and the sheet shows the cancelled status, a read-only notice and the cancellation reason. Existing edit rules already block input outside `in_progress`.
- `src/features/fulfillment/work-status-change-notice.ts` and `components/work-status-change-dialog.tsx`: one notice shared by the lab, imaging and dispensing/treatment screens.
  - Cancellation: shown to the assignee when they open the work, and to anyone who has it open when it happens. It names the order, time and reason.
  - Completion: shown when it happens while the work is open and this tab did not send it. The queue read does not say who completed the work, so there is no notice on entry.
  - A confirmed notice is remembered in the browser (`clair.work-status-notice.v2`, capped list of one-way digests; no user or work id is stored) and not shown again.
- An order set shown as one bundle (lab, imaging, dispensing/treatment) is cancelled or completed as one unit, following its bundle status.
- The local-change mark is set where this tab sends a fulfillment change: work item transitions, instruction commands and execution records.

## Out Of Scope

- Any server, database, RLS or notification change.
- Notification centre events for lab and imaging, the reason in notification text, the name of the person who made the change, and a cross-device read state. These need a database change and the owner's separate approval.
- The header action layout of the work screens.

## Done Criteria

- A lab or imaging order cancelled from the chart is listed under `취소`, and its sheet shows `취소`, the reason and no way to enter results.
- The assignee opening cancelled work sees the cancellation dialog once. A user with the work open sees it when the cancellation or an outside completion arrives.
- The user's own completion does not open a notice.

## Verification

- `npx playwright test tests/lab-imaging.spec.ts -g "cancel"`: 3 passed (2026-12-05). Mock auth, routed queue read. Covers the lab and imaging cancelled group, sheet status and reason, the assignee's one-time notice on entry, and a non-assignee's notice when the queue read changes while the sheet is open.
- `npx playwright test tests/dispensing-fulfillment.spec.ts -g "cancelled from the chart"`: passed (2026-12-05). The assignee's one-time notice on the dispensing screen.
- `npx playwright test tests/work-status-change-notice.spec.ts`: 2 passed (2026-12-05). Notice target for an order set: reason and time come from the cancelled members, and a set counts as cancelled only when every member is.
- `npx vitest run --project storybook src/features/fulfillment/components/work-status-change-dialog.stories.tsx`: 4 passed (2026-12-05).
- `npx tsc --noEmit`, `npm run lint`, `npm run docs:check`, `npm run ux-copy:check`.
- Existing page tests compared with `main` (b4b5472) in the local mock environment: the same tests fail before and after this change (see Unrelated Findings).
- Not verified: delivery of the live notice between two signed-in users on a hosted environment. The realtime broadcast for the reported cancellation was confirmed in `realtime.messages` only.

## Unrelated Findings

- `tests/dispensing-fulfillment.spec.ts`: 8 tests fail on `main` (b4b5472) in the local mock environment, unchanged by this work.
- `tests/lab-imaging.spec.ts` and `tests/imaging-execution-browser.spec.ts`: 14 tests fail on `main` (b4b5472) in the local mock environment. `lab workspace shows equipment receipts in the right panel` is intermittent on `main` and on this branch. `lab no-work empty state hides history aside` fails on `main` when run alone (two loading states match its `section[data-surface="content"]` locator) and passes in some full-file runs.
- Storybook `Fulfillment Categories` (patient history aside) and `Order Edit Hold` (instruction workspace) fail on `main` as well.
