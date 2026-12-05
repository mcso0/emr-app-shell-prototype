---
id: "CLINICAL-FULFILLMENT-PR-013"
type: "Work Item"
title: "Order Set Work Bundle On Work Screens"
description: "Shows the orders of one order set as one queue card and one sheet on the lab, dispensing/treatment and imaging work screens."
status: "in_progress"
area: "clinical-fulfillment"
priority: "P0"
tags: [fulfillment, order-set, lab, dispensing, treatment, imaging, queue, result-sheet]
source_docs:
  - "docs/engineering/data-model/order-fulfillment-handoff-contract.md"
  - "docs/work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-011-patient-queue-view.md"
  - "docs/work/clinical-master/CLINICAL-MASTER-PR-025-set-child-catalog-default-detail-inputs.md"
dependencies: []
updated: "2026-12-05"
---

# Order Set Work Bundle On Work Screens

## Goal

An order set issued in chart Plan/Order is one unit of work on the screens that perform it. The queue shows one card marked as a set, and the instruction or result sheet shows and accepts input for every order of the set.

## Background

Reported by the owner on 2026-12-05 with the lab queue and result sheet of the set `간담도 평가 검사 조합`: 12 separate queue cards and 12 separate result sheets for work ordered together for one patient.

- A set parent order creates no work item. Each child order has its own work item, task, result and billing line.
- The lab and imaging screens render one work item as one card and one sheet.
- A child work item's frozen snapshot carries `rowType: "set_child"` and `parentOrderId`. The set's name exists only on the parent order.
- `orders` has row level security with no policy for `authenticated`. The queue RPC `clair_list_fulfillment_work_items_v2` is the only read path that can reach the parent order.

The owner chose (2026-12-05) to keep the data model, apply claim, start and completion to the whole set at once, and deliver the lab screen first.

## Scope

Delivered in three PRs. This item covers all three. PR 1 merged as #1231 on 2026-12-05 and is in Production. PR 2 merged as #1235 on 2026-12-05 and is in Production. PR 3 is implemented.

### PR 1: clinical lab

- `src/features/fulfillment/order-set-bundle.ts`: grouping and shared-action rules, with no UI. One bundle is the work of one set, in one encounter, on one work screen.
- `supabase/migrations/20261205130000_fulfillment_queue_order_set.sql`: the queue RPC also returns `orderSetOrderId`, `orderSetName` and `orderSortOrder`. Function patch only. The join requires the parent to be a `set` row of the same workspace and encounter. No table, policy, grant or row changes.
- Lab queue: one card per set with a `세트 N` badge and the set name. Status view and patient view.
- Lab result sheet: one section named after the set, with every order's rows stacked as one table. Each order keeps its own result, autosave, history and edit access.
- Shared actions: claim, start, complete, assign, hand off, unassign and return apply to the orders at the least advanced stage that share an assignee. The instruction review covers those orders' tasks. Completion first saves every one of their results.
- Entry screen before work starts: names the set and lists its orders.
- The result section title of an individual order no longer ends in `세트`.

### PR 2: dispensing and treatment

The 지시서 was already one document per set: `clair_get_fulfillment_instruction` resolves any child work item to the set's aggregate task and returns every order of that set for the queue type, with one main assignee and set-level claim, start, hold and completion. Only the queue still showed one card per order, and each of those cards opened the same document.

- Dispensing/treatment queue: one card per set with a `조제 세트 N` or `처치 세트 N` badge and the set name. Status view and patient view. A set that sends orders to both queues keeps one card per queue type, matching the two documents.
- The card's queue group: completed only when every open order is; re-requested or held work shows first; otherwise in progress once any order has started. The assignee shown is that of the least advanced order.
- The first order of the set in chart order names the card in routes. A link or stored selection that names any other order of the set selects the same card, and a chart link keeps its named order in focus on the document.
- The open document reloads when the queue reports a change to any order of the set, and the pending medication-link notice looks at every order of the set.
- The patient history aside marks every order of the open set.
- No server, API or database change. `OrderQueueItem` gains an optional `orderSet.memberItemIds`.

