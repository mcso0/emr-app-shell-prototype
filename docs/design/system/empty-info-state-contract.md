---
status: "approved"
area: "design-system"
updated: "2026-11-03"
linear_issue: "DEN-434"
linear_project: "공통 UX/UI 기준 정리 및 화면 적용"
source_docs:
  - "docs/design/system/DESIGN.md"
  - "docs/design/system/global-feedback-ui-audit.md"
  - "docs/design/system/inline-alert-feedback-rules.md"
  - "docs/design/system/border-shadow-depth-contract.md"
  - "docs/design/system/component-ownership-rules.md"
  - "docs/work/design-system/DESIGN-SYSTEM-PR-070-emr-empty-state-component-storybook.md"
  - "docs/work/design-system/DESIGN-SYSTEM-PR-080-emr-empty-state-read-error.md"
---

# Empty State And Info Box Contract

This contract defines how CLAiR EMR distinguishes empty states from info boxes, alerts, loading states, and permission or scope boundaries. It is the source of truth for follow-up UI work after DEN-434.

## Page Loading Boundary

`EmrPageLoadingProvider` coordinates required reads. `EmrPageLoadingSurface`
masks the contents inside a persistent frame. `EmrPageLoadingBoundary` combines
both for a self-contained region. `WorkspaceFrame` keeps borders, corner radii,
shadows, panel gaps and geometry visible while its interior surfaces load.
Detached panels and document-panel portals retain their own frames and mask their
contents with the shared readiness state. App navigation, workspace tabs and
module queues remain available. Profile panels and personal settings use the
same separation at their own presentation roots.

Dispensing instruction documents have a separate loading boundary. Selecting
another task for the same patient and encounter retains the mounted patient bar
and masks the document until all its required reads settle. Patient/encounter
changes still mask the page while the new context is unresolved. Pending reads
do not change the prework layout; resolved work state selects that layout.

Readers call `usePageReadiness(pending, scope)` with the actor/workspace/entity,
operating date and entry phase that affect their content. Readers whose first
request starts in an effect must report an unresolved scope until that request
finishes; a previous scope's ready status is not readiness for the next one.
Same-scope background refresh and saving keep mounted state and remain separate
from initial page loading. Static pages require no artificial wait.

While pending, show only the centered `md` loading surface, or the module's
loading frame when it registers one (`ModuleDefinition.loadingSkeleton`, passed to
`EmrPageLoadingSurface` as `skeleton`). A loading frame is synthetic and
presentation-only: fixed shared `Skeleton` blocks in the page's layout, with no
reads, editors or loaded data. It uses plain blocks, not measured loading, because
a page-sized frame must paint without a measuring pass. For such a module
`WorkspaceFrame` paints the frame first and mounts the main content right after
that paint, so a large module cannot delay the first response to navigation; the
frame then stays until required reads settle. Frames: chart (`ChartPageLoading`);
lab, imaging, dispensing and billing show the pre-work frame while the order
pre-work screen is presented and the work document frame after work starts (the
dispensing in-document boundary uses the same rule); customer and
hospital admin tables share the table workspace frame, hospital settings use the
settings form frame; home and reception have their own (`page-loading-frames.tsx`,
`src/modules/page-loading.tsx`). Shared shapes stay identical across modules. Keep data readers and
drafts mounted under a hidden, inert, aria-hidden content wrapper. Page-owned
portals inherit the same visibility and focus boundary. Empty, denied and failed
reads end loading and retain their existing explicit recovery states. A failed
read must not become an empty success or an endless loader.

Order entry readiness and instruction readiness are separate scopes. After
assignment/start confirmation, wait for required instruction/authority reads
before exposing the instruction. Billing retains its existing checkout preparation
trigger and waits for that response after entry. No loading rule changes command,
payment, permission or audit semantics.

## Intent

CLAiR EMR screens are dense and clinical. A blank area must not force staff to guess whether data is still loading, unavailable, hidden by filters, outside the current workspace scope, or simply not created yet.

