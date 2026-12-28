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

1. The 크게 보기 frame for both panels (this change, no database change).
2. The S/O reference column: earlier chart S/O, lab results, vitals.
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

## Notes

- `useDocumentWidthPreference` reads the session again when it mounts. Inside the S/O
  panel that restarted the chart's readers in a loop in mock mode, so the panel passes
  `readSession: false`.
- With the cursor in the S/O body, the first Escape leaves the text (the editor's own
  behavior) and the second closes 크게 보기.
