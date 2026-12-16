---
id: "CLINICAL-FULFILLMENT-PR-015"
type: "Work Item"
title: "Optional Edit Reason In The Confirmed Order Editor"
description: "Lets the chart's confirmed-order editor save a clinical change without a reason, says what happened to the work after saving, and fixes a stale billing quantity in the Plan/Order table."
status: "human_review"
area: "clinical-fulfillment"
priority: "P1"
tags: [chart, dispensing, treatment, lab, imaging, confirmed-order-edit, migration]
source_docs:
  - "docs/engineering/data-model/order-fulfillment-handoff-contract.md"
  - "docs/work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md"
dependencies: []
updated: "2026-12-16"
---

# Optional Edit Reason In The Confirmed Order Editor

## Goal

The owner decided on 2026-12-16 (dispensing screen edit list #34 ⑩) that the edit reason in the confirmed-order editor is optional. Items #35 ① and ② are fixed in the same change.

## Background

A clinical change (dose, frequency, days, ...) required a reason of 3-500 characters in three places: the dialog (`saveDisabled`), the request schema (`confirmedOrderEditSchema` refine) and the database (`clair_edit_confirmed_order`, then `clair_mutate_chart_order_execution_origin_base` and the `order_task_events_reason_v3_check` constraint for `amended` / `re_requested` events).

## Scope

- Dialog and request schema: the reason is labelled `(선택 입력)`. Empty is accepted. A typed reason must still be 3-500 characters, the database rule for every other order mutation.
- Migration `20261216120000_confirmed_order_edit_optional_reason.sql`:
  - `clair_edit_confirmed_order` no longer requires a reason; an empty reason is stored as `''` in `private.order_clinical_edit_revisions`.
  - `clair_mutate_chart_order_execution_origin_base` accepts an empty reason only for `amend` / `re_request` inside the confirmed editor's transaction (`private.confirmed_order_edit_scope`). It stores it as NULL. Cancel, priority change and direct amend/re-request calls still require 3-500 characters.
  - `order_task_events_reason_v4_check` replaces v3: `amended` / `re_requested` may have a NULL reason, never a blank one. Other event types are unchanged.
- The change review dialog on work screens hides the `변경 사유` row when there is no reason.
- #35 ①: the save toast says the work was re-requested (with the previous status) or the change was sent, and to whom.
- #35 ②: the Plan/Order billing name and billing quantity inputs are uncontrolled and keyed by the prebilling version. A confirmed-order edit changes the value without a new version, so the table kept the old quantity until a reload. The value is now part of the key.

## Verification (2026-12-16)

- Migration applied to a local Supabase replay (migrations up to `20261205130000`). Drift guards matched. Gate checked by calling the mutation directly: empty reason outside the editor scope and cancel inside it are rejected (`invalid_execution_mutation_input`); amend inside it passes the reason check.
- Vitest: `tests/confirmed-order-edit-reason.test.ts`. Storybook: `confirmed-order-edit-dialog.stories.tsx`, `task-instruction-review.stories.tsx`.
- `ConfirmedEditFromSelectedRow` asserts the table billing quantity after save. It fails before the fix. The story already fails on `main` at the billing viewport section (`formBody` is null), so it was checked with that section removed locally.

## Remaining

- Hosted demo database: applied 2026-12-16 ~17:10 KST with owner approval (Supabase migration name `confirmed_order_edit_optional_reason`, same SQL without the `begin`/`commit` lines). Drift guards matched. Read-back confirmed both functions patched and only `order_task_events_reason_v4_check` present. The current app still requires a reason, so nothing changes for users until this PR ships.
- Other #34 items (impact notice, sticky change summary, live total recalculation, discard confirmation, label hierarchy) and #35 ③-⑪ are outside this item.