Empty states explain the missing object and the next useful action. Info boxes explain context, prerequisites, boundaries, or caution while the workflow remains available.

## Do Not Confuse These States

| State | Meaning | Use | Do not use |
| --- | --- | --- | --- |
| Loading | data is being fetched or prepared | `Skeleton` or local loading copy when the domain object matters | Empty state copy such as "no data" |
| Empty state | the expected object list or section has no visible items, or a whole-content read failure prevents the normal body from rendering | Empty state pattern from this contract | Partial failure, stale data, save failure, degraded, or permission warning copy |
| Info box | the workflow needs context, guidance, precondition, or boundary explanation | Info box pattern from this contract | Blocking error or destructive confirmation |
| Inline alert | partial read/save failure, degraded live/demo state, stale data warning, permission blocker, risky preflight | `EmrInlineAlert` when the surrounding workflow or usable content remains visible | Passive guidance that does not require attention, or a whole-content read failure with no usable body |
| Field error | one input is invalid | `FieldError` | Panel-level empty or info state |
| Toast | transient confirmation or mock/session-only feedback | Sonner toast | Persistent empty, warning, or recovery state |

## Empty State Types

| Type | Use when | Required copy | Default action | Visual strength |
| --- | --- | --- | --- | --- |
| Not created yet | the workspace or section is valid but no item exists yet | object + creation context | create/add action when allowed | E0 panel, E1 action |
| No search results | query returns no matches | query or searched object + reset option | clear search, broaden search, or create new record | E0 panel, E1 action |
| No filtered results | filters hide all visible rows | active filter context | clear filters or adjust filter | E0 panel, E1 action |
| No scope result | current date, workspace, patient, encounter, or module scope has no visible data | scope name + how to change scope | change date/scope or go to source workflow | E0 panel, E1 action |
| No permission or range access | user cannot see items in the current role/scope | neutral explanation without claiming security completion | request/admin/workspace resolution if available | E0 panel or warning/info box depending severity |
| Pending upstream state | upstream workflow has not produced the object yet | upstream dependency + source screen | go to source workflow or wait | E0 panel, optional info tone |
| Whole-content read error | the owning content body cannot render because its required read failed | failed object + safe recovery explanation | retry plus optional safe exit | E0 content state, E1 recovery action |

Empty states should not imply live persistence, server enforcement, or permission guarantees when the app is still mock/local-first for that boundary.

## Info Box Types

| Type | Use when | Tone | Action rule |
| --- | --- | --- | --- |
| General guidance | short explanation helps the user interpret the section | neutral/info | optional secondary action |
| Work prerequisite | the user needs a prior step before this section becomes useful | info/warning depending risk | one clear next action when available |
| Caution | action is available but needs care, review, or clinical/business attention | warning | action only when it reduces risk |
| System boundary | mock/local-first/live boundary, future-scope feature, or disconnected provider | info/warning | action may open details or source workflow; do not imply live completion |
| Persistent success | in-context confirmation after a local action where toast is not enough | success | optional verify/view action |
| Unavailable action explanation | a visible action is intentionally disabled or future-scoped | neutral/info | explain why and what to do instead |

Use `EmrInlineAlert` instead of a passive info box when the surrounding workflow remains usable during a partial failure, degraded read/write, permission blocker, or recovery path. A whole-content read failure may use `EmrEmptyState kind="read-error"` only under the exception below.

### Whole-content read-error exception

`EmrEmptyState kind="read-error"` is allowed when all of the following are true:

- a required read failed and the normal content body cannot be rendered safely;
- there is no usable stale or partial content that should remain visible;
- the content surface owns retry and, when needed, one safe exit action;
- the caller keeps fetching, retry, navigation, logging, and mutation behavior outside the shared component.

Keep `EmrInlineAlert` for partial reads, stale-data warnings, save/write failures, permission blockers, and failures shown beside otherwise usable content. Loading remains a skeleton or loading state and must never render as `read-error`.

