---
id: DESIGN-SYSTEM-CLAIR-EMR
type: Design System
title: "CLAiR EMR Design"
description: "Defines the CLAiR EMR visual, interaction, writing, density, token, and component design standards."
version: "alpha"
name: "CLAiR EMR"
status: "active"
area: design
doc_type: design-system
tags: [design-system, ui, ux-writing, tokens, components, density]
updated: "2026-11-29"
last_updated: "2026-11-29"
source_docs:
  - "docs/design/references/linear-app/DESIGN.md"
  - "docs/design/system/light-operational-foundation.md"
  - "docs/design/system/border-shadow-depth-contract.md"
  - "docs/design/system/empty-info-state-contract.md"
  - "docs/engineering/current-status.md"
---

# CLAiR EMR Design

CLAiR EMR is a bright operational workspace for veterinary outpatient work. The interface should feel quiet, precise, and durable across long clinical sessions. It is not a marketing canvas, a dark-mode concept, or a decorative dashboard.

## Product Stance

The product is organized around real hospital work: reception, charting, lab, imaging, dispensing, treatment, billing, inpatient care, customer management, and hospital administration. Design decisions should make these workflows easier to scan, compare, and continue.

Keep the screen useful before it is expressive:

- show the patient, guardian, encounter, owner, assignee, status, amount, and due time near the action they affect
- use compact layouts that preserve context instead of forcing navigation
- keep status and medical semantic colors stable
- prefer product data, tables, queues, and forms over explanation text
- make the selected item obvious without making every card visually loud

## Korean UX Writing Baseline

User-facing Korean product copy uses 존댓말. Conversation settings for agents,
internal developer notes, and synthetic user-authored clinical content do not
determine the product voice.

Product copy uses `합니다체` throughout (decided 2026-11-28). This includes
toasts and success messages; `해요체` (`~어요`, `~예요`, `~할까요?`, `~하세요`) is not
used. `npm run ux-copy:check` blocks new `해요체` endings outside Storybook files.

- use `합니다체` for system facts, status, explanations, restrictions, and errors
- use `~해 주세요` when the user needs to take an action
- use `~하시겠습니까?` for confirmation questions
- keep action labels concise, such as `저장`, `취소`, and `다시 시도`
- name the retry action `다시 시도` on buttons and in accessible names, and write
  `다시 시도할 수 있습니다` in messages; do not use `재시도` in product copy
  (decided 2026-12-01). `다시 불러오기` remains for reloading data
- use workflow terms for status labels as they are: `요청`, `대기중`, `진행중`,
  `조제중`, `일시중지`, `재요청`, `완료`, and `취소`
- preserve the meaning, permission boundary, recovery path, and mock/live
  disclosure when correcting tone
- do not rewrite user-authored notes, clinical records, fixture content that
  represents authored records, machine error codes, or developer-only guidance

## Foundation

The first visual foundation is the Light Operational Foundation.

CLAiR keeps the generated Clair token output as the base layer and adds a small EMR alias layer above it:

- `--emr-surface-app`: app canvas
- `--emr-surface-workspace`: near-white work canvas
- `--emr-surface-panel`: primary panel surface
- `--emr-surface-muted`: low-emphasis headers and nested surfaces
- `--emr-state-hover`: black 4% interaction overlay
- `--emr-state-selected`: black 6% selection overlay
- `--emr-state-active`: black 8% pressed or stronger active overlay
- `--emr-border-subtle`: neutral/100 for small elements and low-emphasis internal separators
- `--emr-border-default`: neutral/200 for ordinary cards, rows, controls, and panel-internal boundaries
- `--emr-border-strong`: neutral/300 for layout-level boundaries and large component outer edges
- Structural borders must use this three-token hierarchy. The removed
  `--emr-line-subtle`, `--emr-line-hairline`, `--emr-line-default`, and
  `--emr-line-strong` aliases must not be reintroduced.
- `--emr-accent`: sparse information, link, and limited brand identity accent
- `--emr-accent-subtle`: subtle information or brand accent fill, not default selected state
- `--emr-radius-control`: compact controls
- `--emr-radius-panel`: panels and repeated cards

