---
id: DESIGN-SYSTEM-PR-112
status: implemented
area: design-system
priority: P1
target_pr: PR from feat/design-system-home to main; 승욱 approved merge and Production on 2026-12-01 once the release gates pass
created: 2026-11-30
source_docs:
  - docs/design/system/DESIGN.md
dependencies: []
---

# Design System Site Pages

## Outcome And Scope

Add standalone pages under `/design-system` that present the CLAiR EMR design
system with the real shared components and synthetic data. 승욱 requested them
on 2026-11-30 as the portfolio edition of the design system site. A separate
open-source edition is built outside this repository and is not part of this
item.

The first version was four document-like pages. On 2026-12-01 승욱 asked
for the site to be recomposed after the Compass Design System site (`compass.designcompass.org`): take its page structure and its
layout, spacing, radius, animation and interaction values first, show things
visually, keep explanations in a docs tab or behind a click, and adapt the
result to CLAiR afterwards. This item now covers that recomposition.

Routes:

- `/design-system`: showroom home. Hero with a live card collage, a three-entry
  feature switcher, a component preview grid, pattern tabs over one large
  stage (the working dispensing workspace is the first tab), a foundations
  board, three process steps, questions, a closing block and the footer.
- `/design-system/components`: gallery of 33 live component examples in six
  categories. A card's name opens a dialog with a larger example, a one-line
  summary, short rules where the docs have them, and the source path.
- `/design-system/patterns`: gallery of six workflow patterns in wide cards.
  Wide patterns are scaled to the card and shown at full size in the dialog.
- `/design-system/docs`: introduction and principles.
- `/design-system/docs/foundations`, `/design-system/docs/patterns`,
  `/design-system/docs/decisions`: the earlier foundations, pattern rules and
  decision record pages, moved under the docs tab and set in the document
  layout.

The earlier routes `/design-system/foundations` and `/design-system/decisions`
no longer exist. `/design-system/patterns` is now the gallery; its rules are at
`/design-system/docs/patterns`.

