---
id: "DESIGN-SYSTEM-PR-115"
status: "human_review"
area: "design-system"
priority: "P1"
target_pr: "User request 2026-12-16 / 조제 지시서 표를 공용 표·토큰·아이콘으로 (bundle B, PR 1 of 2)"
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

## Scope

In: `src/features/dispensing/components/*`, `task-instruction-callout.module.css` (colors to
tokens), `EmrDataTable` `rowHeader` column meta, `table-view-controls.tsx`, `EmrTableEmptyValue`.

Out (other bundles): label/format unification (A, PR #1269), assignee cell (C, PR #1272),
card structure and tools (B PR 2: #10, #9, #19, #22, #29, #30).

## Verification

- `tests/dispensing-instruction-review.spec.ts` and `tests/dispensing-document-layout.spec.ts`:
  44 of 48 pass; the 4 failures (held instruction icon, prework summary spacing) fail on main too.
- Storybook play tests for the instruction workspace and prework context pass except
  `Order Edit Hold`, which fails on main too.
- Chart → instruction row navigation (`tests/chart.spec.ts` "confirms navigation to the exact …") passes.
- `tests/design-tokens.spec.ts` new checks pass.