Generated files such as `src/styles/tokens/clair.css` should not be edited by hand.

### Open source tokens

CLAiR is merging onto a separate open source clinical design system
(DESIGN-SYSTEM-PR-113). Its token names have no prefix, for example
`--surface-panel`, `--line` and `--status-info-fg`.

- The token installer adds these tokens to `src/app/globals.css`. Do not edit
  the installed tokens. Change them in the open source system, then install
  them again.
- Where both systems have a token for the same role, the `--emr-*` token points
  to the open source token. The shadcn tokens `--primary`,
  `--primary-foreground`, `--input` and `--brand-foreground` do the same.
  Screens keep using these names.
- The CLAiR theme is the last block in `globals.css`. It holds only `--brand`,
  which stays a CLAiR value, and the `--selection` formula (see the comment
  there). The text, command and status colours use the open source values. Each
  of their status sets passes 6:1 for text on its own background and on white.
- `--ring` is still a CLAiR value. `--focus` is the open source focus colour,
  and only installed open source components use it.
- Product-only tokens, such as the nav rail, calendar and chart tokens, stay in
  `emr-foundation.css`.

### Operation-result toasts

Operation-result Sonner toasts use the application's light palette and sit
16px from the viewport top and right on desktop and mobile. Their position is
independent of shell headers and the separately owned live-notification stack.
Keep the existing maximum of three visible operation toasts.

The 24px close button is transparent at rest, uses `--emr-state-hover` (black
4%) on hover, and `--emr-state-selected` (black 6%) while pressed. This quiet
dismiss command has no persistent selection; the 6% press is a scoped exception
to the general 8% active token. Preserve its accessible label, keyboard
dismissal, and visible focus ring. Scope these styles to the toaster and make
them independent of Sonner's runtime stylesheet insertion order.

When the compact side panel is modal, `Alt+T` leaves keyboard focus inside the
panel. Close the panel with `Escape` to use the toast shortcut again.

## Color

CLAiR uses a bright clinical surface ladder:

CLAiR follows the Neutral Command + Semantic Status direction:

- primary is command ink, not brand blue
- equal-channel Neutral surfaces carry app, workspace, panel, header, nested,
  and disabled structure
- black-alpha overlays carry interaction state: hover 4%, selected 6%, and
  active 8%
- blue is reserved for information, links, and limited brand identity moments
- success, warning, danger, info, and neutral status colors stay semantically distinct

- app canvas: white operational background
- workspace: Neutral `#FCFCFC` work canvas
- panel: white surface
- muted surface: Neutral 50 (`#FAFAFA`) for table headers and quiet nesting
- disabled surface: Neutral 100 (`#F5F5F5`)
- interaction state: black 4% hover, black 6% selected, black 8% active
- border ladder: neutral/100, neutral/200, and neutral/300 mapped by structural hierarchy
- accent: sparse information, link, and limited brand identity signal
- focus: neutral gray ring through the shared `--ring` token by default

### Text Color

- `--emr-text-primary`: body text; `--emr-text-secondary`: supporting body text
- `--emr-text-tertiary`: metadata and counts
- `--emr-text-placeholder`: input placeholders only, never real content
- `--emr-text-disabled`: text on `--emr-surface-disabled` inputs
- `--emr-text-link`: links; `--emr-text-danger`: error text

### Status Color Sets

Each status uses its background, border and text tokens together, for example
`--emr-status-success-bg`, `--emr-status-success-border` and
`--emr-status-success-text`. Do not mix tokens from different sets.

| Status | Token set | Typical use |
|---|---|---|
| info | `--emr-status-info-*` | `진행중`, `조제중`, information alerts |
| success | `--emr-status-success-*` | `완료`, success alerts |
| warning | `--emr-status-warning-*` | `재요청`, warning alerts |
| danger | `--emr-status-danger-*` | `취소`, error alerts, destructive actions |
| hold | `--emr-status-hold-*` | `일시중지` |
| neutral | `--emr-status-neutral-*` | `요청`, `대기중` |

Do not use color alone to show status. Status badges carry a text label.

