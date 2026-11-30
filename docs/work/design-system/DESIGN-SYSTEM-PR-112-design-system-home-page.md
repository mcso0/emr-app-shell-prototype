---
id: DESIGN-SYSTEM-PR-112
status: implemented
area: design-system
priority: P1
target_pr: Local commit on feat/design-system-home; push, PR, merge and Production need explicit approval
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

This slice has four pages:

- `/design-system`: a working dispensing workspace (queue side panel, patient
  context bar, order table, status actions, and a state switch for ready,
  loading, empty, error and no-permission), principles, the status system,
  three workflow pattern previews, and process notes
- `/design-system/foundations`: color, type, spacing and density, shape and
  depth, and writing rules, with token values and contrast ratios read in the
  browser
- `/design-system/patterns`: six workflow patterns (patient context bar, queue
  card, status badge, table and queue compositions, save-failure recovery, and
  choosing between empty state, info box and inline alert), each with usage
  rules and a live example
- `/design-system/decisions`: six decisions with background, decision and
  verification, each linked to its repository record, and a dated timeline

Authorization covers local implementation, local verification, and a local
commit on the feature branch (approved 2026-11-30). Push, PR, merge, Preview
and Production are not authorized yet. Shared components, tokens, proxy and
auth code, data, and dependencies stay unchanged.

Work happens in the isolated worktree `.claude/worktrees/design-system-home` on
`feat/design-system-home`, based on `815f4b11`. Primary checkout WIP is
untouched.

## Ownership And Decisions

- Route files live in `src/app/design-system/`. `page.tsx`,
  `foundations/page.tsx`, `patterns/page.tsx`, `decisions/page.tsx`,
  `site-header.tsx` and `inline-code.tsx` are server-safe modules.
  `clinical-workspace-demo.tsx`, `pattern-previews.tsx`,
  `patterns/pattern-examples.tsx` and `foundations/token-readouts.tsx` are
  client components.
- The patterns page restates the usage guidance in `docs/design/system/DESIGN.md`,
  the component stories, and the component reference kept for this repository.
  It adds no new rule. Its table example reuses `StorybookTableQueuePatterns`,
  so that example still shows the Storybook placeholder rows.
- The pages compose existing components only: `EmrPageHeader`, `EmrSubpanel`,
  `EmrSubpanelTitle`, `EmrSubpanelBody`, `EmrListGroup`, `EmrTaskQueueCard`,
  `EmrQueueEmptyState`, `EmrQueueLoadingState`, `EmrMainContentHeader`,
  `EmrPatientContextBar`, `EmrStatusBadge`, `EmrInlineAlert`, `EmrEmptyState`,
  `Table` with `EmrTableHeaderCell` and `EmrTableCellText`,
  `EmrTableDensitySelector`, `SegmentedControl`, `Button`, `Field`, `Input`, and
  `StorybookTableQueuePatterns` (`action-cell`).
- No sign-in is required. `src/proxy.ts` only refreshes the session, and the
  pages read no workspace data and call no API. No proxy change was made.
- All records are synthetic. State lives in component state only. Copy follows
  the 합니다체 rule.
- Foundations values are not copied into the page. `token-readouts.tsx` reads
  each token with `getComputedStyle` and computes contrast from the resolved
  colors, so the page cannot drift from the token files.
- The decisions page states only what the linked records state. Wording was
  checked against `DESIGN-SYSTEM-PR-091`, `DESIGN-SYSTEM-PR-049`,
  `DESIGN-SYSTEM-PR-109`, `docs/design/system/empty-info-state-contract.md`,
  `docs/design/system/cta-risk-taxonomy.md`,
  `docs/design/system/table-sort-filter-behavior.md` and
  `docs/completed/design-system/2026-10-12-storybook-accessibility-audit.md`.
  Timeline dates come from the work item front matter.
- The save-recovery preview repeats the flow of the Storybook-only
  `Form Save Recovery` example because that example is not exported. Follow-up
  candidate: one shared example module used by both the story and this page.
- The counts in the home process section (114 work item files, 160 story
  files) were read from `origin/main` on 2026-11-30. The page labels them with
  that date.
- Gap noted, no component added: there is no shared component for page or
  in-page section links. The pages use `next/link` and plain anchors with
  existing tokens.

## Done Criteria And Verification

- The four pages render and link to each other through the shared header.
- Patterns: six sections render with rules and live examples. The patient
  context bar example switches between clinical, billing (guardian first) and
  loading views. The table example switches between the eight compositions.
- Home: selecting a queue card updates the context bar and the order table.
  `조제 시작`, `일시중지`, `다시 진행` and `조제 완료` update the status badge,
  the queue group and the toast. The state switch shows distinct loading,
  empty, error and no-permission states, and `다시 시도` returns the error state
  to ready. The save-recovery preview fails on the first save, keeps the input,
  and succeeds on retry.
- Foundations: token values, type sizes, control heights and contrast ratios
  are read from the running page. The density selector changes the row height.
- Decisions: six decisions and thirteen timeline rows render with working
  record links.
- Typecheck, lint on the changed files, the UX copy check and the docs check
  pass.
- The page body has no horizontal overflow at 1440px and 390px. Wide content
  scrolls inside its own frame.

## Current Evidence

Local checks on the worktree, 2026-11-30, at `http://localhost:3111` with
synthetic data:

- Home: queue selection, the four status actions (`조제 시작`, `일시중지`,
  `다시 진행`, `조제 완료`), the error state with `다시 시도`, the
  no-permission state and the save-recovery flow behaved as listed above.
- Foundations readouts: text contrast on the app surface 19.9:1, 12.7:1, 4.8:1,
  3.4:1 (placeholder), 5.4:1 and 4.9:1; status text on its own background
  7.4:1, 8.5:1, 6.3:1, 7.0:1, 6.2:1 and 11.4:1; type sizes 11px to 18px;
  control heights 24px to 40px matching the rendered buttons. Selecting
  `넓은 간격` changed the row height to 52px.
- Decisions: six articles, thirteen timeline rows, and the header marks the
  current page.
- Patterns: six sections rendered. The billing view put the guardian before the
  patient, and selecting `행 선택` showed the checkbox table. The loading view,
  the other table compositions and the feedback retry were not clicked in this
  pass.
- Width check: `scrollWidth` equals the viewport width at 1440px and 390px on
  all four pages. Home was also checked at 768px.
- `npx tsc --noEmit`, `npx eslint src/app/design-system`,
  `npm run ux-copy:check` and `npm run docs:check` passed.

Not run: production build, Storybook tests, Playwright suites, and any Preview
or Production check.

Remaining: the case study page, realistic synthetic rows for the table
example, and the release decision.