### PR 3: imaging

The imaging screen showed one queue card and one Order detail per order, and each order's 수행기록 was reached from its own card.

- Imaging queue: one card per set with a `세트 N` badge and the set name. Status view and patient view. Search also matches the names of the set's orders.
- Order 상세정보: one row per order of the set, each with its own status and a `수행기록` button. The title row carries a `세트 N` badge, and the summary card names the set and its size.
- Shared actions: claim, start, assign, hand off, unassign and return apply to the orders at the least advanced stage that share an assignee, through the same rules as the lab screen. The instruction review covers those orders' tasks.
- Completion stays per order, because each order needs its own execution record. `판독완료` and `수행기록·이력` open the record of the next order still in progress. Saving a record completes that order and the dialog moves to the next one, with a line naming the order and its position in the set. A row's own button opens that order's record or history at any time.
- A link, route or stored selection that names any order of the set selects the set's card. The patient history aside marks every order of the open set.
- The entry screen before work starts names the set and lists its orders.
- `ExecutionResultDialog` gains an optional `subject` line. No server, API or database change. `ImagingWorkItem` gains an optional `orderSet`.
- The shared-status sender of the lab sheet moved to one module-level function that both sheets use. Lab behaviour is unchanged.

## Out Of Scope

- Any change to work items, tasks, results, billing lines or the set save path.
- A server-side batch transition. The shared action sends one existing transition per order.
- The patient history aside. It still lists each order.
- The dispensing/treatment 지시서 and its actions. They were already set-wide and are unchanged.
- Applying the migration to any other hosted database. Each database needs the owner's approval.

## Done Criteria

- A set with several lab orders shows one queue card and one result sheet, and one claim, start or completion moves every order that is at the same stage.
- Orders of the same set at different stages stay on the same sheet. The shared action targets the least advanced ones first.
- An individual order looks and behaves as before, apart from the section title.
- Before the migration is applied, sets are still bundled from the frozen snapshot and named `<first order> 외 N건`.
- A set with several dispensing or treatment orders shows one queue card per queue type, and the card opens the set's one 지시서 whichever of its orders a link names.
- A set with several imaging orders shows one queue card and one Order detail listing every order, one claim or start moves every order at the same stage, and the execution records can be entered one after another without leaving the screen.

## Verification

- `npx playwright test tests/fulfillment-order-set-bundle.spec.ts tests/fulfillment-scoped-read.spec.ts`: 15 passed (2026-12-05). Covers grouping, shared-action cohort, bundle status, the queue mapper fields and the migration's join scope.
- `npx vitest run --project storybook src/features/lab-imaging/lab-workspace.stories.tsx`: 27 passed (2026-12-05), including `OrderSetSharesOneCardAndSheet` and `OrderSetStartsTogether`. Synthetic transport.
- `npx tsc --noEmit`, `npm run lint`, `npm run docs:check`, `npm run build`.
- Read-only check on the hosted demo database (2026-12-05): both patch anchors occur exactly once in the live function definition.

### PR 2 (2026-12-05)

- `npx playwright test tests/dispensing-fulfillment.spec.ts -g "an order set shows as one dispensing card"`: passed. On the real screen with a mocked transport, a set of three dispensing orders returned out of chart order next to one individual order shows two cards; the set card carries `조제 세트 3` and the set name, opens one document with all three orders, and a chart link naming the third order selects the same card and reads that order's document.
- `npx vitest run --project storybook src/components/emr/order-queue-side-panel.stories.tsx -t "Order Set"`: passed (`OrderSetSharesOneCard`, the exported `DispensingSidePanel` with synthetic rows).
- `npx playwright test tests/fulfillment-order-set-bundle.spec.ts`: passed.
- `npx tsc --noEmit`, `npm run lint`, `npm run docs:check`, `npm run ux-copy:check`, `npm run build`.
- Production after the PR 1 merge (2026-12-05): the reported day's lab queue shows two set cards (`신장 검사` 세트 8, `간담도 평가 검사 조합` 세트 12) instead of twenty order cards.
- The hosted demo database holds no dispensing, treatment or imaging set orders yet, so PR 2 has no hosted-data check. Every existing set child task there has an aggregate parent task on the set order (354 of 354), which is what the 지시서 groups by.