Status colours shared with the open source system are the six sets above. The
schedule shifts `clinical`, `reception` and `leave` point at the info, success
and warning sets, so they change with them. Other product-only tokens use their
own status-like colours and still use CLAiR's palette. Examples are the side
panel state icons, calendar task colours, the `support` schedule shift and
`--emr-calendar-lane-status-text-*`.

### Brand

- `--brand` (`sky 500`) is for the logo tile and limited brand identity
  moments. Do not use it for command buttons.
- `clair-color-atomic-*` values are the source palette. Screens use them
  through semantic tokens (`--emr-*` and the shadcn layer).
- `public/clair-logo-mark.svg` is a white single-color mark. Place it on a
  `--brand` tile or a dark background.
- `public/clair-pwa-icon.svg` and the other PWA icons are for the app icon only.
- Do not redraw or recolor the logo.

Do not collapse the product into one brand color. Medical, billing, warning, danger, success, pending, and completed states keep their semantic colors.

`--emr-surface-hover` and `--emr-surface-selected` remain compatibility aliases
only. New implementation must use `--emr-state-hover`,
`--emr-state-selected`, or `--emr-state-active` so a static surface role is not
confused with an interaction state. Pinned table cells must compose the state
overlay over their opaque base surface so scrolling content cannot show through.

## Scroll Boundaries

All app scroll containers stop at their boundaries without rubber-band bounce
or scroll chaining to an ancestor. `src/app/globals.css` covers the document,
textareas, shared scroll viewports, and scroll utilities; CSS modules apply
`overscroll-behavior: none` on their scroll owners. Do not apply this rule to
clipping-only children: their wheel input must reach the scroll owner.
Keep native scrolling, wheel handlers,
horizontal scrolling, and scrollbar interactions unchanged within bounds.

## Typography

The app shell uses the self-hosted Pretendard variable font package as the primary sans stack. This improves Korean UI rhythm while keeping system fallbacks available.

Use typography for scanning, not drama:

- compact panel titles: 14-16px, semibold
- dense table and list body: 12-13px
- page-level titles: restrained, usually 18-24px
- no negative letter spacing
- no viewport-based font scaling

Shared EMR typography roles are available for repeated operational UI rhythm:

- `emr-text-micro`: 11px micro metadata
- `emr-text-metadata` / `emr-text-status`: 12px badges, counters, compact status labels
- `emr-text-dense` / `emr-text-dense-label`: 13px dense lists, queue cards, and side-panel metadata
- `emr-text-body` / `emr-text-section`: 14px compact body and section labels
- `emr-text-compact-title`, `emr-text-panel-title`, `emr-text-dialog-title`: compact title steps for EMR panels and dialogs

## Icon Stroke

Approved on 2026-10-20: stroke-based UI icons use a nominal `strokeWidth` of
`1.5` by default. This value is in SVG coordinates, not a fixed screen-pixel
width. Preserve normal viewBox scaling: a `1.5` stroke in a 24px viewBox renders
as 1 CSS px at a 16px display size.

- Apply the default through the shared Obra adapter and the separately owned
  direct Lucide/Obra usages. Respect explicit `strokeWidth` overrides.
- Preserve icon paths, viewBox, display size, button targets, spacing, meaning,
  and interaction states. A stroke-default change does not authorize replacing
  the icon shape or changing its behavior.
- Do not add strokes to filled CDS/GNB paths, crop their viewBox, or use a
  global CSS override to normalize their visual weight.
- Keep existing custom `1.8`, `1.4`, and `1.6` strokes as separate exceptions.
  Review them within an explicitly scoped change rather than changing them
  automatically with the default.
- Verify affected small icons and states in their actual callers and relevant
  Storybook stories. Local checks do not establish deployment or user acceptance.

## Icon And Label Spacing

Approved on 2026-10-20: a directly adjacent horizontal semantic icon and label
use 4 CSS px between a 12px SVG box and the label, or 6 CSS px for a 16px SVG box.
Measure the displayed SVG box, not painted paths or the text glyph outline.
Preserve icon dimensions, typography, control height, outer padding, stroke,
viewBox, states, and interaction. The 14px, 20px and 24px cases remain undecided.

