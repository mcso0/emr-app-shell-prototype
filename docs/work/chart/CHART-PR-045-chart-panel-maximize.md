---
id: CHART-PR-045
status: in_progress
area: chart
priority: P1
updated: 2026-12-28
source_docs:
  - docs/design/system/dialog-shell-rules.md
  - docs/design/screens/chart/planning/plan-order-quick-add/spec.md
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
   change). A follow-up limits the lab date list to days with a result.
3. The recomposed order entry (no database change).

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
- For 검사 결과 a record is a result: the dropdown lists only days with at least one
  completed lab work item, and opens on the latest of them (decided after the
  hosted check, when days with only requested work filled the list).
- With no records, the three panels split the height evenly and show the shared
  empty state.

## Behavior (PR 2)

- The column reads only when it is first shown, and keeps what it read while
  크게 보기 stays open. Closing the column hides it without reading again.
- 지난 차트 S/O comes from the patient history list the chart already holds, so it
  adds no request. A past chart on screen refers only to visits before it.
- 검사 결과 uses the existing lab reads: the patient's lab work items, then the saved
  result of each completed one. A day is offered only when at least one of its work
  items is completed; a day with only requested or in-progress work is left out, and
  with no completed work at all the panel shows its empty state. On an offered day,
  completed work shows values and work still in progress shows the order name and
  its work status. Cancelled work is left out. External lab work is not included.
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

## Decisions For The Order Entry (승욱, 2026-12-28)

- The category is a filter in place: shared Badge tags in the popup, and the chosen
  one shows inside the input with an `×`. It is removed by that `×`, by Backspace
  on an empty input, or by pressing the tag again.
- An added order is announced by the existing toast. No confirmation line or undo
  under the input.
- One name, `상세 오더`, for the full catalog: toolbar, dialog and popup button.
- With no orders, the button opens `상세 오더` directly, as before.
- The input keeps the existing row under the table (52px). Only the input width
  (340px to 560px) and the result list change. Results open above in the chart.
- The input must not look detached from the table in 크게 보기: a sparse table
  gets the same table-wide row right under its last order.
- Chosen without an explicit answer and open to change: single-choice category,
  dialog title `상세 오더`, button name `오더 추가`, results below the row in
  크게 보기 (eight rows), the reason beside a disabled button, the key hint line.

## Behavior (PR 3)

The owning contract is the 2026-12-28 amendment in
`docs/design/screens/chart/planning/plan-order-quick-add/spec.md`. In short: the
entry is named `오더 추가`, opens a 560px input in a table-wide row, filters by
one category tag, lists five results (eight in 크게 보기) with billing name,
`추가됨` and price, and says why its button is disabled. A retry keeps its notice
in place until the answer arrives.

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

- PR 3 Storybook: Features/Chart/Actual Workspace stories Order Entry Search And
  Add, Category Filter, Detailed Order Handoff, Catalog Error And Retry, Catalog
  Denied, Read Only Reason and Panel Maximize Order Entry.
- PR 3 mock-mode app with the catalog answered by the test (hand-driven run at
  1920×1080): double click on the button, Enter twice, continuous add and autosave,
  Escape and reopen, the three ways to drop a category, `상세 오더` and back, a stale
  list with a double-clicked retry, a failed save and one retry, a short window,
  크게 보기 and its Escape order, a conflict, leaving during a slow list read.
- PR 3 `tests/chart.spec.ts`: the quick-add tests follow the new names, width and
  row, and two of them double-click the retry button. Twelve of the 35 renamed
  tests fail for reasons outside this change; all twelve were re-run on `main` and
  fail at the same step there.
- PR 3 is not covered on a signed-in hosted chart with the real catalog.
- Hosted check after release (2026-12-28, signed-in chart, nothing saved): the order
  entry with the real catalog, both 크게 보기 dialogs and the reference column. The
  dates looked at in 검사 결과 held only requested or in-progress work, which led
  to the result-days-only decision above.
- Result days only: stories Pending Lab And No Previous Vital (the newest day has
  only a request and is not offered, the latest result day opens first with its
  open work beside the result) and Pending Lab Only (empty state, no date list),
  and Panel Maximize Soap Reference Paste with a later requested order in the
  fixture. Mock-mode app with the lab reads answered by the test (1920×1080): a
  day with only requests is not offered and the result day opens first, requests
  only gives the empty state and the day appears after its work completes and 크게
  보기 is reopened, a failed read recovers with one retry, leaving during a slow
  read raises no error.
- Seen during that run and left as is (not part of this change): a double click on
  `다시 불러오기` in 검사 결과 sends the lab read twice. Both are plain reads.

## Notes

- `useDocumentWidthPreference` reads the session again when it mounts. Inside the S/O
  panel that restarted the chart's readers in a loop in mock mode, so the panel passes
  `readSession: false`.
- The catalog row carries no item count for a set, so a set result still says
  `구성 확인` and not the count drawn on the canvas.
- The toolbar `상세 오더` and the popup's `상세 오더` share one accessible name while
  the popup is open. Tests scope the lookup to the popup.
- With the cursor in the S/O body, the first Escape leaves the text (the editor's own
  behavior) and the second closes 크게 보기.
