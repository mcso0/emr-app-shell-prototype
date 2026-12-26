---
id: "CLINICAL-MASTER-PR-025"
type: "Work Item"
title: "Order Set Child Catalog Default Detail Inputs"
description: "Fills a newly added order set's children with the workspace catalog default detail inputs on the server, so the set starts as unconfirmed instead of not entered."
status: "human_review"
area: "clinical-master"
priority: "P0"
tags: [plan-order, order-set, order-execution-defaults, snapshots]
target_pr: "#1229"
source_docs:
  - "docs/work/clinical-master/CLINICAL-MASTER-PR-022-all-category-order-execution-presets.md"
  - "docs/work/clinical-master/CLINICAL-MASTER-PR-006-phase-1b-3-chart-set-runtime.md"
  - "docs/engineering/operations/release-environment-policy.md"
dependencies:
  - "CLINICAL-MASTER-PR-022"
updated: "2026-12-25"
---

# Order Set Child Catalog Default Detail Inputs

## Goal

An order set added in the chart Plan/Order section shows `미확정` right away, the same as an individual order of the same catalog items.

## Background

Reported by the owner on 2026-12-05: the lab set `간담도 평가 검사 조합` showed `미입력` after it was added. The owner chose the server-side fix.

The set's 12 children were stored with `detail_inputs = {}`. A clinical lab order requires specimen, panel and collection condition, and one incomplete included child marks the whole set as not entered. The workspace catalog rows of the same 12 items hold complete `default_detail_inputs`.

- The chart reads a child's defaults from the set preview item snapshot (`readCatalogDefaultDetailInputs` in `src/features/chart/module.tsx`). That snapshot has no `defaultDetailInputs` key, so the chart sends `{}` with schema version 1 for every child.
- `clair_save_chart_order_draft_candidate_base` stores what the chart sends and has no catalog fallback.
- An individual order is unaffected because its catalog snapshot carries the defaults.
- Seeded demo history inserts set children with inputs already filled, so stored data looked correct and only a set added through the chart showed the gap.

## Scope

- `private.clair_set_child_catalog_default_detail_inputs`: the catalog defaults of one item without the non-clinical keys, plus the catalog detail schema version. It returns nothing when the defaults are empty or do not fit the order's schema.
- Patch `clair_save_chart_order_draft_candidate_base`:
  - remember the set children that exist before the set writer runs
  - fill children created by this save that are still empty
  - treat an empty child input as "no input yet" only for a child created by the same save
- Static migration spec and a rolled-back SQL contract.

## Out Of Scope

- Rewriting stored orders in the migration. The 12 empty children of the reported chart were fixed by a separately approved one-off backfill (see Notes).
- The chart client and the mock draft store. The chart still sends `{}` for a new child.
- The set preview snapshot contract.
- The `Order 세트` badge label (PR #1228).

## Done Criteria

- A set saved with empty child inputs stores each child with the catalog defaults and the catalog schema version, and every child passes the complete-input check.
- A later save keeps an edited child input, and keeps a child the user emptied as empty.
- A child whose catalog defaults do not fit its schema stays empty and the save succeeds.

## Verification

- `npx playwright test tests/set-child-catalog-default-detail-inputs-migration.spec.ts`
- `npx tsc --noEmit`, `npm run docs:check`
- `tests/sql/set-child-catalog-default-detail-inputs.sql` on a database with the Cheongdam synthetic workspace and this migration applied. Passed on the hosted demo database on 2026-12-05 inside a rolled-back transaction.

## Notes

- 2026-12-05 read-only checks on the hosted demo database: each of the four patch anchors occurs exactly once in the live function definition; the 12 empty draft children all resolve to catalog defaults that pass `clair_order_detail_inputs_are_valid`; the fixture set is active with 12 items.
- 2026-12-05 hosted verification without persistence (owner approved the rolled-back run only): the helper function, the function patch and the contract ran in one transaction on the hosted demo database and the transaction was force-rolled back. Result: `SET_CHILD_DEFAULTS_CONTRACT_ROLLBACK passed {"children": 12}`. All 12 children of a newly added `간담도 평가 검사 조합` took the catalog defaults and schema version and passed the complete-input check; on the second save the emptied child stayed empty and the edited child kept its edit. Readback after rollback: the helper function does not exist, the draft save function is unchanged, no encounter was created, and the 12 reported empty children are untouched.
- 2026-12-05 hosted apply (owner approved apply plus the 12-row backfill): the migration file ran as written on the hosted demo database with history row `20261205103000`. The 12 empty draft children of the reported set (`간담도 평가 검사 조합`, parent order `6ea368d4-680f-450a-bb00-19fd9466e5bf`) were then filled from the catalog defaults with one statement, after a rolled-back dry run of the same statement. Readback: 12 updated, 12 pass the complete-input check, no empty draft set child remains. The chart screen was not opened to confirm the badge.
- The chart sends schema version 1 for every new set child. With this change the stored version of a new child comes from the catalog, which also covers treatment items on version 2 or 3.
- 2026-12-25 follow-up (individual orders, chart client only): an unsaved order took its work type from its category, so a medication-category supply of type `other` (`조제 소모품 포장`, `복약용 주사기`) and the 12 `system_exam` orders showed `미입력` and held back the chart's order autosave. An unsaved row now uses the catalog's work type. No database or master change.
- 2026-12-25 Cheongdam catalog (owner approved): 11 individual lab orders that duplicate active sets (`cm.order.v4.lab-service.*`) and the test item `pr024b-dispensing-set-compatible` were set to `inactive`. To undo, set them back to `active`. The 30 hospitalization orders still start as `미입력` by design because the ward or cage is chosen per patient.