- Apply the rule to the actual icon-label pair, not every gap in its parent.
  Keep counts, actions, keyboard hints and other sibling spacing independently
  owned. Group the pair only where that separation is necessary.
- Button density does not decide this gap when its icon has an explicit size:
  a compact Button with an explicit 16px icon still uses 6px. The normal compact
  Button 12px icon keeps 4px. Existing undecided-size overrides remain unchanged.
- Keep independent trailing dropdown arrows, selection checks and sort
  indicators outside this semantic-pair rule. Preserve their reserved slots.
  Tile, illustration and card identity slots are also separate structures.
- Input adornments use text insets rather than flex gaps. Include input border,
  padding and any icon-slot inset when checking the SVG-box-to-content distance.
- A 16px default inline-alert glyph remains centered in its existing 20px slot;
  the slot's 2px trailing inset plus 4px content gap gives the required 6px.
  The icon-box and caller-supplied custom-icon layouts retain separate contracts.
- Validate real callers and existing Storybook stories. Source-class arithmetic
  does not prove browser geometry; list unresolved dynamic/custom cases explicitly.

## Spacing And Density

- Use the `clair-spacing-*` scale. The base grid is 8px, with 4px steps for
  fine adjustment.
- Use the `clair-control-height-*` scale for controls: `md` (32px) for default
  buttons and inputs, `xs` (24px) or `sm` (28px) inside dense tables, and `lg`
  (36px) where a larger target is scoped.
- Table density changes presentation only. Default row heights are
  `compact` 36px, `standard` 44px and `comfortable` 52px; header heights are
  36px, 40px and 44px.
- `EmrDataTable` overrides these values: rows 36px, 40px and 52px; headers
  36px, 36px and 44px.

## Shape

Most EMR surfaces should be compact:

- controls: 8px radius (`--emr-radius-control`)
- panels and repeated cards: 12px radius (`--emr-radius-panel`)
- large decorative rounding is avoided
- pills are reserved for status, segmented filters, and short chips

Cards should not be nested inside other decorative cards. Use panels for layout and cards only for repeated work items, dashboard metrics, or modal content.

## Border And Elevation

Use `docs/design/system/border-shadow-depth-contract.md` as the implementation contract for border line strength, radius roles, and shadow depth.

- Borders carry most structural separation: use `--emr-border-subtle` for small quiet separators, `--emr-border-default` for ordinary panel-internal and component boundaries, and `--emr-border-strong` for major layout-level edges.
- In-flow panels, tables, info boxes, empty states, and read-only rows/cards are flat by default.
- Enabled action surfaces use the lowest shadow depth to signal clickability when they open, move, add, create, delete, search, submit, or trigger a menu.
- Stronger shadows are reserved for real depth: floating popovers/menus, drawers, dialogs, and command overlays.

| Depth | Token | Use |
|---|---|---|
| E0 flat | none | panels, table wrappers, info boxes, empty states, read-only cards |
| E1 action | `--clair-shadow-xs`, `--clair-shadow-sm` | enabled buttons, dropdown triggers, cards that open or move |
| E2 floating | `--clair-shadow-md` | menus, popovers, autocomplete |
| E3 overlay | `--clair-shadow-lg`, `--clair-shadow-xl` | drawers, sheets, dialogs, command palette |

- Remove the shadow from disabled actions.
- Selected, focus, dirty, warning, danger, and disabled states should use state/status tokens rather than generic shadow.
- Do not add raw shadow stacks or new elevation aliases unless a scoped implementation issue proves a repeated role.

## Layout

CLAiR screens favor operational density:

- persistent nav rail (`--emr-navrail-width`, 52px) and top menu
- desktop-first: the design reference width is
  `--clair-layout-app-shell-min-width` (1280px), but the code does not
  enforce it
- module side panels for queues and grouped navigation
- patient context bars near clinical work
- chart is the visual and identity-composition baseline for dispensing/treatment,
  lab, and imaging patient context bars: patient name, breed, sex/neuter, age;
  then guardian relationship and contact. Work-specific trailing metadata may
  differ. Reuse the shared bar rather than duplicating screen-local geometry.
