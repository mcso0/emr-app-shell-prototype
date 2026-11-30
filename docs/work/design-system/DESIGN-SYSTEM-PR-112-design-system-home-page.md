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

Remaining: the adaptation pass on the copied frame (승욱 deferred it on
2026-12-01), the case study page, realistic synthetic rows for the table
example, and the README.