Authorization: local implementation, verification and commits were approved
on 2026-11-30. On 2026-12-01 승욱 approved delivery in chat ("나중에 일단 배포
머지하자"). It is applied as bounded conditional approval for this work item:
push, PR, merge to `main` and the Production deployment once the release gates
pass. Automatic Preview is held (RELEASE-OPS-PR-005), so the release task makes
a one-off Preview for the exact head as part of that path. Not covered: paid
resources, project setting changes, and data or provider actions. Shared
components, tokens, proxy and auth code, data, and dependencies stay unchanged.

Work happens in the isolated worktree `.claude/worktrees/design-system-home` on
`feat/design-system-home`, rebased onto `5f76cd4a` before delivery. Primary
checkout WIP is untouched. Both versions ship in one PR.

## Ownership And Decisions

- Route files live in `src/app/design-system/`.
  - Frame: `layout.tsx`, `site.module.css`, `site-header.tsx`,
    `site-footer.tsx`, `site-parts.tsx`, `site-interactions.tsx`.
  - Home: `page.tsx`, `home-showcase.tsx`, `home-sections.tsx`,
    `clinical-workspace-demo.tsx`, `pattern-previews.tsx`.
  - Galleries: `gallery.tsx`, `components/page.tsx`,
    `components/gallery-items.tsx`, `patterns/page.tsx`,
    `patterns/pattern-gallery.tsx`, `patterns/pattern-examples.tsx`.
  - Docs, under the route folder `src/app/design-system/docs/`: `layout.tsx`,
    `docs-nav.tsx`, `doc-parts.tsx`, `page.tsx`, and the `foundations`,
    `patterns` and `decisions` folders. `inline-code.tsx` sits beside the home
    page.
- `site.module.css` is the single place for the frame's layout, spacing,
  radius and motion values. They were measured from the reference site on
  2026-12-01 at 1440px and 375px viewports: header 72px with four stacked blur
  layers, 1152px page width, 112px/144px section rhythm, 32px panel and 16px
  gallery card radius, 40px pill controls, hero intro reveal (1.5s, staggered
  0.16s), card and step reveals, the feature list expansion (480ms), and the
  gallery, docs and footer grids. Only structure and numbers were taken. No
  text, image, logo or code was copied. Colors, the type family and every
  component inside the frame are CLAiR's own.
- The frame's pill links, press scale (0.8), press ripple and reveal motion are
  site-frame styles, not product component changes. Gap noted, no component
  added: there is no shared component for marketing-style pill links, page
  section headers or scroll reveals.
- The frame reuses shared components where one exists: `Tabs` for the pattern
  tabs and the gallery filter, `Sheet` for the mobile menu, `Dialog` for the
  gallery detail. Frame classes override their size and shape only.
- The gallery examples use only props that the component files and their
  stories show. Usage was read from each component and its story before the
  examples were written. Components left out because they do not suit a small
  public preview: `OrderQueueSelectionSummary`, `EmrCopyLinkButton` (writes an
  app URL to the visitor's clipboard), `Sheet` as a card, `EmrPageHeader` and
  raw `Alert`.
- Gallery dialog rules restate `docs/design/system/DESIGN.md`, component file
  comments, stories and the pattern rules page. They add no new rule.
- No sign-in is required. `src/proxy.ts` only refreshes the session, and the
  pages read no workspace data and call no API. No proxy change was made.
- All records are synthetic. State lives in component state only. Copy follows
  the 합니다체 rule, including the questions on the home page.
- Foundations values are not copied into the page. `token-readouts.tsx` reads
  each token with `getComputedStyle` and computes contrast from the resolved
  colors, so the page cannot drift from the token files.
- The decisions page states only what the linked records state. Wording was
  checked against `DESIGN-SYSTEM-PR-091`, `DESIGN-SYSTEM-PR-049`,
  `DESIGN-SYSTEM-PR-109`, `docs/design/system/empty-info-state-contract.md`,
  `docs/design/system/cta-risk-taxonomy.md`,
  `docs/design/system/table-sort-filter-behavior.md` and
  `docs/completed/design-system/2026-10-12-storybook-accessibility-audit.md`.
  The home page's accessibility answer repeats the same audit figures.
- The save-recovery preview repeats the flow of the Storybook-only
  `Form Save Recovery` example because that example is not exported. Follow-up
  candidate: one shared example module used by both the story and this page.
- The counts in the home process section (114 work item files, 160 story
  files) were read from `origin/main` on 2026-11-30. The footer states that
  date.
- Below 1040px the hero collage scales down as one piece, as the reference
  does, so its cards are small on a phone. This is a copied behavior that the
  adaptation pass may change.

## Done Criteria And Verification

- Every route above renders, and the header, footer, docs list and gallery
  links lead to existing routes.
- Home: the feature switcher opens one entry at a time and swaps the stage.
  The pattern tabs switch the stage. Questions open one at a time. The hero
  collage, component cards and step tiles are live components.
- Components gallery: the filter shows the matching cards, a card name opens
  the detail dialog, and the document icon leads to the related docs section.
- Patterns gallery: six cards render, and wide patterns fit their cards.
- Docs: the page list marks the current page, the content column is 640px, and
  the contents list follows the scroll position.
- Mobile: the menu button opens a full-height menu that closes with Escape,
  and no page has horizontal overflow at 375px.
- Typecheck, lint on the changed files, the UX copy check and the docs check
  pass.

## Current Evidence

Local checks on the worktree, 2026-12-01, at `http://localhost:3111` with
synthetic data, in the app's browser pane at 1440x900 and 375x812:

- Home at 1440px: title 60px/78px/600 with -2.7px tracking, hero top padding
  72px, three 360px card columns, six-column footer and the fitted wordmark.
  Selecting `패턴` in the feature switcher changed the rows to 48px, 153px and
  48px and swapped the stage. Selecting `환자 정보 바` in the pattern tabs
  showed the context bar. Opening the fourth question closed the first.
- Home at 375px: title 44px/51.92px, hero top padding 28px, collage scale
  0.33, page padding 20px, no horizontal overflow. The menu opened at full
  height with a 0.36s transition and closed with Escape.
- Components gallery: 33 cards in four 339px columns with a 12px gap and 16px
  radius; the filter row sits under the header inside one 148px blur field.
  `상태와 알림` showed seven cards with the 0.52s enter animation. `버튼`
  opened a 640px dialog with the title, summary, example, three rules, source
  path and docs link.
- Patterns gallery: six cards in two columns rendered with scaled previews.
- Docs: all four pages rendered in the document layout at 1440px; the
  foundations page rendered at 375px with both side lists hidden and no
  horizontal overflow.
- `npx tsc --noEmit -p .`, `npx eslint src/app/design-system`,
  `npm run ux-copy:check` and `npm run docs:check` passed.

Seen during the check: the dev server once served a stale server render of
`token-readouts.tsx` after an edit, which caused one hydration warning. It
cleared after the file was recompiled. No code change was needed.

Not checked in this pass: the remaining gallery dialogs, every pattern tab and
table composition, the contents list highlight while scrolling, keyboard-only
use, a screen reader, dark mode, Safari and Firefox.

Not run in the local pass above: Storybook tests and Playwright suites. The
production build and the release gates run as part of delivery. Their results,
the Preview, the merge, the Production check and the rollback candidate are
recorded in the PR description, outside the checkout.

## Adaptation Pass 1: Preview Stages

승욱 chose this piece first on 2026-12-01, worded "부품이 잘 보이게": the live
examples looked small and empty inside the large cards. The page frame is
unchanged; `site.module.css` was not edited. The work was done on the branch
`claude/design-system-preview-polish-8dcb63`, based on `261173b5`, and released
with pass 2 through PR #1177 on 2026-12-01. See
[Release Of Passes 1 And 2](#release-of-passes-1-and-2).

What changed:

- `FitStage` (`site-interactions.tsx`) lays a preview out at a design width and
  scales that wrapper to the stage with a CSS transform. It now also scales up,
  to at most 1.4, and with `contain` it fits the stage height as well as the
  width. Component styles are not touched; popups render outside the wrapper at
  their normal size.
- `Gallery` wraps every card preview in `FitStage`. `GalleryItem.previewWidth`
  sets the design width. The detail dialog still shows the example unscaled.
- Components gallery: the 33 previews were recomposed with existing props and
  variants so that each card shows several variants or states, for example
  button variants with a disabled and an icon button, checkbox checked,
  unchecked, indeterminate and disabled, three select states, and selected and
  unselected queue cards.
- Patterns gallery: the six previews use `previewWidth`. The dispensing
  workspace now fits the card height, so its bottom edge is no longer cut. The
  patient context bar, table patterns and feedback previews use narrower design
  widths and so render larger.
- Home: the six `PreviewCard`s use `FitStage` and share four previews with the
  gallery through `component-previews.tsx`. The three feature switcher panels
  are scaled to their stage, up to 1.3.

Evidence, local worktree, 2026-12-01, `http://localhost:3111`, synthetic data,
headless Chromium through Playwright with reduced motion:

- Content size against the 291x232 stage at 1440px, before and after:
  dropdown menu 79x32 to 136x45, icon button 88x24 to 227x104, checkbox two
  rows to four states at 145x158, button 285x32 to 224x156 in three rows,
  status badge 291x56 to 215x105.
- At 375, 640, 768, 1024, 1280, 1440 and 1920px, none of the 33 component
  cards, 6 pattern cards and 6 home cards had content outside its stage, and no
  page had horizontal overflow.
- At 1440px the dropdown menu, select, popover, row action menu and tooltip
  opened next to their scaled triggers (4px to 6px gap). The toast and the
  dialog opened. The detail dialog showed `버튼`, `인라인 알림` and `대기열 카드`
  unscaled. The `입력` and `표와 목록` filters kept the fitted previews. The
  save recovery card stayed inside its stage after the failed save, and the
  workspace card after switching to `오류`. No console or page error.
- `npx tsc --noEmit -p .`, `npx eslint src/app/design-system`,
  `npm run ux-copy:check` and `npm run docs:check` passed.

Limits:

- The dropdown menu, dialog, popover, tooltip and toast cards show a larger
  trigger, not the opened surface. The shared overlays render through a portal
  and take no container, so showing them open inside a card needs a change to
  the shared components. That is outside this pass.
- The scale is applied after hydration. A visitor who prefers reduced motion
  can see a preview change size once at load.
- Not checked: Safari, Firefox, dark mode, keyboard-only use, a screen reader,
  and every detail dialog. Storybook tests, Playwright suites and the
  production build were not run.
- Seen, not changed: in the `빈 상태와 알림` pattern the empty state title sits
  left of its icon. It was the same before this pass.

## Adaptation Pass 2: Components Used By The Product

On 2026-12-01 승욱 asked to register the remaining components, limited to the
ones the product actually uses in its Production version. The work was done
on the same branch as pass 1 and released with it through PR #1177 on
2026-12-01. See [Release Of Passes 1 And 2](#release-of-passes-1-and-2).

How "used by the product" was decided: an import trace from the product routes
(`src/app/w`, `login`, `signup`, `find-id`, `reset-password`, `invite`,
`profile`, `workspace`, `auth`, `api`, the root layout and page) through every
`@/` and relative import, skipping stories, tests and fixtures. The tree is
`origin/main` at `261173b5`, which is the Production source. A file reached by
that trace counts as used. Feature flags and runtime conditions were not
evaluated.

Result:

- The 33 components already in the gallery are all reached by the trace.
- 46 more are now registered, so the gallery shows 79. A new `화면 구성`
  category holds the headers and panels.
- Not registered, with the reason:
  - Not reached from the product routes: `ui/resizable`,
    `emr/order-queue-summary`, `emr/text-side-panel`.
  - Storybook only: `ui/storybook-mcp-dogfood-search`,
    `emr/storybook-empty-info-feedback-patterns`,
    `emr/storybook-table-queue-patterns`.
  - Used only inside a registered component, never directly by a product
    screen: `ui/alert` (inside `인라인 알림`), `ui/toggle` (inside `필터 토글`
    and `토글 그룹`).
  - Already shown as a pattern: `emr/patient-context-bar`.
  - No screen output: `module-side-panel-context`, `side-panel-status-title`,
    `table-density`, `table-filter-builder-model`, `table-pinning`,
    `workspace-entry-loading-screen-motion`.

What changed:

- `components/form-overlay-examples.tsx`, `components/panel-examples.tsx` and
  `components/table-examples.tsx` hold the new examples. Each uses only props
  found in the component file, its stories or a product call site, with
  synthetic records.
- `components/gallery-items.tsx` registers the 46 items and the new category.
- `site.module.css` and the shared components were not edited.

Decisions inside the examples:

- `프로필 패널` moves focus to its close button when it mounts. The card copy
  is `inert`; the detail dialog shows the working panel.
- `명령 목록` (cmdk) scrolls its highlighted item into view when it mounts,
  which moved the whole page by 1087px on load. The example starts with no
  highlighted item. After the fix the page stays at the top.
- `진입 화면` is a full-screen layer in the product. The example keeps it
  inside a frame with `absolute` and an isolated stacking context.
- `데이터 표` leaves the memo column out of the card and shows it in the detail
  dialog. `환자별 대기열` starts with no selected row because a selected row
  scrolls itself into view.

Evidence, local worktree, 2026-12-01, `http://localhost:3111`, synthetic data,
headless Chromium through Playwright with reduced motion:

- At 375, 768, 1024 and 1440px the gallery showed 79 cards, none with content outside
  its stage, no horizontal overflow, no console or page error, focus on the
  body and the page at the top after load.
- At 1440px: the three `다이얼로그 틀` variants, `확인 다이얼로그`, `시트`,
  `팝오버 틀`, the `업무 시작 버튼` confirmation and the `표 필터 버튼` popover
  opened and closed. `링크 복사 버튼` wrote the link and showed its toast. The
  `이력 정렬과 필터` search narrowed three rows to one. `데이터 표` sorted by
  amount. The `프로필 패널` detail took focus on its close button and switched
  tabs. The `화면 구성` filter showed 13 cards.
- `/design-system` and `/design-system/patterns` returned 200. They were not
  re-screenshotted in this pass; their files were not edited.
- `npx tsc --noEmit -p .`, `npx eslint src/app/design-system`,
  `npm run ux-copy:check` and `npm run docs:check` passed.

Preview check, 2026-12-01, PR #1177, commit `79ff59a1`:

- A one-off Vercel Preview was made for that exact commit
  (`dpl_7StvMXfbjWAsffkfdbhhqatFZ6L5`, `READY`). The automatic Preview was
  skipped by the project's Ignored Build Step, and that project setting was
  the same before and after.
- The Preview is behind Vercel sign-in. It was opened in 승욱's signed-in
  ego-browser at a 2548px-wide window.
- The components gallery showed 79 cards, none with content outside its stage
  or empty, no horizontal overflow, and the page stayed at the top. The `입력`
  variant of `다이얼로그 틀`, `확인 다이얼로그`, `시트`, the `업무 시작 버튼`
  confirmation and `팝오버 틀` opened and closed. The `화면 구성` filter showed
  13 cards. The patterns page showed 6 cards with none cut, and the home page
  loaded.
- Not checked on the Preview: narrow widths, console errors, and the other
  overlays. Those were checked locally only.
- Found there and fixed in the next commit: in `지시서 헤더` the title sat 1px
  from the frame edge while the rows below sat 17px in. The example used
  `chartAligned`, which is for the chart screen's own edge. It now uses the
  `px-4 py-3` wrapper of the inpatient call site, and both start at 17px. This
  fix was checked locally at 1440px and 375px, not on a Preview.

Limits:

- Tall panels are scaled down to fit the 232px stage, between 0.5 and 0.65 of
  full size for `데이터 표`, `표 필터`, `표 화면 헤더`, `프로필 패널`,
  `업무 시작 전 화면`, `사이드 패널` and `오더 대기열 패널`. The detail dialog
  shows them at full size.
- `시트`, `다이얼로그 틀`, `확인 다이얼로그` and `팝오버 틀` show a trigger, for
  the same portal reason as in pass 1.
- `페이지 헤더`, `지시서 헤더` and `표 화면 헤더` each render an `<h1>` inside
  the shared component, so the gallery page now has several `<h1>` elements.
- `링크 복사 버튼` copies a link to a workspace that does not exist (`demo`).
- Seen, not changed: the close button of `ui/sheet` has the English
  screen-reader label `Close`; the `일시중지` state icon uses fixed hex colors.
- Not checked: 640, 1280 and 1920px, Safari, Firefox, dark mode,
  keyboard-only use, a screen reader, every detail dialog, Storybook tests
  and Playwright suites. The production build ran later as a release gate.

## Release Of Passes 1 And 2

승욱 approved the merge to `main` on 2026-12-01, on the condition that CI
passed. PR #1177 was squash-merged the same day as `3e3208a5`. The full
record, with the check run, deployment ids and the rollback candidate, is a
comment on that PR, outside the checkout.

- Candidate `66b42eff`: the required PR `Release Check` passed on it. Locally
  `security:secrets`, `docs:check`, `git diff --check`, `lint`,
  `tsc --noEmit` and `build` passed.
- A one-off Preview of the candidate was `READY`. In a signed-in browser at a
  2548px-wide window the components gallery showed 79 cards, none cut or
  empty, and the `지시서 헤더` title and rows both sat 17px inside the frame.
- Production was `READY` on the merge commit. On
  `emr-app-shell-prototype.vercel.app`, `/login`, `/design-system`,
  `/design-system/components` and `/design-system/patterns` returned 200. The
  components gallery showed 79 cards, none cut or empty, with no horizontal
  overflow and the page at the top after load. `확인 다이얼로그` and `시트`
  opened and closed. The patterns page showed 6 cards and the home page
  loaded.
- Not checked on Production: narrow widths, console errors, the other
  overlays, Safari, Firefox, dark mode, keyboard-only use and a screen reader.
- The release changed no data, API, permission or migration.

Remaining: the rest of the adaptation pass on the copied frame (승욱 deferred
frame restyling, calmer motion and the mobile hero collage on 2026-12-01),
docs links for the new gallery items, the case study page, realistic synthetic
rows for the table example, and the README.