## Layout And Visual Rules

- Empty states and info boxes are in-flow surfaces, so they default to E0 flat from `border-shadow-depth-contract.md`.
- Primary action controls inside those surfaces use E1 shadow when enabled.
- Use a small icon only when it improves scanning; do not rely on icon alone.
- Keep the title short: one line when possible.
- Keep body copy to one or two short sentences in dense screen contexts.
- Use status tones only when the state has semantic meaning. Neutral empty states should not look like warnings.
- Put the state where the missing content would have appeared, not in global chrome.
- If an upstream failure caused the empty area, place the alert above the stale or empty panel.

## Copy Shape

Empty state copy should answer:

1. What object is missing?
2. Why is it missing, if known?
3. What is the next useful action?

Info box copy should answer:

1. What should the user know before continuing?
2. Is this guidance, caution, system boundary, or success?
3. Is there one useful action, or should the box remain passive?

Avoid vague copy such as "No data", "Empty", "준비 중", or "표시할 항목이 없습니다" when the user needs to know whether to create, search again, change filters, wait, or go to another workflow.

## Component Ownership

Do not create a shared component merely because the copy repeats.

Use this order:

1. Keep feature-local markup for one-off empty or info states tied to one workflow.
2. Use `EmrInlineAlert` for persistent partial alerts, degraded states, permission blockers, and recovery states shown beside usable content.
3. Consider a small `EmrEmptyState` only after at least two screen families share the same layout contract.
4. Consider an `EmrInfoBox` only after info, prerequisite, caution, and unavailable patterns repeat across screen families without feature-specific behavior.

Shared components must expose slots for title, body, icon, action, secondary action, tone, and test IDs without owning route, permission, persistence, or logging behavior.

As of `DESIGN-SYSTEM-PR-080`, `EmrEmptyState` covers the shared empty-state layer for repeated queue, content, drawer, table, widget, and global-shell surfaces, plus the narrowly scoped whole-content `read-error` recovery state. It uses `kind`, `surface`, and `priority` to keep state reason, placement, and CTA ownership explicit. Screen adoption remains separate from the component contract.

## CDS.V2 Visual Size Contract

The shared component follows the CDS.V2 EmptyPlaceholder visual tiers. The `lg`/`md`/`sm` source is Figma node `27540:70134`; the full-workspace `xl` source is Figma nodes `27540:70130`, `27751:87237`, and `27751:87245`:

| Size | Intended surface | Icon slot | Title | Description | Outer gap | Default action-space reservation |
| --- | --- | --- | --- | --- | --- | --- |
| `xl` | Full workspace content area | 80px outer area, 76px inner gradient surface, 36px icon slot, 28px/26px radii | Pretendard SemiBold 18/26 | Pretendard Medium 16/24 | 24px | 28px |
| `lg` | Main content area | 48px area, 24px icon slot, 14px radius | Pretendard Medium 16/24 | Pretendard Medium 14/20 | 16px | 28px |
| `md` | Side panel and large tables; product usage label `mg` | 40px area, 24px icon slot, 10px radius, 4px bottom wrapper space | Pretendard Medium 14/20 | Pretendard Medium 14/20 | 8px | 24px |
| `sm` | Modal and small table areas | No icon slot | Pretendard Medium 14/20 | Pretendard Medium 14/20 | 8px | 24px |

The icon artwork is supplied by the caller/current motion-icon mapping; Figma defines the slot and tone, not a required asset. `xl` uses the Figma two-layer icon treatment: Neutral/200 outer area, a 2px white-bordered 76px inner gradient surface, and Black Alpha/64 for the icon and title. Existing tiers use `black-alpha-4` for the icon area background, `black-alpha-48` for the icon (3.69:1, non-text graphic) and `black-alpha-64` for the title (6.69:1). Every tier uses `emr-text-tertiary` (4.8:1) for descriptions and the eyebrow. Text colors meet 4.5:1 on white; the earlier `black-alpha-48` title (3.69:1) and `black-alpha-36` description (2.52:1) were raised for contrast on 2026-11-28. `xl` actions are 32px high; one action uses the outline button treatment, and two actions render outline secondary first and dark primary second with an 8px gap.