- billing keeps guardian-first ordering, multiple patient identities, masked
  contact, and billing summaries, but follows the same context-bar surface,
  spacing, icon treatment, typography, profile interaction, and overflow controls.
  Visual alignment must not change billing data or calculations.
- initial page/selected-record reads use the whole-page loading boundary in
  `empty-info-state-contract.md`; information bars, internal tabs and body appear
  together after required reads finish. A module may register a synthetic loading
  frame that replaces the centered spinner and paints before its content mounts
  (every module with required reads; inpatient keeps the spinner). Shared skeletons remain available for
  independent partial reads and same-page refresh. Preserve resolved values,
  explicit failure/denial/missing states, accessible busy descriptions and
  reduced-motion behavior. Do not add artificial loading delays.
- measured loading for the approved small read-only profile, summary and
  card/list slices uses `EmrMeasuredLoading` with synthetic presentation content.
  Real loaded data, fetching owners and editors never enter the measurement
  boundary. Keep existing content during same-scope refresh/pagination; clear it
  on subject/workspace changes and authorization denial. Errors and empty states
  remain explicit. Existing table/calendar/field skeletons and saving/upload
  progress retain their current owners. Skullet 0.0.3 is pinned; verify the
  no-persistence and accessibility stories before upgrades. Scope and evidence:
  [approved adoption](../../work/customer/CUSTOMER-PR-002-patient-guardian-profile-side-panel.md#2026-11-03-approved-measured-loading-adoption).
  Page-level required reads take precedence: keep these slices inside the page
  boundary until the complete page is ready; independent partial reads may
  continue to display their existing skeletons.
- central workspaces for forms, tables, charting, and result entry
- right panels for summary, history, or focused auxiliary work
- every top-level module exposes exactly one effective main-content header at
  its existing shell or feature ownership boundary
- home, treatment, lab, imaging, dispensing, billing, and inpatient use the
  fixed 56px shared-header mode; clinical features keep their selected patient
  context inside this frame and preserve an empty frame before selection
- reception uses its feature-owned 56px `ScheduleToolbar` as the effective
  main-content header and does not register an additional shared header
- hospital-admin, customer, chart advanced search, personal profile settings,
  and workspace membership management use the adaptive mode
  (`heightMode="adaptive"`): 44px only when the browser viewport matches
  `(min-width: 1024px) and (max-height: 1279px)`, otherwise 56px
- the shared frame centralizes height only. It does not move feature state,
  patient content, back actions, routes, menus, or side-panel ownership into
  the shell
- table workspaces use `#FCFCFC` for the content frame and keep the table
  header directly adjacent to the first row with no added gap

The first viewport should show real product state. Avoid landing-page composition inside application routes.

## Components

Shared base parts come from the open source design system. The parts that match
are installed unchanged in `src/components/clinical`. Change them in the open
source system and install them again. Do not edit them in place. Parts that
CLAiR composes differently stay in `src/components/ui` and use the open source
classes and tokens. The full list is in
`docs/work/design-system/DESIGN-SYSTEM-PR-113-open-source-design-system-merge.md`
(Stage 5).

Shared primitives should carry the visual system:

- `EmrSubpanel`: module panels and compact side surfaces
- `EmrListItem`: simple selectable side-panel rows without patient identity or
  card actions. No application screen uses it yet; only the Subpanel Storybook
  stories exercise it. Queue work items use `TaskQueueCard` instead.
- `EmrSidePanelCard`: selectable side-panel work-queue card surface. Use it
  through `TaskQueueCard`, which always passes `selectionVariant="modulePanel"`
  (home, reception, lab/imaging, billing, patient queue, order queue). The
  `accentBar` variant is the component default, but no application screen uses
  it, and its 4px left selection bar conflicts with the no-side-stripe
  selection rule in `border-shadow-depth-contract.md`; do not use it in new
  screens.
- `EmrModuleListSidePanel`: CDS.V2 grouped module navigation. The current
  geometry source is Figma node `27794:28010`. The component fills the shell's
  allocated module-panel width instead of owning a fixed width; rows keep an
  8px horizontal inset, 16px between top-level groups, 2px within groups, 36px
  top-level height, 32px leaf height, 26px child-list offset, and 13/18px item
  typography. Nested group labels and count badges use 12/16px.
- `EmrDataTable` and `Table`: dense operational tables
- `SegmentedControl`: compact filters and mode switching
- `StatusBadge`: stable semantic state labels
- `EmrRequiredIndicator`: shared required-field marker using the dedicated `--emr-form-required-indicator` token; keep native `required` or `aria-required` semantics on the associated control

Patient context bars keep patient and encounter facts visible near clinical work. The shared CDS.V2 patient bar uses patient, guardian, vital, and memo sections in that order. Its standard memo set is shown as four compact inline actions (`방문목적`, `보호자메모`, `환자메모`, `수납메모`) while one shared popover retains summaries, locked states, and unavailable reasons. Do not create screen-local patient-bar or memo-layout variants.

Tabs and density controls have a stricter UX contract:

- workspace tabs are shell navigation, not filters
- section tabs switch peer panels in one screen context
- segmented controls and filter buttons narrow or mode-switch data without pretending to be navigation
- table density is presentation-only and uses `compact`, `standard`, and `comfortable`
- table density uses one compact outline selected-value dropdown button with Korean interval copy and a downward chevron; the menu exposes `좁은 간격`, `기본 간격`, and `넓은 간격`

The CDS.V2 medium segmented control maps to `SegmentedControl` with `variant="tabs"` and `size="md"`: a 32px neutral-alpha group with 2px inset, 12px outer radius, contiguous 28px items with 8px horizontal padding and 10px radius, `body/2/normal` typography, and `shadow-sm` on the selected white item. Compact `xs` and `sm` modes keep their existing denser contracts.

New shared primitives should be added only when a repeated pattern is stable across screens.

## Interaction

Interaction should be predictable and low-friction:

- hover can reveal secondary actions
- selected state must be visible without hover
- destructive or workflow-final actions require confirmation
- filters should keep context visible where possible
- queue header search opens inline in place, keeps the current tab/filter/sort scope, shows a compact `검색 결과 N건` summary only while a query is active, and clears the query when closed
- context-bar memo actions are secondary review actions; they may summarize current state or explain unavailable source screens, but they must not imply live persistence or cross-module editing unless separately scoped
- charts, orders, and billing actions remain session-only until explicitly connected to live persistence
- motion follows the Motion section below

## Motion

The more often a staff member triggers something, the less it moves. Feedback that answers input at
once is welcome; motion that makes someone wait is not. Decided with 승욱 on 2026-12-05.

Before adding motion, check in this order and stop at the first failure:

1. Frequency. See the table below.
2. Purpose. It must be one of: feedback, showing where something came from, showing a state change,
   softening an abrupt change. "It looks good" is not a purpose.
3. Data being read (values, tables, chart body) does not move for decoration.

| Frequency | Examples | Rule |
| --- | --- | --- |
| 100+ a day | shortcuts, command palette, table row hover and selection, menu item highlight, panel content on a tab change | no motion |
| tens a day | hover, press, checkbox, radio, switch, fold | color or feedback at `fast`, small distance |
| occasional | dialog, sheet, side panel, toast | standard motion, 160 to 180ms |
| rare | workspace entry, completion | `slow` and longer allowed |

A keyboard-initiated action does not animate, whatever its frequency.

### Tokens

`--clair-motion-*` in `src/styles/tokens/clair.css` is the only set of values. That file is generated:
do not edit it. `globals.css` gives short names (`--motion-fast`, `--motion-panel-enter`,
`--motion-panel-exit`, `--motion-drawer-enter`, `--motion-drawer-exit`, `--ease-standard`) that point
at the tokens. framer-motion reads the same values from `src/lib/motion.ts`. Do not type a duration,
a cubic-bezier or a Tailwind default such as `duration-150` in a component.

| Token | Value | Use |
| --- | --- | --- |
| `fast` | 120ms | hover, press, color, tooltip, small indicators |
| `panel-enter` / `panel-exit` | 160ms / 120ms | dropdown, popover, select, dialog, fold, sliding indicators |
| `drawer-enter` / `drawer-exit` | 180ms / 140ms | sheet, side panel |
| `normal` | 180ms | an element that changes place on screen |
| `slow` / `slower` | 260ms / 360ms | rare moments only |

Easing is `standard` (`cubic-bezier(0.2, 0, 0, 1)`) for enter and exit alike. An exit is shorter than
its enter; it does not start slowly. Do not use an ease-in curve on UI, which includes the generated
`*-exit` easing tokens and framer-motion's `easeIn`. Spinners and progress use `linear`.

### Patterns

| Pattern | What moves | Timing |
| --- | --- | --- |
| Button, toggle | colors; scale 0.97 while pressed, except inside a table cell | `fast` |
| Pending button | disabled, label such as "저장 중" without an ellipsis, spinner after the label (`pending` on `Button`, `confirmPending` on the confirm dialog, `nextPending` on the registration footer) | spinner `linear` |
| Field error | the message fades in and never moves; no exit motion | `--motion-fast` |
| Checkbox | box color; the check mark draws itself as a line; unchecking is immediate | color `fast`, mark `panel-enter` |
| Radio | circle color; the dot grows in | `fast` |
| Switch | thumb slides, track color | `fast` |
| Segmented control, line tabs | the selected surface or underline slides to the new choice; panel content changes at once | `panel-enter` |
| Input | border color; the focus ring is immediate | `fast` |
| Tooltip | opacity and scale 0.95 from the trigger; instant after the first one | `fast` |
| Dropdown, popover, select | opacity and scale 0.95 from the trigger; the select chevron turns over | `panel` |
| Dialog | opacity and scale 0.98 from the middle; the scrim only fades | `panel` |
| Sheet, side panel | slides and fades, and leaves the way it came | `drawer` |
| Fold | height and opacity, chevron turns with it (`getCollapseTransitions`) | `panel` |
| Notification badge | grows in from 0.8, without a fade so that it is readable at once | `fast` |
| Table row, menu and list item highlight | nothing | immediate |

Common rules:

- Never enter from scale 0. Start at 0.95 or more, with opacity.
- What opens from a trigger grows from the trigger. Only dialogs grow from the middle.
- Anything a person can fire twice in a second, or reverse midway, uses a transition or framer-motion,
  not keyframes. Keyframes are for motion that repeats, such as a spinner.
- When several things move together, one of them leads and the rest fade. Do not stagger clinical lists.
- Name the properties that change. Do not use `transition-all`.
- Move `transform` and `opacity`. Height is allowed for a fold only.
- No artificial delay, and input is never blocked while something moves.

### Reduced motion

With `prefers-reduced-motion`, movement goes and short fades stay:

- every duration longer than `fast` becomes `fast` (in `emr-foundation.css`)
- overlays drop their scale (in `globals.css`); components drop their own slide, scale and height
- a spinner keeps turning, because it is the only sign that work is going on

## Empty And Info States

Use `docs/design/system/empty-info-state-contract.md` as the implementation contract for empty states, info boxes, and their boundary with loading, errors, permission/scope messages, and inline alerts.

- Empty states explain the missing object, the likely reason, and the next useful action when one exists.
- Info boxes explain guidance, prerequisites, caution, system boundaries, or unavailable actions without hiding failures.
- Loading, empty, error, permission/scope, and info states must be visually and textually distinct.
- Errors, degraded reads or writes, permission blockers, and recovery paths use `EmrInlineAlert` rather than passive info boxes.
- Empty/info surfaces stay flat; enabled actions inside them use the lowest E1 shadow affordance from the border/shadow contract.

## Accessibility And QA

Every screen should pass a practical operational check:

- text does not overlap or clip in desktop and mobile viewports
- keyboard focus is visible on controls
- default component focus rings use a neutral gray tone, not the brand/accent blue
- selected and hover states are distinguishable
- status colors remain legible and semantically consistent
- dense tables preserve headers, row alignment, and action affordances

Use Playwright screenshots for visual sanity checks after substantial UI changes.

## Non-Goals

- dark mode
- marketing hero treatment inside the app shell
- decorative gradient/orb backgrounds
- replacing semantic status colors with a single accent
- claiming live DB, auth, billing, or server permission behavior from session-only UI
