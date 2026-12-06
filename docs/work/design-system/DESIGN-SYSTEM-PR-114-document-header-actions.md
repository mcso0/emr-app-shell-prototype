---
id: "DESIGN-SYSTEM-PR-114"
status: "human_review"
area: "design-system"
priority: "P1"
target_pr: "User request 2026-12-05 / align lab, imaging and billing header actions with chart and dispensing"
created: "2026-12-06"
source_docs:
  - "docs/design/system/instruction-title-header.md"
dependencies:
  - "DESIGN-SYSTEM-PR-105"
  - "CLINICAL-FULFILLMENT-PR-014"
---

# Document Header Actions

## Goal And Decisions

승욱 asked (2026-12-05) to make the 임상병리검사 결과지, 영상검사 Order 상세 and 수납
title-right actions match 진료/차트 and 조제/처치, with text per screen. Decisions
(recommended options, accepted 2026-12-05):

- `○○ 시작 일시 | assignee chip · 좁게 보기 · supporting actions | primary split`.
- Before start, show `요청 일시`.
- The ellipsis menu moves next to the title and holds the link copy item.
- 수납 primary is `✓ 수납 완료 ▾` with 담당 변경·담당 취소 in the menu.
- The assignee chip keeps the 담당 변경 menu.

## Scope

- Shared `EmrDocumentHeaderActions`, `EmrDocumentHeaderMeta`,
  `EmrDocumentAssigneeChip`, `getEmrDocumentHeaderMeta` and an output-menu link
  item in `instruction-header-stack.tsx`; chart and dispensing reuse the meta and chip.
- `FulfillmentWorkLifecycleAction layout="document"`: completion as the primary
  button, 재개 when paused; inline layout unchanged.
- 수납 완료 in the header asks the 수납 요약 panel to open its existing
  confirmation through the billing store; the panel applies its own checks.
- No API, data, permission or transition changes.

## Verification

- TypeScript, focused ESLint, docs links and secret scan pass.
- Local mock screenshots of lab unassigned, requested, in progress, paused,
  completed and cancelled, imaging in progress, billing and chart.
- Playwright: clinical-header-actions (lab, imaging, billing), title-link-copy,
  instruction-title-alignment and the updated billing/lab-imaging cases pass.
  Failures that remain in these files fail identically on origin/main 5d90290
  in this environment (chart/dispensing header cases, billing-document-layout,
  fulfillment-eligible-assignees 담당 변경, ui-demo modern lab, and several
  live-data billing/lab-imaging cases).