### Side-panel queue coverage

`EmrQueueEmptyState` is a queue-specific placement wrapper, but it is still an Empty State surface. It now renders the shared `EmrEmptyState` contract with `surface="queue"` and `size="md"` so the same `mg` visual tier applies to reception, chart, lab, imaging, dispensing, billing, and Home side-panel empty states. Queue placement, loading/search state ownership, and feature actions remain in the caller. Search-empty states use the same `md` slot with recovery guidance; loading keeps the slot geometry but does not reserve an action row.

## Surface Adoption Rules

`EmrEmptyState` adoption must be surface-led. Do not replace every local "없습니다" message at once.

| Surface | Current default | `EmrEmptyState` adoption rule | Action ownership |
| --- | --- | --- | --- |
| Full workspace content | Use explicit `size="xl"` only when the entire operational workspace has no selected or source work to render | Keep `xl` explicit at the caller so ordinary content surfaces continue to resolve to `lg`. | The workspace may own one local recovery action such as refresh; keep navigation or creation actions in the feature caller. |
| Queue side panel | Use `EmrQueueEmptyState` with the `md` visual tier | Keep queue-specific placement and list-local behavior, but use the shared 40px icon area / 24px icon slot, typography, alpha tokens, and reserved action-space contract. | Queue may own only local recovery such as clearing search or filters. It should not own screen-level create/navigation actions when content is also empty. |
| Content body | Adopt for main operational absence states and narrowly scoped whole-content read failure | Use `surface="content"` when the main work area has no selected object, no upstream work object, no scope result, or cannot render because its required read failed. Use `kind="read-error"` only when no usable body remains; keep partial/degraded failures in `EmrInlineAlert`. | Content body carries the primary information/action weight for the screen-level absence or read-recovery state. Queue/list placeholders remain compact supporting states and do not own the primary screen-level action. |
| Table body | Preferred second pilot surface | Use `surface="table"` for no rows, no filter results, or no search results inside table/list bodies when the table layout can preserve header/scroll alignment. Keep very dense tables on the existing empty row until spacing is verified. | Table owns local recovery such as reset filters. It should not trigger source workflow navigation unless the whole content surface is table-only. |
| Drawer/detail panel | Adopt selectively | Use `surface="drawer"` for selected-object absence or passive detail guidance. Use `EmrInlineAlert` instead for permission blockers, read failures, failed saves, or degraded data. | Drawer should not own primary workflow creation. It may own close, retry, or local selection guidance. |
| Widget/card | Adopt selectively | Use `surface="widget"` for dashboard cards and small summaries only when the copy needs an icon and repeated structure. Plain one-line widget empty copy is still allowed. | Widget actions stay secondary unless the widget is explicitly a launcher. |
| Global shell/module | Last resort | Use only when the whole module or workspace surface cannot show its normal structure. A `read-error` state is allowed only when there is no more specific content owner and no usable shell content; transient loading and permission denial stay separate. | Global shell may own a primary action only when there is no more specific content owner. |

## Current Empty-State Inventory

This inventory is the pre-implementation checkpoint for `DESIGN-SYSTEM-PR-070`. It names representative existing owners and the initial adoption posture.

