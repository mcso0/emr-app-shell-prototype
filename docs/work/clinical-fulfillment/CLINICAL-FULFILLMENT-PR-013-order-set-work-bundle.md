---
id: "CLINICAL-FULFILLMENT-PR-013"
type: "Work Item"
title: "Order Set Work Bundle On Work Screens"
description: "Shows the orders of one order set as one queue card and one sheet on the lab, dispensing/treatment and imaging work screens."
status: "in_progress"
area: "clinical-fulfillment"
priority: "P0"
tags: [fulfillment, order-set, lab, queue, result-sheet]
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

Delivered in three PRs. This item covers all three; only PR 1 is implemented so far.

### PR 1: clinical lab

- `src/features/fulfillment/order-set-bundle.ts`: grouping and shared-action rules, with no UI. One bundle is the work of one set, in one encounter, on one work screen.
- `supabase/migrations/20261205130000_fulfillment_queue_order_set.sql`: the queue RPC also returns `orderSetOrderId`, `orderSetName` and `orderSortOrder`. Function patch only. The join requires the parent to be a `set` row of the same workspace and encounter. No table, policy, grant or row changes.
- Lab queue: one card per set with a `세트 N` badge and the set name. Status view and patient view.
- Lab result sheet: one section named after the set, with every order's rows stacked as one table. Each order keeps its own result, autosave, history and edit access.
- Shared actions: claim, start, complete, assign, hand off, unassign and return apply to the orders at the least advanced stage that share an assignee. The instruction review covers those orders' tasks. Completion first saves every one of their results.
- Entry screen before work starts: names the set and lists its orders.
- The result section title of an individual order no longer ends in `세트`.

### PR 2: dispensing and treatment (not started)

### PR 3: imaging (not started)

## Out Of Scope

- Any change to work items, tasks, results, billing lines or the set save path.
- A server-side batch transition. The shared action sends one existing transition per order.
- The patient history aside. It still lists each order.
- Applying the migration to any other hosted database. Each database needs the owner's approval.

## Done Criteria

- A set with several lab orders shows one queue card and one result sheet, and one claim, start or completion moves every order that is at the same stage.
- Orders of the same set at different stages stay on the same sheet. The shared action targets the least advanced ones first.
- An individual order looks and behaves as before, apart from the section title.
- Before the migration is applied, sets are still bundled from the frozen snapshot and named `<first order> 외 N건`.

## Verification

- `npx playwright test tests/fulfillment-order-set-bundle.spec.ts tests/fulfillment-scoped-read.spec.ts`: 15 passed (2026-12-05). Covers grouping, shared-action cohort, bundle status, the queue mapper fields and the migration's join scope.
- `npx vitest run --project storybook src/features/lab-imaging/lab-workspace.stories.tsx`: 27 passed (2026-12-05), including `OrderSetSharesOneCardAndSheet` and `OrderSetStartsTogether`. Synthetic transport.
- `npx tsc --noEmit`, `npm run lint`, `npm run docs:check`, `npm run build`.
- Read-only check on the hosted demo database (2026-12-05): both patch anchors occur exactly once in the live function definition.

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