### PR 3 (2026-12-05)

- `npx playwright test tests/imaging-execution-browser.spec.ts -g "an imaging order set"`: passed. On the real screen with a mocked transport, a set of three imaging orders next to one individual order shows two cards; the set card carries `세트 3` and the set name, a link naming the third order selects it, the Order detail lists three rows with their statuses, saving the first record moves the dialog to the second order, a row button opens the third, and each saved order reads `확인`.
- `npx vitest run --project storybook src/features/lab-imaging/lab-workspace.stories.tsx`: 27 passed after the shared-status sender moved.
- `npx playwright test tests/fulfillment-order-set-bundle.spec.ts`: 7 passed.
- `npx tsc --noEmit`, `npm run lint`, `npm run docs:check`, `npm run ux-copy:check`, `npm run build`.
- Production after the PR 2 merge (2026-12-05, `main` `dbbb8d1`): the deployment is Ready on the production alias, `/login` answers 200 and no runtime errors were reported in the following minutes. The signed-in dispensing screen was not opened, and the hosted data has no dispensing set to show.
- The hosted demo database holds no imaging set orders yet, so PR 3 has no hosted-data check.

Unrelated findings, not changed here:

- `tests/dispensing-fulfillment.spec.ts`: 8 other tests fail the same way on `main` without this change (patient history filters, execution history, same-name rows, Cheongdam standalone rows, type-filter totals, unassign and reclaim).
- `tests/design-tokens.spec.ts`, `tests/demo-reality-start-state.spec.ts` and `tests/queue-realtime-refresh.spec.ts` have 15 failing tests on `main`, and one more chart button test there is flaky.
- `tests/imaging-execution-browser.spec.ts`: the existing single-order test `imaging CT review starts with blank actuals…` fails on `main` without this change (the record dialog fields are not found).
- In `order-queue-side-panel.stories.tsx`, `Default`, `CountedListHeader` and `CountedListHeaderLargeCounts` fail on `main` (Storybook app-directory router with Next 16.4, and a `group` role that is now `radiogroup`).

## Hosted Apply (2026-12-05)

The owner approved applying the migration to the hosted demo database (`clair-emr-staging`) before the PR merge.

- Before: the function was unpatched, both anchors occurred once, and history had no row for this version.
- Applied: the migration file ran as written, then history row `20261205130000` (`fulfillment_queue_order_set`) was inserted with the file as its statement.
- After: the function definition contains the three new fields and its execute grant is unchanged (`authenticated` only). A read of the reported encounter's lab queue as its requesting member returned 21 rows with `sourceSnapshot` intact: 12 under `간담도 평가 검사 조합`, 8 under `신장 검사`, 1 individual order with no set.
- The app deployed at that time ignores the new fields. No table, policy, grant or row changed.
- Rollback: restore the previous function definition (the same body without the three fields and the `order_set` join) and delete the history row.

## Known Limits

- The shared action is not atomic. If some orders fail, the sheet reports how many, and the remaining orders become the next shared action.
- A nested set groups by its direct parent.
- A link to a set opened on a date that holds only some of its orders shows those orders only.
- One overall finding and attachment list per sheet. It is stored on the set's first order.
- On a narrow sheet each order's rows scroll sideways on their own.
- The same test ordered in two sets stays in two bundles.
- Imaging completion is per order. A set stays in progress on the queue until every order has its record.