| Area | Current owner / example | Current state | Adoption posture |
| --- | --- | --- | --- |
| Shared queue panels | `src/components/emr/subpanel.tsx` `EmrQueueEmptyState`, `EmrListSearchEmptyState`, `EmrQueueLoadingState` | Compact `md` queue placeholder with a 40px icon area used by reception, chart/order queue, lab/imaging, billing, and related side panels | Keep as-is for the first implementation pilot. Revisit only through a compact queue variant. |
| Reception queue | `src/features/reception/module.tsx`, `src/features/reception/reception-list-search.tsx` | `접수/예약이 없습니다`, shared queue search empty | Keep existing compact queue behavior. Do not add create CTA inside the queue. |
| Shared order queues | `src/components/emr/order-queue-side-panel.tsx`, `src/features/lab-imaging/module.tsx`, `src/features/billing/module.tsx` | `조건에 맞는 ... 업무가 없습니다` or `... 업무가 없습니다` through queue wrappers | Keep existing queue wrapper; use future compact variant only after visual QA. |
| Chart content body | `src/features/chart/module.tsx` `EmptyChartState` | `EmrEmptyState` content pilot for selected patient absence in the main content area | Adopted as the first content-body pilot on 2026-07-01. It stays passive because queue selection is the next step. If queue is also empty in a future flow, content should own any source-workflow CTA. |
| Chart order table | `src/features/chart/module.tsx` order table empty row | `EmrEmptyState` table pilot for filter/category-empty order rows | Adopted as the first table-body pilot on 2026-07-01. It keeps local recovery copy and no CTA until a table-local reset action is wired. |
| Customer tables | `src/features/customer/module.tsx` `CustomerDataTable`, `DeletedCustomerContent` | `EmrEmptyState` table surface with explicit `size="md"` (`mg`) for no-data and filter-empty rows; skeleton rows for unresolved initial profile reads | Adopted for animal, guardian, and deleted-history table bodies. Deleted history distinguishes no records from search-filter-empty results; drawer/profile behavior is unchanged. |
| Hospital admin tables | `src/features/hospital-admin/module.tsx`, `src/features/auth/workspace-membership-management.tsx` | Order catalog, audit log, and membership directory use `EmrEmptyState` table surface with explicit `size="md"` (`mg`) for no-data and filter/search-empty rows | Adopted for the large table/list bodies. Loading, permission, and read-failure branches remain separate. |
| Dispensing/treatment content body | `src/features/dispensing/module.tsx` | Main content true-empty/no-selection branches use explicit `size="xl"`; no-upstream-work states suppress the history aside | Adopted for the full operational workspace. Shared queue panels remain on compact queue placeholders. Selected work item states keep their detail/history surfaces where applicable. |
| Lab content body | `src/features/lab-imaging/module.tsx` lab branch | Main content true-empty/no-selection branches use explicit `size="xl"`; no-upstream-work states suppress the lab history aside | Adopted for the full operational workspace. Lab result table empty, permission, retry, save, and catalog states remain separate. Selected detail states keep their aside/history where applicable. |
| Imaging content body | `src/features/lab-imaging/module.tsx` imaging branch | Main content true-empty/no-selection branches use explicit `size="xl"`; no-upstream-work states suppress the imaging history aside | Adopted for the full operational workspace. Shared queue panels remain compact. Selected detail states keep their aside/history surfaces where applicable. |
| Billing content body | `src/features/billing/module.tsx` | Main content true-empty/no-selection branches use explicit `size="xl"`; no-upstream-work states suppress the billing history aside | Adopted for the full operational workspace without changing checkout, ledger, payment, or API state handling. Selected invoice states keep their aside/history where applicable. |
| Home and notification widgets | `src/features/home/components/*`, `src/features/notifications/global-notification-drawer.tsx` | Home work-status source-empty/error/permission states use explicit `size="xl"` in the main board and `EmrQueueEmptyState` in the side panel; small notification/widget empty messages remain local | The full Home board uses the workspace-level XL contract. Keep unrelated notification/widget one-line empties local until repeated structure needs icon/copy/action. |
| Reception profile drawer | `src/features/reception/profile-drawer.tsx` | Not-found, no linked item, no history, and permission-like copy | Do not bulk replace. Classify each case as drawer empty, info box, inline alert, or field/toast feedback first. |
| Lab/imaging detail content | `src/features/lab-imaging/module.tsx` | Lab result input table uses `EmrEmptyState` for true-empty result rows; linked result, preview, permission, save, and retry states remain separate | True-empty lab result rows adopted as a table-body follow-up. Permission/save failure and retry states remain `EmrInlineAlert` or feature-local recovery UI. |

