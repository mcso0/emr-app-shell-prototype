---
id: CHART-PR-045
status: in_progress
area: chart
priority: P1
updated: 2026-12-28
source_docs:
  - docs/design/system/dialog-shell-rules.md
---

# Chart Panels Open In A Full-Screen 크게 보기

## Goal

The S/O and Plan/Order panels in 진료/차트 open in a modal that covers the whole
screen, so a long record or a long order list can be read and edited without the
other panels. The disabled 패널 확대 준비 중 button becomes this action.

## Decisions (승욱, 2026-12-28)

- 크게 보기 is a full-screen modal, not an in-place enlargement.
- Only S/O and Plan/Order have it. Assessment and History lose the button: a few
  diagnosis lines and a one-line history list gain nothing from more room.
- The top row shows the panel name, the patient and chart, the panel's own actions,
  the doctor in charge, and 작게 보기.
- The S/O body is narrow and centred by default, with a 본문 폭 좁게/넓게 choice.
- With no orders, the Plan/Order empty state uses the large size and 금액 상세 is off.
- 금액 상세 sits beside the table in 크게 보기 instead of over it.

## Delivery

Three pull requests, each merged only after 승욱 approves it.

1. The 크게 보기 frame for both panels (PR #1325, no database change).
2. The S/O reference column: earlier chart S/O, lab results, vitals (no database
   change).
3. The redesigned order-add input.

## Behavior (PR 1)

- The panel is not rebuilt when it opens or closes. Typed text, the open tab, scroll
  position and unsaved edits stay as they are, and nothing is saved again.
- Escape closes the top layer only: a menu, a dialog, the quick order search or
  금액 상세 first, then 크게 보기.
- Focus moves to 작게 보기 when it opens and back to the button that opened it.
- A collapsed Plan/Order panel is expanded when 크게 보기 opens.
- 본문 폭 is remembered per user and workspace on the device. It applies only in
  크게 보기; the chart's own S/O panel always uses its full width.

## Decisions For The Reference Column (승욱, 2026-12-28)

- 참고 기록 is a column on the right of the S/O body, 400px wide. It pushes the body
  narrower instead of covering it.
- A 참고 기록 toggle in the top row opens and closes it. It starts open from a
  1440px-wide screen and closed below that.
- Three panels: 지난 차트 S/O, 검사 결과, 바이탈. Each header is 44px with a divider
  and holds a date dropdown, a light vertical divider, a copy icon button with a
  tooltip, and a more menu (S/O에 붙여넣기, 전체 복사하기, 해당 차트로 이동하기).
- The date dropdown lists only dates that have a record. It is not a calendar.
- With no records, the three panels split the height evenly and show the shared
  empty state.

## Behavior (PR 2)

- The column reads only when it is first shown, and keeps what it read while
  크게 보기 stays open. Closing the column hides it without reading again.
- 지난 차트 S/O comes from the patient history list the chart already holds, so it
  adds no request. A past chart on screen refers only to visits before it.
- 검사 결과 uses the existing lab reads: the patient's lab work items, then the saved
  result of each completed one. Only completed work shows values; work still in
  progress shows the order name and its work status. Cancelled work is left out.
  External lab work is not included.
- 바이탈 compares this visit's latest measurement with the latest one from another
  visit, using the same change marks as the pre-consultation panel.
- 본문에 붙여넣기 adds the text as its own paragraph below the line the cursor is
  on, and the S/O autosave stores it. It is off when the chart cannot be edited or
  the panel has nothing to take. 전체 복사하기 still works on a read-only chart.
- 해당 차트로 이동하기 closes 크게 보기 and opens that past chart. For lab results the
  item is 해당 결과지로 이동하기 and opens the result sheet.
- A panel that fails to read shows its own error and 다시 불러오기. The S/O body and
  the other panels keep working. A user without `lab:view` sees a permission note
  in 검사 결과; the server refuses the read.
- No database change. The open or closed choice is kept only while the panel stays
  mounted; it is not remembered across visits.

## Implementation Note

`ChartPanelMaximize` always renders the panel into one stable element and moves that
element between its place in the chart and the shared `Dialog`. The chart grid is a
container, so a fixed-position panel cannot cover the screen, and rendering the panel
a second time would drop the S/O editor's state. The dialog is not a React ancestor
of the panel, so the panel's own dialogs keep their backdrops and stacking.

## Verification

- Storybook: Features/Chart/Panel Maximize, and Features/Chart/Actual Workspace
  stories Panel Maximize Read Only, Order Dialog On Top and Empty Orders.
- Browser checks at 1920×1080 and 1280×800 on the synthetic chart: typing kept across
  open and close, 좁게/넓게, menus and dialogs opened from inside, Escape order, focus.
- Mock-mode app (`tests/chart.spec.ts` panel chrome assertions, and a hand-driven run):
  typing kept across open, close and reload, 넓게 remembered after reload, a failed S/O
  save shown inside 크게 보기 and saved by one retry, browser back while it is open,
  double clicks on 크게 보기 and 작게 보기.
- Not covered: a signed-in hosted chart, and adding an order in mock mode (the mock
  catalog search answers 401). Both need a check after release.
- PR 2 Storybook: Features/Chart/SOAP Reference Column (paste and date choice, first
  visit, lab work in progress, read-only chart, read error and retry, no lab
  permission), and Features/Chart/Actual Workspace stories Panel Maximize Soap
  Reference Read Only and Panel Maximize Soap Reference Paste (paste into the real
  editor, autosave request, body kept after closing the column and 크게 보기).
- PR 2 is not covered on a signed-in hosted chart: real lab results and vitals in the
  column need a check after release.

## Notes

- `useDocumentWidthPreference` reads the session again when it mounts. Inside the S/O
  panel that restarted the chart's readers in a loop in mock mode, so the panel passes
  `readSession: false`.
- With the cursor in the S/O body, the first Escape leaves the text (the editor's own
  behavior) and the second closes 크게 보기.
