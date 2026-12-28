---
id: "DESIGN-SYSTEM-PR-115"
status: "human_review"
area: "design-system"
priority: "P1"
target_pr: "User request 2026-12-16 / 조제 지시서 표를 공용 표·토큰·아이콘으로 (bundle B, phases 1–2)"
created: "2026-12-16"
source_docs:
  - "docs/design/system/instruction-title-header.md"
dependencies:
  - "DESIGN-SYSTEM-PR-114"
---

# 조제/처치 지시서 표 공용 컴포넌트 전환

## Goal And Decisions

승욱 (2026-12-16) found the 조제/처치 지시서 was built from a Figma export with its own
1,128-line stylesheet (`figma-document`, hex colors, `!important`, inline SVG icons) and
asked to move it to the shared table, tokens and icons, and to keep it under the token
check so a hard-coded color fails CI. Requests #7, #8, #11, #14, #15, #17, #18, #26, #31,
#39 ①② from the 조제/처치 수정 요청 목록.

- Order card: `EmrOrderGroupSection` (same card as 영상 Order 상세).
- Header tools: shared 28px class, `EmrTableViewChoiceMenu` (filter/sort), `EmrTableDensitySelector`.
- Table: `EmrDataTable`; columns fit the card width at 1920×1080 (no horizontal scrollbar);
  unit columns fit their longest unit; the dispensing item column resizes across cards.
- Headers: `용량 단위` / `조제량 단위` (`총량 단위` for 처치).
- Empty values: shared `EmrTableEmptyValue` (light `-`, "데이터 없음" on hover), also used by chart Plan/Order.
- Row and card disclosure: chevron (also applied to the shared order card and lab result rows).
- Group dividers (승욱 12/16, intentional): short rules before 1회 용량, 복약지도 and 담당자 stay.
- Expanded row: only what the row does not show (order instruction, memos, set instruction);
  a changed table field shows in its cell, and only a changed note line is highlighted.
- Token check: instruction table, workspace, prework, oral infobar and the shared instruction
  callout files; the dispensing components folder keeps no stylesheet.

Phase 2 (same PR; requests #9, #10 ①–⑤, #19, #22, #29, #30):

- Card title is the bundle name: the set name, or `개별 오더 N건`. Separate individual orders
  are not grouped into one card automatically (승욱 12/16).
- Route group label (경구제/기타/처치 오더 그룹) only when two or more groups are on screen.
- Status subheadings (`새로 추가` / `수정됨` / `변경 없음` / `완료` / `취소됨`) only when an item
  was added, modified or cancelled; otherwise one table without headings. A one-item card has
  no subheadings, filter or sort (density and ⋯ stay).
- Card meta `{done}/{n} 완료`; no count badge beside the title (legacy fixture card too).
- Card ⋯ keeps 내용 복사·링크 복사 and the edit action; 지시서 새로고침·수행기록 removed.
  수행기록 view remains only through the document menu's `수행기록 정정` after completion.
- Shared `EmrTableViewChoiceMenu`: no title for a single group of choices (label is the menu's
  accessible name); options can be disabled (dispensing disables groups with no items).
- Sort default label `처방순` (dispensing, imaging), `검사 순서` (lab analytes); the sort button
  always shows the current choice. Dispensing adds `작업 안 한 것 먼저`.
- 경구제/기타 tabs count and filter the instruction document by route; a tab with no items
  falls back to 전체.

## Scope

In: `src/features/dispensing/components/*`, `task-instruction-callout.module.css` (colors to
tokens), `EmrDataTable` `rowHeader` column meta, `table-view-controls.tsx`, `EmrTableEmptyValue`.

Out (other bundles): label/format unification (A, PR #1269), assignee cell (C, PR #1272),
chart Plan/Order column sort (keeps `기본순`; different control).

## Verification

- `tests/dispensing-instruction-review.spec.ts` and `tests/dispensing-document-layout.spec.ts`:
  44 of 48 pass; the 4 failures (held instruction icon, prework summary spacing) fail on main too.
- Storybook play tests for the instruction workspace and prework context pass except
  `Order Edit Hold`, which fails on main too.
- Chart → instruction row navigation (`tests/chart.spec.ts` "confirms navigation to the exact …") passes.
- `tests/design-tokens.spec.ts` new checks pass.
- Phase 2: the same suites pass apart from the same pre-existing failures; the touched lab
  toolbar and imaging set tests pass. `tests/design-tokens.spec.ts` fails the same 11 checks
  with and without this change (other files). Screens at 1920×1080 checked for a set card
  without changes and a one-item re-requested card.

## 담당 전 오더 표 — 2026-12-28

승욱 found that the order table shown before 담당하기 kept its old columns after the instruction
table changed (#1322): no 일수, other names and order. Both tables now build the order columns
(일수 → 보관) from `createInstructionValueColumns` in `instruction-document-table.tsx`, so a
column changed there changes in both. The table before 담당하기 leaves out 담당자 and 작업 여부,
and no longer has 투여 경로, which the instruction does not have as a column either. 처치 gains
빈도 and keeps 처치 계획: 처치 orders have no quantity or course values to show.

Two more places now read the same values from `getInstructionValueRows` in
`instruction-view-model.ts` (approved by 승욱 the same day):

- 지시서 ⋯ "내용 복사" copies a header row and every ordered value (일수·회분·복약지도·보관 were
  missing), and leaves out columns no item uses.
- 수행기록 "확정 계획" uses the instruction's names, order and formats, so BID and 경구 replace the
  stored codes. 총량 appears only when it differs from 요청 조제량.