## Initial Implementation Order

1. Pilot `EmrEmptyState` in one content-body absence case and one table-body no-result case.
2. Verify visual weight in the actual app shell with the module panel open and closed.
3. Keep queue side panels on `EmrQueueEmptyState` until a compact `queue` density is separately reviewed.
4. Add focused Playwright checks only for the touched surfaces. Do not rewrite broad queue tests unless queue behavior changes.
5. Update this inventory after each adopted surface so future work does not re-audit the whole repo.

## 2026-07-01 Pilot Adoption

- `src/features/chart/module.tsx` `EmptyChartState` now uses `EmrEmptyState` with `surface="content"` and `kind="no-scope-result"`.
- `src/features/chart/module.tsx` order table no-result row now uses `EmrEmptyState` with `surface="table"` and `kind="no-filter-results"`.
- Queue side panels were intentionally left on the existing compact queue placeholder contract.

## 2026-07-02 Table Surface Adoption

- `src/features/customer/module.tsx` `CustomerDataTable` now uses `EmrEmptyState` with `surface="table"` for no-data and filter-empty animal/guardian table rows.
- `src/features/hospital-admin/module.tsx` order catalog empty row now uses `EmrEmptyState` with `surface="table"` for catalog no-data and filter/search-empty results.
- `src/features/lab-imaging/module.tsx` `LabResultInputSection` now uses `EmrEmptyState` with `surface="table"` for true-empty lab result rows. Live fulfillment empty rows use `kind="upstream-pending"`; non-live true-empty rows use `kind="no-data"`.
- Hospital Admin audit-log empty rows, shared queue panels, billing queue/content, home widgets, reception profile drawer states, permission/error/retry/loading/save states, and imaging fallback states were intentionally left unchanged.

## 2026-07-02 Operational Content Adoption

- Dispensing/treatment, lab, imaging, and billing main content no-upstream-work branches now use `EmrEmptyState` with `surface="content"` and suppress the corresponding content aside/history panel.
- Queue/list placeholders in those modules remain compact supporting states through the existing queue components. They were not replaced by content-surface empty states.
- No-selection content branches also use the content-surface empty state, while selected work item/detail/invoice states keep their aside/history surfaces where applicable.
- Loading, permission, error, retry, save, checkout, catalog, result-table, and API state handling remain outside this content empty-state adoption.

## 2026-07-05 Queue-Empty Content Contract

- Operational queue screens distinguish source-empty from visible-empty. Source-empty means the queue has zero work items before search, sort, or filter. Visible-empty means work exists but the current query or filters hide it.
- Source-empty states show the domain-specific no-work message in both the compact queue panel and the main content body, for example `진료 업무가 없습니다`, `검사 업무가 없습니다`, `영상 업무가 없습니다`, `조제/처치 업무가 없습니다`, and `수납 업무가 없습니다`.
- When source work exists but no item is selected, the main content body keeps the selection guidance state instead of auto-selecting the first queue item.
- Source-empty queue panels keep search available so the user's query is preserved, but sort and filter controls are disabled because they cannot change an empty source queue.
- The main content body owns the screen-level refresh action for source-empty operational states. Queue side panels remain compact supporting placeholders.
- Home work-status surfaces now use the same source-empty principle for `원내 업무가 없습니다` when the hospital work source has zero tasks.

## 2026-07-05 Table Loading Read-State Pilot

- Customer management table surfaces now distinguish unresolved initial profile reads from true-empty tables.
- Table surfaces must not use `EmrEmptyState` or `0건` count copy while the source read is still unresolved; use skeleton rows and unresolved count placeholders instead.
- True-empty and filter-empty rows remain `EmrEmptyState` table states only after the source read resolves.
- Existing visible rows should stay visible during background refresh; skeleton rows are for initial loading when no rows are available yet.

