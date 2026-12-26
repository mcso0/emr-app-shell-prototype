---
id: CHART-PR-044
status: human_review
area: chart
priority: P1
updated: 2026-12-26
source_docs:
  - docs/design/system/dialog-shell-rules.md
  - docs/engineering/data-model/clair-clinical-master-data-target-architecture.md
---

# Order Sets Picked Together Open In One Dialog

## Goal

When a user picks one or more order sets in 차트 > Plan/Order, one dialog shows
every picked set, and one button adds them all. Until then any set can be changed.

## Background

The earlier dialog asked for one set at a time and added it to the chart at once,
so a wrong check in the first set could not be corrected from the second. It also
used its own 720px frame, showed a fixed quantity field, and put the set name in
the title, where a long name did not fit.

## Decisions (승욱, 2026-12-25 and 2026-12-26)

- The title is always 세트 구성 선택. 세트 N개 follows it when there are two or more sets.
- The set name sits on its own card and wraps. It has no checkbox: only items do.
- Items are grouped as 기본 항목 and 추가 항목. A set without optional items has no group titles.
- Each item shows the hospital name and the English name, also when both are the same.
  Lab items have no English name in the catalog, so they show one line.
- Selected items are counted as `2/3 선택됨`. Items excluded for the species are not counted.
- Item selection stays allowed. Unchecking every item leaves only that set out.
- Sets with nine or more items use two columns and start closed next to other sets.

## Behavior

- Individual orders picked in the same batch are added right away.
- All previews load in parallel. A set that fails to load shows its own retry, and the
  others can still be added.
- Adding is all or nothing: if the server refuses one set, no set is added and the
  error appears on that set.
- One question covers items already in the chart and items two picked sets share.
- Closing the dialog adds none of the sets and says so once.

## English Names

The expand route returns `itemEnglishNames` beside `preview`, read from
`order_catalog_items` with the signed-in user's access. The names are not part of the
preview because the saved set snapshot accepts a fixed list of keys. A failed read
leaves the names out and does not stop the preview. No migration is needed.

## Verification

- `tests/chart.spec.ts` (mock mode): one set, several sets, load and add failures, a
  double click on the add button, late responses, and each way to close the dialog.
- `tests/chart-order-duplicates.test.ts`, `tests/order-catalog-english-names.test.ts`.
- Storybook: Features/Chart/Order Set Configuration Dialog.
- Not covered: mock mode has no English names, so the hosted read needs a check after release.
