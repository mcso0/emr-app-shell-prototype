---
id: DESIGN-SYSTEM-PR-114
status: human_review
area: design-system
priority: P1
target_pr: Motion baseline, tokens and shared components (PR 1 of 3)
created: 2026-12-05
source_docs:
  - docs/design/system/DESIGN.md
dependencies: []
---

# Interaction and Motion Baseline

## Plan and Scope

승욱 asked on 2026-12-05 for a basic definition of interaction and animation for CLAiR, drafted with
the `emilkowalski/skills` motion skills, and for it to be applied. The rules now live in
`docs/design/system/DESIGN.md` under "Motion". This item tracks the application in three PRs.

PR 1 (this change), tokens and shared components:

1. One set of motion values. The short names in `globals.css` point at the generated
   `--clair-motion-*` tokens. framer-motion reads the same values from `src/lib/motion.ts`.
2. Reduced motion keeps short fades and removes movement: durations are capped at `fast`,
   overlays drop their scale, and components drop their own slide, scale and height.
3. One fold preset (`getCollapseTransitions`, 160ms / 120ms) replaces five copies of 240ms / 180ms
   with an ease-in exit.
4. Control feedback: press scale on Button and Toggle (not inside a table cell), a check mark that
   draws itself, a radio dot that grows in, a sliding selected surface on SegmentedControl and a
   sliding underline on Tabs.
5. Immediate where things are scanned: table row hover and selection, combobox and autocomplete
   item highlight.
6. Dialog opens with a transition on the panel tokens (opacity and scale 0.98). Sheet uses the drawer
   tokens and the standard easing. The select chevron turns over. The notification badge grows in.
7. `Button` gets `pending`: disabled, `aria-busy` and a spinner after the label. The chart order
   confirmation dialog is the first caller.

Later PRs:

- PR 2: the other pending labels (about 80 "…중" label swaps in 13 areas), Tailwind default
  durations and one-off curves in feature screens, and the remaining `transition-all`.
- Done after PR 1 (#1241): a Motion section in the CLAiR DS site foundations page
  (`/design-system/docs/foundations#motion`), with the real controls as a live preview.
- PR 2: every button whose label swaps to "… 중" while its action runs now uses `pending`
  (about 77 places), including the confirm dialog (`confirmPending`) and the registration footer
  (`nextPending`). Trailing ellipses on those labels are removed. Field error messages fade in.
- Not done: a skeleton to content fade. Content replaces skeletons at each call site with no shared
  wrapper, so it needs its own design before any change.
- Later: a look for places that should move and do not.

## Evidence and Decisions

Decided by 승욱 on 2026-12-05, after comparing a restrained and a lively variant side by side:

- Exits use the standard easing and a shorter duration, not an ease-in curve.
- Fold timing is 160ms / 120ms.
- Reduced motion keeps a 120ms fade and removes movement.
- Dialog adds scale 0.98 at 160ms / 120ms.
- Controls take the lively variant: press scale 0.97, drawn check mark, radio dot, sliding
  segmented surface and tab underline. Table rows, menu item highlight and keyboard actions
  stay immediate. Buttons inside a table cell do not scale.
- A pending button shows a spinner after the label, and the label has no ellipsis.

Findings:

- `src/styles/tokens/clair.css` is generated and its DTCG source is not in this repository, so its
  ease-in `*-exit` easing tokens are unchanged. The rule against them is applied at the points of use.
- A field error that fades in starts at opacity 0, which a synchronous `toBeVisible` assertion
  reads as hidden (`EmrPageHeader` story). The field error motion is left out of PR 1.
- The skeleton-to-content fade belongs to each screen and to the pinned Skullet reveal contract
  (`EmrMeasuredLoading` sets `duration: 0` on purpose). It moves to PR 2.

## Out of Scope

Feature-screen motion beyond the callers named above, DB/API, permissions, real data, dependency
changes, generated token values, the CLAiR DS site.

## Acceptance and Verification

- `tsc --noEmit` and `eslint` on the changed files pass.
- Storybook checks in a browser, on the real components: the check mark's `stroke-dashoffset` runs
  1 → 0 after a click and the indicator is hidden while unchecked; an indeterminate box shows its
  dash; unchecked radio dots sit at scale 0.5 and opacity 0; the segmented surface and the tab
  underline end on the clicked item; a pending button is disabled, `aria-busy` and shows the spinner;
  the dialog popup transitions opacity and scale over 160ms; the select chevron is at 180deg while open.
- Storybook interaction tests for `src/components/clinical`, `src/components/ui`,
  `src/components/emr`, `src/shell`, `src/features/chart` and `src/features/reception` in the cloud
  container: 479 pass, and the 44 stories that fail also fail on `origin/main`. One more,
  `chart-soap-live-block-editor` "Placeholder After Clearing", failed once in the full run and
  passed in three reruns of its file.
- Human review: feel-check the lively controls in the Preview, with and without reduced motion.

## 2026-12-06 Chart page loading frame

- Request (승욱): the centered "화면을 불러오는 중입니다" spinner appears too late on navigation; draw
  the screen's skeleton first, and compare plain `Skeleton` blocks with measured loading (Skullet).
- Change: `EmrPageLoadingSurface` accepts a `skeleton`; `ModuleDefinition.loadingSkeleton` supplies it;
  `WorkspaceFrame` paints it before mounting the main content. Chart registers `ChartPageLoading`.
  No read, permission or data contract changed.
- Measurement, production build with mock auth in the cloud container, home → 진료/차트 click to first
  paint, median of 7 runs (5 with 4x CPU throttle): before, spinner 214ms (970ms throttled); with
  frame-first mounting, plain blocks 175ms (842ms) and Skullet 254ms (1,168ms). Plain blocks chosen.
  Hosted data-read time is not covered by these numbers.
- Not done: other modules, the side panel's share of the click cost, and a frame-to-content fade.

## 2026-12-06 Loading frames for the other modules

- Request (승욱): apply the chart loading frame to the other modules that still show the spinner.
- Change: shared parts and frames in `src/components/emr/page-loading-frames.tsx` (work document,
  table workspace, settings form); module bindings in `src/modules/page-loading.tsx` for home,
  reception, lab, imaging, dispensing, billing, customer and hospital admin (settings sections use the
  form frame). Document side columns follow the layout store and drop at overlay widths. Chart now
  reuses the shared parts. Inpatient has no required reads and keeps no frame.
- Verification: `tests/page-loading-boundary.spec.ts` now expects the frame for all 17 cases (pass).

## 2026-12-07 Pre-work frame and module re-entry tests

- Request (승욱): the loading frame before an unclaimed order did not match the pre-work screen; also
  replace the dispensing in-document spinner. Chosen: pick the frame by the order pre-work presentation.
- Change: `PreworkPageLoadingFrame` (same shape as `EmrWorkEntryPage` + `PatientPreworkHeader`);
  order modules show it while pre-work is presented, the document frame after work starts.
  `EmrPageLoadingBoundary` accepts `skeleton`; the dispensing document boundary uses `OrderDocumentLoading`.
- Re-entry finding: with History API module switches (#1263) the URL changes about 80ms after the click and
  the switch commits about 90ms later (production build); dev takes ~300ms. Customer and hospital admin
  re-entry tests clicked back before the switch committed, so the module never left and did not re-read.
  The tests now wait until the previous screen has left. No product change.