## 2026-07-12 Hospital Admin And Customer Screen Adoption

- Reception right-panel no-selection state now uses `EmrEmptyState surface="drawer" size="md"` with selection guidance and no action reservation. It remains distinct from the reception queue's true-empty state.
- Customer deleted guardian/patient history now uses `EmrEmptyState surface="table" size="md"` (`mg`). It uses `kind="no-data"` when the deletion history is empty and `kind="no-filter-results"` when the search query hides all results.
- Hospital Admin Order catalog keeps its existing shared table empty state and now declares `size="md"` explicitly so the `mg` contract is visible at the call site.
- Hospital Admin audit review and workspace membership directory now use the shared `md` table state for resolved empty results. Their loading, permission, and read-failure states are intentionally not converted.
- Operating-hours exceptions, role-assignment members, personal schedule requests, and staff-detail pending requests use `size="sm"` with no icon/action reservation because they are nested lists inside cards or drawers.
- The schedule data-source `empty` branch uses the `lg` content tier because it owns the schedule workspace status panel; loading, error, and read-only branches remain feature-local status treatments.
- Shared icon and typography colors: `black-alpha-4` icon area background, `black-alpha-48` icon, `black-alpha-64` title, and `emr-text-tertiary` description.

## 2026-07-18 Whole-content Read Error Contract

- `EmrEmptyStateKind` now includes `read-error` for required reads that prevent the normal content body from rendering.
- The default visual uses the existing CDS alert-triangle icon inside the shared CDS.V2 empty-state size, tone, typography, and action-slot contract.
- The caller owns retry, safe exit, navigation, logging, and request state. The shared component owns presentation only.
- The patient pre-call prototype demonstrates this state with `surface="content"`, `priority="local-recovery"`, a secondary safe-exit action, and a primary retry action.
- Partial reads, stale data, save/write failure, permission blockers, loading, and usable degraded screens remain outside this exception.

## 2026-07-19 Full-Workspace XL Adoption

- Home, chart, lab, imaging, dispensing/treatment, and billing now use explicit `size="xl"` when their full operational content body has no source work or no selected work item to render.
- Home keeps the same XL geometry for full-board error and permission states so state changes do not shift visual hierarchy.
- Source-empty copy follows the domain pattern `[업무명] 업무가 없습니다` and `오늘 표시할 [업무명] 업무가 없습니다.`; no-selection guidance remains a distinct state.
- Refresh/retry actions use the Figma XL 32px rounded outline treatment. Queue-side actions and compact surfaces are unchanged.
- `surface="content"` still resolves to `lg` by default. Callers must opt into `xl`; table, queue, drawer, widget, schedule-panel, and partial-error states must not inherit XL accidentally.

## Implementation Acceptance Criteria

Follow-up implementation issues should satisfy these checks:

- Loading, empty, error, permission/scope, and info states are visually and textually distinct.
- Empty states name the missing object and include the next useful action when one exists.
- Info boxes do not hide errors, degraded reads, failed saves, or permission blockers.
- Enabled empty/info actions use E1 click affordance; passive surfaces remain E0 flat.
- Copy does not imply live persistence, RLS, server enforcement, provider integration, or real data when not implemented.
- Any shared extraction follows `component-ownership-rules.md` and keeps feature behavior local.
- Dense screens are checked for state panels taking over too much vertical space.

## Follow-Up Candidates

- Apply this contract to queue empty states in DEN-436 if filter/sort leaves no visible work.
- Apply this contract to patient context memo or no-note states in DEN-437.
- Apply this contract to SOAP section empty/editing guidance in DEN-438.
- Revisit shared `EmrEmptyState` only after those implementation issues prove repeated structure.

## Side-panel queue copy (2026-09-08)

- `EmrQueueEmptyState` with `placement="panel-center"` renders the icon and primary message only, including search-empty states. Supplied descriptions remain in callers but are not rendered.
- Body-centered queues and other `EmrEmptyState` surfaces retain their descriptions.
