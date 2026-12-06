---
status: active
updated: "2026-10-04"
related_work: "DESIGN-SYSTEM-PR-105"
---

# Clinical Instruction Title Header

The selected 조제/처치, 임상병리검사, and 영상검사 document panes use the
진료/차트 title and content edges as their visual reference. This contract
applies to the title row, past-history icon, and content spacing, not to the
history side panel.

- A single-row title is at least 48px high. Its past-history button is 24px,
  its title is 16px with 24px line height, and its document ID badge is 22px
  high with a 160px display limit. Keep the complete ID in the DOM and title
  attribute when the badge truncates it.
- The left and right control groups use 8px gaps. Supporting and primary
  actions use the existing SM size: 28px height, 12px text and 12px icons.
  Icon-only actions are 28×28px. Text-button widths follow their labels.
  Use the shared 8px radius; keep the joined edges of split buttons square.
  When space is narrow, the
  action group may move to a second row and stays right aligned without
  horizontal overflow.
- Across 진료/차트, 영상검사, 조제, 처치, 임상병리검사, and 수납, the title-right
  group follows the chart action bar (decided 2026-12-05):
  `○○ 시작 일시 HH:MM | assignee chip · 넓게/좁게 보기 · supporting actions | primary split action`.
  Before work starts, the time shows `요청 일시 HH:MM`; it is hidden when no time
  is known. The assignee chip has a person icon and the full name; it opens the
  assignee menu where the workflow allows a change, otherwise it is read-only.
  `EmrDocumentHeaderActions`, `EmrDocumentHeaderMeta` and
  `EmrDocumentAssigneeChip` own this layout, and
  `FulfillmentWorkLifecycleAction layout="document"` renders it for fulfillment work.
- In progress, completion (`✓ 검사 완료`, `✓ 판독 완료`) is the primary button and
  its menu holds 일시중지, 담당 인계 and 반려. Paused work shows 재개 as the
  primary button. Before start the primary stays 담당하기 or `○○ 시작 ▾`.
  Completed, cancelled and returned work show a disabled outline label.
- 영상검사 keeps PACS, 수행기록·이력, and 종합소견 before the primary action.
  임상병리검사 keeps 장비 검사 수신함 there. 수납 keeps 수납 요약 there; its
  primary is `✓ 수납 완료`, which opens the 수납 요약 panel's existing 수납 완료
  confirmation with the same checks, and its menu holds 담당 변경 and 담당 취소.
  Keep metadata badges separate from this button-sizing contract.
  Preserve disabled states and visibility. Do not add a primary action or
  ellipsis menu where the workflow has none.
- The ghost ellipsis menu sits right after the title, as in 조제/처치. In
  임상병리검사 and 영상검사 it starts with the document link copy item, followed
  by PDF 다운로드 and 출력하기.
- PDF 다운로드 and 출력하기 remain visible but disabled in that menu until the
  document output workflows are implemented. The menu must not expose a
  working download or print action while those workflows are unavailable.
- The 48px title row begins at the top edge of the content pane. Its controls
  are inset 16px horizontally, matching the chart action bar. The information
  card begins directly below the title row and is inset 16px on both sides.
  Keep the card at least 72px high and avoid adding another inset to its first
  and last cells.
- Place filters 12px below the information card and align their contents to
  the same 16px line. The scroll content uses a 16px horizontal inset, 16px
  top breathing room, and 16px between result sections. Leave 8px below the
  scroll viewport, matching the chart workspace bottom inset. Content-driven
  card wrapping may increase its height at narrower widths.
- Preserve the history panel content and behavior, information fields, result
  tables, filter interactions, patient context, and all data and permission
  boundaries.

Implementation owners: `src/components/emr/instruction-header-stack.tsx` for
shared title and content inset geometry, output menu and document header actions;
`src/features/fulfillment/components/work-lifecycle-action.tsx` for the
document-layout status action; the dispensing and
lab/imaging feature modules for their existing workflow actions and result
content spacing.
