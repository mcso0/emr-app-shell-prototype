---
id: ENGINEERING-DATA-MODEL-ORDER-FULFILLMENT-HANDOFF-CONTRACT
type: Data Contract
title: "Order Fulfillment Handoff Engineering Contract"
description: "Defines the engineering contract for chart-confirmed order handoff into fulfillment queues, lifecycle sync, and billing candidates."
status: approved
area: engineering
doc_type: data-contract
tags: [data-model, fulfillment, orders, billing, lifecycle]
related_work:
  - DEN-235
  - DEN-236
  - DEN-237
  - DEN-238
  - DEN-239
  - DEN-240
  - DEN-241
  - DEN-242
  - DEN-335
  - DEN-340
  - DEN-349
supersedes: []
superseded_by: []
last_updated: 2026-12-05
---

# Order Fulfillment Handoff Engineering Contract

This document defines the engineering contract for Project 08, `Clinical Order Fulfillment Handoff Persistence`. It bridges existing chart/order/billing persistence with downstream lab, imaging, dispensing, and treatment queue persistence.

`DEN-235` defined the contract. `DEN-236` adds the initial local-first route/core/gateway and migration contract. `DEN-237` connects chart order confirmation to fulfillment sync. `DEN-238` connects lab and imaging screens to fulfillment queue read/status mutation. `DEN-239` connects dispensing and treatment screens to fulfillment queue read/status mutation. `DEN-240` syncs fulfillment status changes back to order lifecycle and billing candidates. `DEN-241` adds end-to-end replay coverage. `DEN-242` closes out the project and records staging readiness boundaries. Remote staging migration remains gated by dry-run and explicit approval.

## Shared examination and billing workflow — local candidate, 2026-11-17

Migrations `20261116110000_shared_order_workflow`,
`20261116110100_lab_result_attempts`, and
`20261116110200_billing_order_edit_hold` extend the released dispensing/treatment
flow. They have been applied only to an owned, network-isolated synthetic DB.
This section supersedes the historical examination-entry behavior below for this
local candidate; it does not describe a hosted release.

- Confirmed clinical-lab, external-lab and imaging orders use the existing chart
  editor, clinical revision, assignment, edit lease and re-request boundaries.
  Examination claim assigns and starts atomically. An already assigned first
  request starts through the entry confirmation. Opening an assigned re-request
  shows the existing review; only explicit `업무 시작하기` resumes it. Same-actor
  claim retains an identical acknowledged document; another actor must review it.
- Dispensing/treatment completion exceptions, set/item semantics, notifications,
  edit-hold conditions and lease timing stay unchanged. Common presentation
  helpers replace duplicated re-request detection and entry-review triggering.
- Lab results bind to a workspace, execution task and attempt. A new attempt
  copies its frozen result definition, never results, findings or attachments.
  Current reads and completion select the current canonical attempt. Previous
  attempts remain readable and reject row/finding/attachment writes. Existing
  first-attempt canonical entries bind only where unambiguous; uncertain older
  records remain historical and are not guessed into a later attempt.
- Lab autosave pauses during an edit and resumes after same-attempt authority is
  reloaded. Superseded unsaved input stays separate in the previous-result view
  until discarded. It cannot enter the new result. Draft queues are actor-scoped;
  account changes retire old writes and remove their pending values. Imaging
  dialogs reset their draft by task and retain the existing save-and-complete RPC.
- The editor's independent billing leases pause linked unpaid invoices even when
  clinical work is complete. Cancel/no-change save releases the lease; a failed
  save rolls the release back. All leases must end before the invoice is usable.
  Pending/paid invoices retain their existing financial lock. Assignment transfer
  remains available, but financial actions require the current owner after release.
- Edit begin expires prepared checkout sessions. A cancelled/expired edit never
  revives them. Session and invoice locks use a consistent order for begin and
  session-less saves; invoice timestamps, totals and payment state are not changed
  by the pause. A financial proposal still requires `확인 후 금액 반영` before payment.

No result reuse, cross-work automatic holds, new role policy, collection workflow,
provider side effect or remote migration belongs to this change. Evidence and
verification limits are in
[CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md#shared-order-workflow--2026-11-16-local-implementation-scope).

## Confirmed order editing — local candidate, 2026-11-03

The confirmed single-order editing candidate is implemented locally. Migrations
`20261103100000_confirmed_order_edit.sql`,
`20261103101000_confirmed_order_edit_workflow.sql`,
`20261103102000_partial_order_work.sql`,
`20261103103000_selected_order_billing_request.sql`, and
`20261103104000_pre_payment_order_changes.sql` are not applied remotely.

- Clinical changes reuse the authoritative prescription calculation and task
  mutation owner. Pending tasks are amended; started/completed work gets a new
  attempt. Previous results and append-only partial-work notes remain available.
- Clinical revisions require the performer to acknowledge the current version
  and remaining work scope. Changed clinical inputs through the existing mutation
  RPC also create this version. Current performer and original requester receive
  the existing deduplicated change notice; the editor does not receive a self notice.
- Financial-only edits do not change fulfillment state or clinical notifications.
  Effective prices and tax overrides remain separate from immutable confirmation
  snapshots. Chart reads project approved values through `preBillingOverride`.
- Before explicit 수납 요청, financial edits update the candidate. After request,
  proposals preserve the current invoice line until its current billing assignee
  approves. Proposals use current invoice quantity; they do not undo earlier
  billing edits. Version checks and invoice-line snapshots reject stale approvals.
- Merely opening checkout does not lock financial editing. A proposal expires
  linked `prepared` sessions under the invoice lock. `payment_pending` and paid
  sessions still lock edits. Payment and checkout preparation cannot proceed with a pending proposal.
  Both payment RPCs require the exact invoice `updatedAt` shown with its monetary
  snapshot. Their former callable signatures are revoked; old confirmations fail
  after approval. The UI refreshes lines and payment snapshots together after
  mutation or a changed review result, including approval from another tab.
  Paid amounts cannot be edited directly. Clinical changes may retain a proposed
  correction for the existing reversal/refund path; nonfinancial assignment
  changes remain allowed on already-paid invoices.
- Dispensing/treatment completion does not create or link an invoice. Explicit
  chart billing request remains required. The chart POST requires explicit,
  nonempty, unique `orderIds`. The selected-order RPC validates every ID, limits
  unfinished-work acknowledgement and authority freezing to that selection, and
  includes the sorted selection in the idempotency fingerprint. A failed member
  rejects the whole request. Billing navigation follows successful persistence.
  Other queue policies are unchanged.
- Authenticated RPCs enforce workspace/chart scope and existing permissions.
  Billing values are hidden without `billing:view`; private tables are not
  directly writable. Stable command IDs make retries idempotent.
- The edit reason is optional (owner decision 2026-12-16,
  `20261216120000_confirmed_order_edit_optional_reason.sql`). A typed reason is
  3-500 characters. Only an amend/re-request inside the confirmed editor's
  transaction may have no reason; it is stored as NULL on the task event. Every
  other order mutation still requires a reason. See
  [CLINICAL-FULFILLMENT-PR-015](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-015-confirmed-order-edit-optional-reason.md).

Evidence and local/runtime limits are recorded in
[CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md#confirmed-order-editing--2026-11-03-local-implementation).

## Prework assignment candidate — 2026-11-02

Local implementation; migration `20261102100000_fulfillment_prework_assignment.sql`
is not applied remotely. Work/evidence: [CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md#prework-context-and-assignment--2026-11-02-local-implementation).

- Requested-only 조제/처치 shows shared chart patient context, read-only prescribed
  values, item instructions, current assignee and prior queue history.
- Claim/takeover assigns ownership without recording a start. Claim enters the
  instruction; the designated owner can start directly from prework. Existing
  paused/started/terminal workflows retain the instruction screen.
- Taking another assigned request requires a reason and the current revision.
  The transaction records assignment history and a deduplicated notification to
  the requesting veterinarian. It retains actor/workspace and queue permissions.
- A dispensing/treatment set request has one intended owner. Only the set parent
  exposes draft assignment. Child intended-assignee RPCs reject separate changes.
  Eligible set owners must be eligible for every active child destination.
  At confirmation the root owner takes precedence over old child draft values;
  all children start unassigned when the root is unassigned. Executors may diverge
  after request through the existing instruction assignment command.
- Mixed sets retain separate 조제 and 처치 documents, scoped state, starts and
  notifications. This candidate does not introduce combined queue execution.
- Requester-veterinarian completion, result entry/review, explicit set completion,
  cancellation and billing safeguards remain in place.
- Browser evidence uses mocked HTTP and synthetic data. SQL evidence uses real
  intended-assignee RPCs and the confirmation assignment trigger in an isolated
  scoped schema. Full confirmation/catalog/billing replay and hosted parity are
  not verified by these tests.

## Start waiting dispensing and treatment work on assignment — 2026-11-07

- Confirming 담당하기 on an entirely waiting 조제 or 처치 document sends one
  revision-checked assignment command with `startWork: true`. The transaction
  saves the assignee and starts the work in the selected queue. It records the
  start, and the returned instruction opens as 진행중.
- Taking over an assigned request requires a reason. The same transaction
  records the handoff and notifies the requesting veterinarian. A failed start
  rolls back the assignment, audit and notification.
- The 조제/처치 entry confirmation shows the assignee transition to the current
  user and the order names in the selected document. Takeover also shows the
  required reason field. The designated assignee starts with one click on
  `업무 시작하기`. Required instruction acknowledgement still opens before start.
- The server still checks the current actor, workspace, queue permission,
  instruction acknowledgement and any required medication link. Claim preserves
  existing child executors, and a mixed set keeps its other queue's work state.
- A queue refresh for the same selected document must retain a successful entry
  response. Older reads cannot restore its waiting state. Selecting another
  document (including leaving and returning), unmounting, or a denied/removed
  document read invalidates the pending response instead.
- Assignment-only commands remain available to existing callers. The follow-up
  migration is verified in a scoped local PostgreSQL fixture.

## Return released dispensing and treatment work to waiting — 2026-11-09

- After a successful 담당 취소, a released item keeps its exact selection.
  A first attempt appears as 대기중 in both queue views and opens prework
  when its remaining items are unassigned and at least one item is paused.
  A released replacement attempt uses the same entry screen and displays 재요청.
- Confirming 담당하기 on that screen assigns and starts the remaining items in
  one command and opens the instruction. Existing timestamps and completed
  items are preserved. The flow uses the existing instruction acknowledgement
  and treatment medication-link checks.
- An assigned paused item appears as 일시중지. The start command leaves
  separately assigned work and the other queue in a mixed set in their
  existing scope. The migration changes the instruction command only.

## Shared order entry presentation — 2026-11-03

Local UI implementation uses the unchanged chart preconsultation layout as its
visual reference. Dispensing, treatment, lab, imaging and persisted open billing
invoices share a white entry frame, patient context and confirmation dialog. The
workspace context bar, document toolbar and work side panels remain hidden before
entry. Completed/started workflows and provisional billing candidates keep their
existing screen. Legacy mock-sales fixtures keep their existing direct entry.

- Own-assignee entry uses `업무 시작하기` in every category. Lab and billing enter
  locally without a start or assignment command; imaging and dispensing/treatment
  retain their existing start commands and instruction acknowledgement checks.
- Unassigned confirmation calls the existing revision-checked claim command, then
  opens the work screen when the current actor owns it. Claim never records start.
- Taking another assignee's requested work remains limited to the existing
  dispensing/treatment takeover command and its required reason. Lab, imaging and
  billing show the handoff explanation without adding mutation authority.
- Entry intent is local to the actor, workspace and exact work item/invoice. A
  selection change or loss of assignment invalidates it. Billing checkout prepare
  remains gated until entry; payment confirmation and server checks are unchanged.
- Shared UI lives in `EmrWorkEntryPage` and `EmrWorkEntryAction`. Patient context is
  composed by `PatientOrderPrework`; chart source files remain unchanged. The new
  shell presentation flag applies only to these order modules.

Work and synthetic local verification:
[CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md#order-prework-screen-alignment--2026-11-03-approved-local-implementation).
No new API, role policy, migration or remote data change belongs to this UI slice.

## Dispensing and treatment prework layout — 2026-11-07

- The header uses the 32px work entry action and a completion menu for users with existing completion authority. The menu opens the existing result and confirmation flow. Order cancellation stays in the chart workflow.
- Order information shows the first item and remaining count, request time, requester, and assignee. The read-only table reuses instruction row disclosure. The per-item assignee column appears when an item differs from the set assignee. Dispensing prework shows the route in the table.
- Applicable instructions appear below the order table. The scope labels are 전체 지시, 조제 지시 or 처치 지시, and 세트 지시. A required review opens through the existing start or completion flow.
- Below vitals, the prework history reuses the chart timeline with Seoul dates, timestamps, and order names. It starts with the latest three past orders for the selected category and expands when more are available.

## Examination prework action menu — 2026-11-21

- Clinical and imaging examination prework uses the same Default split button as dispensing and treatment. The primary button retains the existing claim or start flow.
- The arrow opens a menu with only `오더 링크 복사`. The link identifies the selected examination and operating date. Copying it does not assign, start, or complete work.

## Dispensing and treatment re-request continuity — 2026-11-09

- A requested or released (paused and unassigned) replacement attempt appears as 재요청 on the patient card and in the order queue group. The card retains the original request time and requester.
- A re-request with prior work and a current main assignee keeps the instruction open. The scoped instruction read returns the earliest start time of the displayed items across their attempts. Waiting work with no main assignee opens prework even when an earlier attempt has a start time.
- The instruction table shows changed rows under 수정된 오더. The re-request leaves the current attempt pending. An assigned performer sees the change review when opening the instruction. Cancel leaves the instruction readable in 재요청. 업무 이어가기 reopens the review. 업무 시작하기 acknowledges the current version and starts the existing replacement attempt. Completion returns when the start succeeds.
- When 변경 내용 보기 or 변경이력 보기 opens the review, acknowledgement records the reviewed version. The order keeps its current work status.
- After releasing a replacement attempt, the selected prework screen displays 재요청 beside the request time. It stays open on reload. 담당하기 checks the latest instructions and claims and starts the existing attempt for an eligible assignee. When that action requires acknowledgement, confirming the review continues the assignment. Opening 변경 내용 보기 from prework records acknowledgement without assigning or starting work. The earlier start remains in the instruction history.

For a dispensing or treatment replacement attempt, the order-change banner
names the item and previews the first two changes. The review shows saved before
and after values, followed by the recorded reason. Dispensing includes the
request quantity and unit when they changed.
The UI combines values and reason only for a uniquely matched order and revision.
Otherwise the original instruction text remains available. The review hides
empty request or completion entries and keeps saved instructions and recorded
partial work accessible. Opening or closing the review does not acknowledge the
revision.

## Order work holds

The shared queue projects active work holds as `paused`, with `pauseReason` and
`pauseUntil`. Plan/Order reads the hold reason alongside the recorded task status
so it can show the same temporary state. The shared `일시중지` badge and queue group use the CDS V2
`state=hold` icon. Existing execution status, phases, owner, and history stay
recorded independently of the temporary hold.

Opening the confirmed-order clinical editor acquires an `order_edit` hold for
active dispensing or treatment work. A set hold covers one instruction and
queue type. The existing encounter lock serializes hold management, order
saves, and execution commands. The hold preserves the previous instruction
for reading and denies execution mutations, including completion and release
of the assignee. The chart editor can renew or release only its own session.
Cancel releases the hold. An abandoned session expires after five minutes
without renewal. A successful save releases the hold in the same transaction
as the planned order change. A rejected save keeps the hold.

## Reopening a completed dispensing or treatment instruction

- In the instruction workspace, the toolbar shows the start time, assignee,
  width control, and `조제 완료` or `처치 완료` in that order. The current
  status badge appears beside the request timestamp in the summary below the
  toolbar. When completion and other actions are both allowed, the arrow
  beside the completion button opens the available actions. The document menu
  next to the title shows `오더 차트로 이동` and `지시서 링크 복사` in that order.
  Chart navigation uses the selected work item's encounter and origin chart IDs
  through existing workspace navigation. Updated 2026-12-16: the chart opens in
  another workspace tab (or the tab already showing that chart), so the
  instruction tab stays open. The chart reveals the order's Plan/Order row (the
  set parent for a set member) and highlights it for 2 seconds; it does not open
  the edit dialog. The lab result sheet and imaging Order detail menus offer the
  same `오더 차트로 이동` first, before their link copy item. The chart context read checks existing
  chart permissions when the encounter is outside the live queue. An unavailable
  source chart shows an error. Without an origin chart ID, the action is disabled.
  Link copying preserves the selected instruction. Available record
  tools appear below these two actions.
- Dispensing and treatment cards show the `수정이력` button and its divider
  only when the dialog can show a change for an item in the card or for the
  set's common instruction. The dialog shows those changes.
- The finalized instruction body keeps filters, sorting, density, disclosures,
  and access to available history. Row completion and assignment controls are disabled.
- Inside each order card, the order group filter uses the table section labels
  `추가된 오더`, `수정된 오더`, `기존 오더`, `완료 오더`, and `취소된 오더`.
  Menu counts and filtered rows use the same groups as the table.
  `취소된 오더` includes returned items. The card shows every item by default.
  When a group is selected, the filter's trailing `×` button (`필터 해제`)
  restores the full list. The sort menu orders items
  by name within each section. Choosing `기본순` restores the original order
  and keeps the group filter. The completion count uses all items in the card.
- The header's `완료 ⌄` offers `진행 중으로 변경` when the server reports an
  eligible completed item. A set confirmation submits one selected item through
  the existing revision-checked `reopen` command. Other items and queue types
  keep their state and results. In an unfinished set, the same header menu
  offers `완료 항목 다시 진행` for eligible completed items.
- After reopening, the existing `담당 취소` command is available in the header
  when the server permits it. A released first attempt follows the waiting
  flow above. Order cancellation remains a chart action.
- Completed execution history opens in read-only mode from the body. Existing
  authorized record corrections and common instruction edits open explicitly
  from the header document menu. Current server permission, instruction
  acknowledgement, billing lock, and command retry rules apply.

## Chart navigation to a dispensing or treatment instruction — 2026-11-09

- Updated 2026-12-05: the entry point moved from the Plan/Order name cell to
  the work status cell. The work status of a confirmed order is a ghost menu
  button (state icon, label, chevron down) that opens a shortcut menu. An order
  with no shortcut keeps a plain text status. A set parent has no menu.
- Menu items by order: `지시서 보러가기` for a current dispensing or treatment
  work item; `결과지 보러가기` for a current lab, external lab or imaging work
  item; `완료 처리` opens the instruction dialog (dispensing, treatment) or the
  order history sheet (work recorded in the chart) while the task is open;
  `재요청하기` only when re-request is available; `취소하기` unless cancellation
  is blocked. Re-request and cancel reuse the row action rules and dialogs, and
  are not offered on a set child.
- Updated 2026-12-16: `지시서 보러가기` and `결과지 보러가기` move right away,
  without a confirmation dialog, and open the work screen in another workspace
  tab (or the tab already showing that work item), so the chart tab stays. The
  link carries the operating day of the work item's task. When the dispensing
  screen does not find the item on that day (for example, a due date on
  another day), it reads the exact work item under the existing workspace
  permission and moves to its operating day. The shell runs its existing save
  guard before switching tabs. Lab and imaging targets open the lab or imaging
  screen with that work item selected; those screens already read an item
  outside the selected day.
- The destination scrolls to and focuses the exact item in the instruction
  document or the prework order table. The row keeps its standard background
  and shows a focus outline when keyboard focus is visible. For a set, it
  identifies the clicked child by work item ID. A missing or denied target shows
  a recovery message.

## Dispensing and treatment order cancellation authority — 2026-11-09

Cancelling a confirmed dispensing or treatment order, including a set containing
either type, requires an active veterinarian in the order's workspace and the
existing order-update permission. The chart uses server-read authority to show
the cancellation action. Both chart mutation entry points enforce the same
rule before writing or replaying a cancellation. Assigned technicians can
complete work using the existing execution-result requirements.

## Dispensing/treatment instruction candidate — 2026-10-27

Local candidate only; remote application is not verified. See
[CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md#approved-dispensingtreatment-instruction-workflow--2026-10-27).

- The authenticated instruction GET/PATCH route uses session-bound RPCs. Live
  failures do not fall back to demo state. Existing legacy sales fixtures remain
  an explicitly separate caller path.
- A set has a main executor and each item has one executor. The main can assign
  and complete its items; a sub can complete only their own item. The requesting
  vet can complete items/the set. Server capabilities own these rules.
- Completing all children does not finalize a set. Explicit group completion
  completes unfinished active children atomically and keeps cancelled children
  cancelled. Actual-result requirements and billing guards remain enforced.
- Reopening preserves stored results and emits no undo activity/history or
  notification. Invoiced orders cannot be reopened through this command.
- Unassigning started work pauses it while retaining results. A successor claims
  and resumes. Changing a child's executor does not change the set main.
- Independent changed-child requests keep the aggregate identity and advance only
  that child's attempt. Whole-set repeats use each child's current attempt.
- Common set instruction text uses the existing draft save/ETag before first
  confirmation. Confirmed common-text edits preserve completion and record
  author, time, and before/after values. Item notes use existing clinical fields.
- Completion receipts are actor-bound. A transaction-local private capability
  supports completion readback/billing without granting completed-result
  amendment permission to a requester. It is removed before the command returns.
- Assignment, cancellation, completion and instruction-change notifications use
  persisted user recipients and deduplicated event identities. Reopen is silent.

Migrations `20261027091000` through `20261027095000` must be reviewed/applied
as one candidate before enabling its live caller. Local isolated SQL tests use
synthetic schema fixtures; clinical calculations and invoice internals remain
separate dependencies. This is not a full hosted-schema or real-data proof.

## Instruction review candidate — 2026-10-31

`20261031120000_instruction_review_fixes.sql` is a local follow-up candidate;
remote application and deployment still require 승욱's confirmation.

- Claim assigns and starts eligible unfinished items in the same transaction.
  Completed/cancelled/returned items and other executors' assignments remain intact.
  Claim after unassignment resumes eligible paused work. An unassigned child cannot
  be started through either item or group start/resume commands.
- The requesting-vet completion exception is explicitly retained. Opening history
  or completion input never changes status. Authorized instruction execution saves
  may complete requested/paused work without taking ownership; actual results,
  revision/plan checks, private completion scope and timestamps remain mandatory.
- Completion UI collects missing results before explicit set finalization. Each
  actual-result save already completes its item. The card menu retains execution
  history/correction; modification history is enabled only for displayable changes.
- The instruction name reader supports confirmed `inHospitalOrderName` then
  `standardOrderName`, preserving existing display aliases and empty-value fallback.
  Patient demographics use the same profile reader and labels as the context bar.
- Instruction notes use explicit clinical/memo fields, excluding calculation
  selectors and internal identifiers. Treatment quantities and units remain visible.
  The oral infobar depends only on nonblank current text; stored audit/snapshots
  are retained. No historical data repair is part of this candidate.

## Complete dispensing and treatment as ordered — 2026-11-09

The dispensing and treatment instruction screens use the confirmed order as the
work plan. The authorized performer confirms completion without re-entering
quantities, procedures, or outcomes. Item completion and explicit set
finalization use the existing instruction commands and record the actor and
completion time. Existing result history remains available for review and
authorized correction.

Migration `20261109053938_fulfillment_complete_as_ordered.sql` changes the
instruction read and the task completion trigger. The trigger accepts completion
without an actual result only for dispensing and treatment tasks with the
existing transaction-scoped instruction completion capability. The command
still checks workspace, actor, revision, and current instruction acknowledgement.
Treatment medication validation and explicit billing requests still apply.
Apply the migration before deploying the completion screen.

## Current Inventory

| Area | Existing route or source | Current boundary |
| --- | --- | --- |
| Chart order drafts | `GET/PATCH /api/workspaces/[workspaceId]/chart/order-drafts` | server route, mock fallback, Supabase RPC contract |
| Chart order actions | `GET/PATCH /api/workspaces/[workspaceId]/chart/order-actions` | confirm/billing-candidate action route, mock fallback, Supabase RPC contract |
| Chart order lifecycle | `GET/PATCH /api/workspaces/[workspaceId]/chart/order-lifecycle` | selected order lifecycle route, mock fallback, Supabase RPC contract |
| Billing candidates | `GET/PATCH /api/workspaces/[workspaceId]/billing/invoice-candidates` | selected order to billing candidate sync |
| Billing invoice lines | `GET/PATCH /api/workspaces/[workspaceId]/billing/invoice-lines` | line edit and billing confirmation |
| Billing payment status | `GET/PATCH /api/workspaces/[workspaceId]/billing/payment-status` | synthetic payment/unpaid state |
| Lab/imaging screens | `src/features/lab-imaging/module.tsx` | DEN-238 reads fulfillment work item status context and sends status mutation from existing actions |
| Dispensing/treatment screen | `src/features/dispensing/module.tsx` | DEN-239 reads fulfillment work item status context and sends status mutation from existing actions |
| Shared fulfillment work items | `src/app/api/workspaces/[workspaceId]/fulfillment/work-items/**` | DEN-236 server route/core/gateway foundation, adopted by lab/imaging and dispensing/treatment screens |
| Chart-to-fulfillment sync | `PATCH /api/workspaces/[workspaceId]/chart/order-actions` | DEN-237 confirm action calls fulfillment sync after successful order confirmation |
| Lab/imaging queue adoption | `src/features/lab-imaging/module.tsx` | DEN-238 reads fulfillment work item status context and sends status mutation from existing actions |
| Dispensing/treatment queue adoption | `src/features/dispensing/module.tsx` | DEN-239 reads fulfillment work item status context and sends status mutation from existing actions |
| Fulfillment-to-lifecycle/billing sync | `src/features/fulfillment/server-fulfillment-work-item-core.ts` | DEN-240 syncs fulfillment status changes to order lifecycle and completed billable work to billing candidates |

## Target Route Shape

Project 08 should introduce a shared fulfillment boundary before screen-specific adoption.

| Route | Purpose |
| --- | --- |
| `GET /api/workspaces/[workspaceId]/fulfillment/work-items` | List fulfillment work items by queue, status, assignee, encounter, or order. |
| `POST /api/workspaces/[workspaceId]/fulfillment/work-items/sync-from-orders` | Idempotently create or refresh work items for confirmed orders. |
| `PATCH /api/workspaces/[workspaceId]/fulfillment/work-items/[workItemId]` | Mutate fulfillment status and assignment. |

Route naming can change during `DEN-236` if implementation finds a better local convention, but the behavior should remain equivalent.

## Proposed Work Item Shape

| Field | Requirement |
| --- | --- |
| `id` | stable work item id |
| `workspaceId` | required tenant boundary |
| `encounterId` | required outpatient workflow context |
| `orderId` | required source order |
| `orderType` | `lab`, `imaging`, `dispensing`, or `treatment` |
| `queueType` | screen destination: `lab`, `imaging`, `dispensing`, `treatment` |
| `status` | `requested`, `accepted`, `in_progress`, `completed`, `cancelled`, `returned` |
| `priority` | copied or derived from order priority |
| `requestedByUserId` | source vet/user |
| `assignedToUserId` | nullable current assignee |
| `dueAt` | nullable operational due timestamp |
| `completedAt` | nullable completion timestamp |
| `cancelledAt` | nullable cancellation timestamp |
| `returnedAt` | nullable returned timestamp |
| `reason` | nullable cancellation/return reason |
| `patientId` / `patientName` | workspace-scoped current queue display context |
| `guardianName` | workspace-scoped current queue display context |
| `requesterName` | active same-workspace requester display name |
| `sourceSnapshot` | server-frozen source facts; read projections must not overwrite it |
| `createdAt` / `updatedAt` | required history fields |

`sourceSnapshot` must not contain raw SOAP text, secrets, provider payloads, tokens, or unnecessary personal data. Patient, guardian, and requester names already frozen into older snapshots remain valid historical facts, but live queue display uses the separate workspace-scoped projection fields above.

## Minimal Source Snapshot

| Field | Use |
| --- | --- |
| `patientName` | optional historical label frozen at request time |
| `guardianName` | optional historical label frozen at request time |
| `orderDisplayName` | queue row title |
| `requestingVetName` | optional historical requester label frozen at request time |
| `serviceItemId` | billing/order catalog trace |
| `billingReflectionEnabled` | candidate sync decision |
| `instruction` | operational instruction |
| `detail` | type-specific safe detail object |

Type-specific `detail` examples:

- `lab`: result category or test item hints.
- `imaging`: modality, body part, reading context.
- `dispensing`: medication name, route, frequency, quantity, storage instruction.
- `treatment`: treatment type, body site, expected duration.

## Status Mapping

| Fulfillment status | Order lifecycle effect | Billing effect |
| --- | --- | --- |
| `requested` | order remains `requested` or `in_progress` depending on chart action | confirmation may create an internal candidate; chart `Order 청구` invoice-links it after unfinished-work acknowledgement |
| `accepted` | order can remain `in_progress` | confirmed candidate may be invoice-linked without changing work state after acknowledgement |
| `in_progress` | order should be `in_progress` | confirmed candidate may be invoice-linked without changing work state after acknowledgement |
| `completed` | order becomes `completed` for the local-first fulfillment path | confirmed candidate may be invoice-linked without an unfinished-work warning |
| `cancelled` | order becomes `cancelled` | candidate is not created from this fulfillment update |
| `returned` | order becomes `re_requested` | candidate does not advance automatically; chart user confirmation is required if billing is intentionally requested |

`CLINICAL-BILLING-PR-017` supersedes the older selected-row billing wording. Confirmation creates the internal frozen candidate; encounter-scoped chart `Order 청구` is the trusted, atomic invoice-link boundary. Draft rows are included only in the estimate, and the action must not change encounter, order execution, or fulfillment work status.

`DEN-340` validates that the current table split can represent separated work and billing states without a schema migration:

- `orders.status`, `orders.work_status`, and `orders.task_status` remain clinical/work execution state.
- `order_fulfillment_work_items.status` remains downstream queue execution state.
- `orders.billing_candidate_status`, `orders.billing_candidate_id`, `invoices`, and `invoice_lines` remain billing handoff and invoice state.
- `clair_save_chart_order_action(action = 'bill')` marks the selected non-cancelled order as a billing candidate and preserves order/work/fulfillment status.
- `clair_sync_billing_invoice_candidates` validates the same workspace/encounter/order scope, excludes cancelled and non-billable rows, lazily creates a draft invoice anchor when needed, upserts deterministic invoice lines, and recalculates invoice totals from server-owned order snapshots.

The PR-017 path consolidates stale-summary validation, candidate selection, invoice-line linkage, invoice total refresh, candidate status update, and audit into `clair_request_chart_order_billing`. It holds the encounter billing advisory lock, accepts only server-derived requestable IDs, and records an actor/workspace/encounter-bound idempotency command so a lost success response can be replayed without duplicating the invoice, line, audit event, or command. `order_billing_candidates` is the invoice-line authority after a billing-only correction; its billing name, quantity, unit price, and amount must exactly match the generated line. The legacy two-RPC action remains compatibility code but is not the footer action authority.

`CLINICAL-BILLING-PR-020` makes the current Summary part of the existing chart
mutation success contract. `clair_save_chart_order_draft`,
`clair_confirm_chart_order_candidates`, and
`clair_mutate_chart_order_execution` keep their public names and input
signatures, finish the existing mutation first, and then compute
`billingSummary` in the same database transaction. An idempotent replay must
reuse the existing mutation result but recompute the current Summary; it must
not persist or replay a historical Summary snapshot. Their renamed base
functions are not executable by API roles, while the public wrappers retain
actor equality, active workspace membership, and the existing action-specific
permission checks. Because the returned Summary contains chart and financial
read data, every Summary-bearing mutation also requires `chart:view`; a custom
role with only `chart:update`, `order:update`, or `billing:issue` must not gain
Summary access through the mutation response.

The chart client accepts a mutation Summary only when both `workspaceId` and
`encounterId` match the active chart. Accepting it invalidates older Summary GET
sequences and updates Summary, ETag, freshness, and error state as one
authoritative transition. A normal successful mutation therefore has no
trailing Summary GET. GET remains the recovery path for initial entry, safe
focus/visibility return, revision conflict, lost-response readback, and explicit
retry. While a draft is unsaved, the UI may apply only its order amount delta to
the last server Summary; discounts, surcharges, tax, payment, outstanding,
invoice, and billing authority stay server-owned. Preview, invalid, failed,
conflicted, stale, and unauthoritative states must keep `Order 청구` disabled.

`DEN-349` originally fixed candidate promotion language around a user-facing `청구 확정` step:

- `Order 청구`: create or refresh billing candidates from server-owned order snapshots.
- Billing workspace review: display candidates as `수납 후보`.
- `청구 확정`: accept candidate rows as the guardian-facing invoice amount basis and move the invoice to `issued`.
- `수납 완료`: change payment state only.

Current fit check: `clair_sync_billing_invoice_candidates` already inserts/updates `invoice_lines` at candidate sync time, while `clair_save_billing_invoice_lines` can only edit existing invoice line quantities and set invoice status to `issued`. Therefore the current DB/RPC shape can represent "candidate-backed draft invoice lines" but does not yet cleanly model "physical invoice line creation only at 청구 확정". If the product requires strict candidate-to-line promotion at `청구 확정`, a migration/RPC extension is required and must be approved before remote application.

The 2026-05-31 guardian-centered billing review supersedes the user-facing `청구 확정` requirement:

- Chart `Order 청구` is the moment selected orders become payable billing queue items. It should create/refresh candidate-backed invoice rows and preserve order/work status.
- Billing should present guardian-level checkout, not a patient-only confirmation screen. The primary action should be `수납 진행` / `결제 진행`.
- A server-side issue/snapshot transition may still happen internally during `수납 진행`, but it should not appear as an extra required `청구 확정` UX step.
- `미납 처리` should be an explicit deferred/overdue payment action with reason, not the default state for every same-day item that has not yet been paid.

Revised MVP fit:

- Candidate-backed draft invoice lines are acceptable and are now the preferred fit for the product flow because `Order 청구` already means payable handoff.
- No candidate-to-line promotion migration is required merely to remove `청구 확정` from the primary UX.
- A later migration is still likely for guardian-centered combined checkout, adjustment audit, and payment allocation across multiple patients/invoices.

Candidate promotion migration options, only if stricter semantics are later required:

1. Keep candidate-backed draft invoice lines: add/standardize a line status or candidate marker, expose candidate line IDs to the billing UI, and have `clair_save_billing_invoice_lines(..., p_confirm_billing = true)` issue the invoice containing those candidate-backed lines. This is the smaller DB change.
2. Move physical invoice line creation to billing confirmation: store candidates separately or only on `orders.billing_candidate_*` until `청구 확정`, then insert invoice lines inside a new promotion RPC. This is the stricter semantic model but a larger migration.

Recommended revised direction: option 1 for MVP, with user-facing copy changed from `청구 확정` to `수납 진행` / `결제 진행`. The approval-gated migration should focus on combined checkout and payment allocation before it focuses on strict candidate-to-line promotion.

Guardian-centered checkout model required for later implementation:

- `invoices` can remain encounter/patient anchored, but billing workspace selection must group by guardian account and allow multiple patient invoices to be paid together.
- Add a future `billing_checkout_sessions` or equivalent aggregate object when combined payment needs persistence beyond client state. It should store workspace, guardian, selected invoice IDs, selected patient IDs, subtotal, adjustments, final amount, status, actor, and timestamps.
- Add `payment_allocations` when one payment can settle multiple invoices. Each allocation links payment, invoice, amount, and allocation status.
- Add `invoice_adjustments` for discount/surcharge reason, actor, amount, type, and optional approval metadata.
- Add guardian-level billing flags/notes using neutral copy such as `결제 주의`, `미납 주의`, or `수납 메모`; avoid exposing a raw `blacklist` concept in guardian-facing outputs.
- Co-guardian inclusion requires patient-guardian relationship queries and an explicit UI toggle before cross-guardian invoices are shown in the billing ledger.

Recommended consolidated RPC shape, if later approved:

- `public.clair_bill_chart_orders_and_sync_invoice_candidates(p_workspace_id text, p_actor_user_id uuid, p_encounter_id uuid, p_order_ids uuid[]) returns jsonb`
- Transactional behavior: validate membership, encounter, selected orders, `billing_reflection_enabled`, and cancellation status; update order billing candidate fields; create or reuse the active draft/issued invoice; insert/update invoice lines; recalculate invoice totals; write order events; return both order action rows and invoice candidate rows.
- Verification: static migration contract tests, focused chart order action server specs for rollback-on-sync-failure and retry, focused invoice candidate specs, `npx tsc --noEmit --pretty false`, `npm run security:secrets`, and DEN-341 synthetic staging replay after explicit staging application approval.

## Permission And Scope Requirements

- All reads and mutations require an authenticated actor or approved mock actor fallback.
- Every work item read/mutation must validate `workspaceId`.
- `orderId` and `encounterId` must belong to the same workspace.
- Chart confirmation remains a vet/chart authority action.
- Chart `Order 청구` remains a chart authority action for moving selected billable orders to billing candidate state.
- Fulfillment status mutation is primarily technician authority unless a later role policy explicitly expands it.
- Billing candidate sync must not trust client-submitted amounts.
- Unfinished selected orders must require explicit UI confirmation before chart billing action continues.
- Chart billing action must preserve `orders.status`, `orders.task_status`, and `order_fulfillment_work_items.status`.
- Cross-workspace, inactive member, non-member, invalid transition, duplicate creation, and unsupported order type cases must be covered by tests.

## Migration Gate

`DEN-236` may need a migration for a new table and RPCs. If so:

1. Write repo migration files first.
2. Add static migration contract tests.
3. Run local checks.
4. For remote staging, run dry-run before any push.
5. Push to `clair-emr-staging / qmerxgzrwaaahpkhjqlc` only after explicit approval and repo migration match.

No direct SQL mutation is allowed.

## Implementation Issue Order

| Issue | Dependency | Engineering output |
| --- | --- | --- |
| `DEN-236` | `DEN-235` | shared fulfillment route, core, gateway, migration contract |
| `DEN-237` | `DEN-236` | chart order confirmation creates work items |
| `DEN-238` | `DEN-237` | lab/imaging server-backed queue read and status mutation |
| `DEN-239` | `DEN-237` | dispensing/treatment server-backed queue read and status mutation |
| `DEN-240` | `DEN-238`, `DEN-239` | lifecycle and billing candidate sync |
| `DEN-241` | `DEN-240` | E2E replay and regression coverage |
| `DEN-242` | `DEN-241` | closeout and staging readiness report |

## Verification Baseline

Use narrow verification first, then expand as implementation touches shared behavior:

- fulfillment route/server specs
- migration/static contract specs when schema/RPC changes
- focused chart, lab/imaging, dispensing, billing Playwright specs
- cross-tenant denial and amount-integrity regressions
- `npx tsc --noEmit --pretty false`
- `npm run lint`
- `npm run build` for broad UI/API changes
- `npm run docs:check`
- `npm run security:secrets`

## Related Docs

- [Order Fulfillment Handoff Product Contract](../../product/domain/order-fulfillment-handoff.md)
- [DB Structure Spec KO](emr-saas-db-structure-spec.ko.md)
- [Mock And Live Boundary Map](../architecture/mock-live-boundary-map.md)

## Fulfillment Read Scope — Audit Item 4 (Local Candidate)

The application candidate uses `clair_list_fulfillment_work_items_v2` with
optional `p_date`, `p_patient_id`, and `p_work_item_id` alongside the existing
workspace, queue, encounter, order, and status filters. The migration is
`20261003073105_fulfillment_scoped_queue_read.sql`; hosted application is pending
separate approval.

A selected day uses the half-open Asia/Seoul interval on
`coalesce(due_at, created_at)`. This moves the existing server date filter to the
DB before joins/JSON aggregation; the server keeps its date check as defense in
depth. Status does not alter the interval. Historical unfinished work remains
readable by its operating day, date-free patient history, and exact work item
lookup. This change does not introduce an overdue carryover policy.

The RPC returns the complete matching set, existing display context/order, and
unchanged full `sourceSnapshot`. There is no row limit or pagination that could
silently truncate counts or hide work. Detail, execution, and billing consumers
still need nested frozen/lineage/detail data, so snapshot projection is deferred.
Date-free history remains potentially large but is scoped by patient at the DB;
mutation permission lookup is scoped by work item ID. The home reader remains
on v1; home redesign/read-model optimization is outside this item.

The same DB membership, destination read permission, workspace-scoped joins,
and authenticated-only execute boundary are retained. No role/RLS policy or
clinical/financial write path changes. Apply the additive RPC/index before the
application release; an absent v2 fails as a read error, with no broad-history
fallback. Keep v1 for application rollback. After reverting callers, v2 and its
new index can be removed without changing business data.

See [CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md)
for local equivalence, performance, regressions, and release limits.

## Order Set Work Bundle On Work Screens — 2026-12-05

The orders that one order set sends to the clinical lab screen, the imaging
screen, or the dispensing/treatment screen, are one unit of work there. Storage is unchanged: each child order keeps its own work item,
task, result and billing line, and the set parent still creates no work item.

- Read: `20261205130000_fulfillment_queue_order_set.sql` adds `orderSetOrderId`,
  `orderSetName` and `orderSortOrder` to each row of
  `clair_list_fulfillment_work_items_v2`. The parent is joined only as a `set`
  row of the child's workspace and encounter. Permission checks, filters and
  `sourceSnapshot` are unchanged. Applied to the hosted demo database on
  2026-12-05 with owner approval.
- Without the migration the client groups by the frozen snapshot
  (`rowType: "set_child"`, `parentOrderId`) and names the bundle after its first
  order. The application does not depend on the migration to run.
- A bundle is the work of one set, in one encounter, on one work screen. Its
  first order in chart order names it in routes; any member id selects it.
- The bundle offers the next action of its least advanced orders. The action is
  sent as one existing transition per order that shares that stage and assignee.
  Server rules, instruction acknowledgement and completion checks apply to each
  order as before. A partial failure leaves the remaining orders as the next
  shared action.
- The queue status of a bundle is in progress once any order starts and
  completed only when every open order is.

Dispensing/treatment already had one 지시서 per set: the instruction read
resolves any child work item to the set's aggregate task. Its queue now shows
one card per set and queue type as well. The card is completed only when every
open order is, shows re-requested or held work first, and is otherwise in
progress once any order has started. Claim, start, hold and completion stay
with the instruction document's main-assignee rules; the bundle's shared
transitions above apply to the lab and imaging screens only.

Imaging shows one card per set and lists every order of the set in Order
상세정보. Claim, start and assignment are shared as on the lab screen.
Completion is not shared: each order is completed by saving its own execution
record, and the record dialog moves to the next order still in progress. See
[CLINICAL-FULFILLMENT-PR-013](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-013-order-set-work-bundle.md).

## Chart Status Changes On Work Screens — 2026-12-05 (Local Candidate)

A cancellation or completion made outside a work screen is shown on it from the
existing queue read. No server contract changes.

- Lab and imaging map a `cancelled` work item to their own `cancelled` status
  (`취소`). It stays in the queue under a `취소` group. The sheet shows the
  status, a read-only notice and `reason`. Result entry keeps its existing rule:
  only `in_progress` work of the current assignee is editable.
- An order set shown as one bundle (lab, imaging, dispensing/treatment) is
  cancelled or completed as a bundle, following its bundle status: cancelled
  only when every order is cancelled.
- The lab, imaging and dispensing/treatment screens raise one notice dialog for
  the work that is open:
  - cancellation, to the assignee on entry and to any user who has the work
    open when the queue read changes; it names the order, `cancelledAt` and
    `reason`;
  - completion, only when the status changes while the work is open and the
    tab did not send a fulfillment change itself in the last seconds. The
    queue read has no completing user, so entry shows no completion notice.
- A confirmed notice is kept in browser storage per user, work item and change
  time, as a one-way digest so no user or work id is stored. It is not a server
  read state and does not follow the user to another device.

Notification events for lab and imaging, the reason in notification text and a
server read state are not part of this candidate. See
[CLINICAL-FULFILLMENT-PR-014](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-014-work-status-change-visibility.md).

## Patient View Of Execution Queues

Lab, imaging, and combined dispensing/treatment sidebars have an
오더별/환자별 toggle. With no saved choice, the existing highlighted toggle
(`aria-pressed=true`, button label 오더별 보기, patient-grouped display) is the
default. Save the last explicit toggle choice independently per authenticated
actor, workspace, and queue in browser localStorage. Restore both on and off
choices on reload and return visits in the same browser; there is no device
sync. Wait for actor identity before enabling the toggle. Invalid stored values
use the default; unavailable storage preserves switching for the current visit.
Patient groups use the authorized workspace and actual
patient ID within the selected server operating day, across encounters and
SOAP charts. Missing patient identities stay task-specific. Names are display
labels only. Type/status/search counts retain their existing task semantics.
Urgency is independent of lifecycle status. Patient priority/latest sorting
uses raw priority/status and immutable request creation time; equal task ranks
use the chosen request/assignee/wait sort. Assigned paused items appear as
일시중지. Released first attempts in dispensing and treatment appear as
대기중. Released replacement attempts appear as 재요청.
Assignment filtering uses assignedToUserId, not whether a display name resolves.

Selection still uses exact lab result, imaging study, or fulfillment queue
item/work item IDs. Switching views never writes or replaces the selected
task. Filtering out the selection retains its detail and provides a condition
reset action. Private realtime events trigger the existing API refetch. New
tasks appear according to the current filters and sort without a new-work
banner. Keep the selected task and the visible scroll anchor during the refresh.
Show 재요청 on each affected task card. Patient group headings show the visible
task count and any urgent count. Authentication or permission denial clears
cached queue rows. Network failures retain their existing recovery behavior.
No synthetic scenario controls enter the app.

The additive v2 projection returns nullable originChartId and
originChartCreatedAt from the exact workspace/encounter/order/soap_notes joins.
The origin ID is the successfully scoped SOAP row ID. Invalid/missing/foreign
origins return NULL metadata without dropping work. No sourceSnapshot, business
row, permission, or audit mutation is introduced. Display uses immutable chart
created_at, includes the date, and adds a deterministic per-time record ordinal
for simultaneous charts. That ordinal is a UI disambiguator within the complete
authorized group, not a stored chart number. Legacy origins remain explicitly
unconfirmed and are never inferred from encounter or timestamps. SOAP content
and unowned clinical fields are not included.

Apply the projection migration before the app release. Old callers ignore
the extra keys; the previous RPC definition can be restored independently of
app rollback without business data changes. Hosted apply remains separately
approved. See [CLINICAL-FULFILLMENT-PR-011](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-011-patient-queue-view.md)
for synthetic proofs, verification, and delivery evidence.

## Current assignee authority (2026-10-12 local candidate)

- Workspace permissions and current ownership are both required. Claim is allowed only while unassigned. Once claimed, only the current assignee may start, pause, resume, complete, return, change or cancel assignment. Existing terminal-state immutability remains.
- Lab values, item/overall findings and attachment publication/deletion open immediately after claim (`requested` + assigned). No start action is required for lab input. Unassigned, another assignee, paused and terminal lab results are read-only. Read/history access keeps its existing workspace permission boundary. Pending upload discard remains available to its original uploader for cleanup after transfer; it cannot publish a result.
- Imaging, dispensing and treatment keep `in_progress` for first actual recording and `completed` + amendment reason for correction. The current assignee check applies to both. An open execution/retest form invalidates its authority after ownership changes; server checks remain authoritative.
- Billing ownership is persisted on the invoice as a user ID and assignment revision. Claim/change/cancel are locked and audited in `billing_assignment_events`. Invoice lines, payment method, status/review reversal and every selected checkout invoice require current ownership. Manual direct/legacy chart invoice sync checks the resolved existing invoice owner. Source-derived fulfillment billing handoff preserves existing completed-item verification and additionally requires ownership of every exact completed work item; it is not a free-form financial-edit surface. Canonical chart authoring and automatic handoff retain their existing trusted boundaries.
- Transfer and result writes serialize on the existing encounter billing lock. Checkout acquires all distinct encounter locks in deterministic order before invoice locks. Attachment finalize is a service-only branch after server byte validation; delete/discard use session-bound RPCs. Authenticated direct attachment inserts and inherited legacy result-writer execution are revoked.
- Queue reads project the actual assignee name and actor-bound `canManage`. UI feedback does not substitute for DB authorization. Billing ownership uses workspace realtime refresh plus a bounded visible-page fallback.
- Migration `20261012054346_current_assignee_mutation_boundary.sql` is a local candidate. Apply it before the app candidate. No remote apply, real data, payment execution or Production delivery is verified. Rollback must restore the prior affected function definitions; retain invoice assignment fields/events and saved results rather than deleting history.


## Chart oral instruction candidate — 2026-10-27

Migration `20261027130000_chart_oral_instructions.sql` adds separate private
revision and task-evidence tables. Hosted application is approved for this
bounded release; the work item records application and verification evidence.
Session-bound `clair_get_chart_oral_instruction` and
`clair_save_chart_oral_instruction` validate active membership, chart view/update
permissions, encounter status, chart identity and signed-chart lockout. Saving
serializes on the chart and compares the expected revision; clients never supply
an actor identity. Each change stores the authenticated actor and timestamp.

The existing authorized fulfillment read includes `oralInstruction` only for a
matching current-chart oral document. Queue row revisions wake existing readers
through the existing private queue broadcast. Order status, quantities, results,
and parent/individual instruction storage are unchanged. Task triggers capture
request and completion evidence; old evidence is not overwritten or backfilled.
The tables have no direct client grants. API errors never fall back to demo data.

The UI retains a loaded same-item document on transient refresh failure, blocks
mutations until refresh succeeds, and withdraws it on 401/403/404. Endpoint scope
and request-generation checks prevent late responses replacing another card.
## RLS Helper Execution Grant (2026-10-27)

Authenticated direct reads of `order_fulfillment_work_items` require EXECUTE on
`private.clair_queue_permission_for_destination(text,text)` during RLS evaluation.
The explicit grant preserves the existing active-membership and queue-capability
policy; it adds no table write rights or anonymous access.
[DB-PR-002](../../work/engineering/ENGINEERING-DB-PR-002-fulfillment-rls-helper-grant.md)
tracks the local forward migration and isolated regression; remote application
is not recorded.

## Local Course Dispense Request Candidate (2026-10-31)

Migration `20261031090000_dispense_request_quantities.sql` is a local candidate.
No remote apply or deployment is authorized by this follow-up. See
[CLINICAL-FULFILLMENT-PR-010](../../work/clinical-fulfillment/CLINICAL-FULFILLMENT-PR-010-plan-order-work-lifecycle.md#approved-local-follow-up--2026-10-31-dispense-request-quantities)
for approval and verification evidence.

For dispensing orders, `theoreticalDispenseQuantity` is the per-administration
product quantity; `theoreticalTotalQuantity` is its course total.
`actualDispenseQuantity`, `plannedPracticalTotalQuantity` and
`totalRequiredDispenseQuantity` contain the final course request when
`dispenseRequestSchemaVersion=1` and `preparationQuantityScope=course_total`.
Execution-result quantities remain a separate contract. Product-unit billing
uses the final course request; fixed-order/set pricing keeps its existing basis.

In the confirmed dispensing order dialog, `총량` shows the saved theoretical
total as a read-only value, with the saved legacy total as a fallback. The
separate `요청 조제량` shows the final course request and its calculation mode.
Open manual adjustment explicitly. A change that affects the course quantity
requires reconfirming a manual request or returning it to automatic calculation
before saving. Use the existing server calculation on save. The instruction
table and its change history show the saved course request and unit under
`요청 조제량`, falling back to the saved total for older instructions.

The server captures a frozen `orders.dispense_request_rule_snapshot` on insert.
It contains source, version, product key and rule. Updates and draft upserts
retain that snapshot. Rule precedence is manual order value, product exception,
unit-specific hospital default, then exact theoretical total. Product identity
uses the source medication product; catalog-local identity is retained when no
reliable product reference exists. Rule edits affect subsequently added orders.
Rules apply only to the course total and do not change the per-administration
quantity. Display precision never rounds a persisted request.

The legacy `clair_save_order_actual_dispense_override` rejects new dispensing
commands at the DB boundary. Its non-dispensing behavior and previously completed
idempotent results remain unchanged. Dispensing callers must use the course-total
writer, so the old entry point cannot bypass the source authority's quantity bounds.

`clair_save_order_dispense_request` supports `manual`, `automatic`, and
`reconfirm`. Manual edits require no reason and need not match the automatic
rounding step. Existing product bounds, workspace membership, `chart:update`,
row version, idempotency and append-only history remain enforced. Existing
amendment/re-request reasons and historical reason values remain unchanged.
The dispensing request, prescription dose and duration cells use text inputs
without number steppers. Valid changed values save on Enter or blur. Invalid
numeric text is retained locally and never submitted; required empty values,
existing range rules and integer-only duration are also checked. Invalid cells
use an error border with focus/hover feedback and linked screen-reader text,
without changing row height. Invalid local inputs block table confirmation,
including the parent of an included set child.
There are no adjacent save/manual/reconfirm/reset controls. Unchanged manual
requests acknowledge a prescription change only on Enter, guided by focused
cell feedback; blur alone does not acknowledge it. The table has no automatic
reset command. The existing revision dialog and server modes remain available.

Dispensing unit choices and edits share a snapshot-based conversion resolver
across the table, detail sheet and amendment/re-request dialog. A unit switch
updates `dose` and `doseUnit` together, preserving the physical product quantity
and the existing dose basis. Decimal display does not round the input, including
values small enough for JavaScript exponent notation. Invalid local dose text
blocks a unit switch. Missing/ambiguous conversions never relabel a saved dose.

Supported standard dimensions are mcg/mg/g and mL/L, with legacy ml aliases.
Table, detail and re-request selectors normalize only their comparison/display
values for these aliases. Opening a selector neither rewrites persisted units
nor marks a supported legacy alias invalid.
Product strength connects the reference ingredient to the product/output unit.
Tablet/capsule counts use their product strength; drop/spray/pipette/application
ratios need explicit product-specific conversions. Supplied ratios may be used
in reverse and combined with SI scales; conflicting paths are rejected. A
reference ingredient is required for ingredient/strength conversion. A product-
only configuration may use product-unit scales without inventing strength.

A powder such as 10 mg/g has two different mass meanings. The exact historical
numerator (mg) retains ingredient meaning; ambiguous alternate mass units are
blocked. Supporting both meanings needs a separate explicit input-kind contract.
Body-surface-area dosing remains unsupported. kg dosing uses the encounter-
scoped weight; a unit-only switch never changes the basis or applies weight twice.
Quantity-unit choices retain the configured product/output unit.

The additive local migration `20261101010000_dispensing_prescription_units.sql`
extends only dispensing unit enums and wraps the request calculator. It converts
scratch inputs to product quantity before the existing weight/occurrence/rule
pipeline. Original prescription inputs, pinned authority, prior confirmed
snapshots and old calculator bodies are preserved. It normalizes both individual
and set-child scratch authority without modifying the exact B3 source snapshot.

Equivalent unit edits reuse the prior product quantity within a relative 1e-12
numeric tolerance, before dispensing rounding. The semantic fingerprint uses
physical quantity, basis, other instructions, authority, rule and weight. A
unit-only change preserves a manual request and its acknowledged state. A real
quantity/context change retains the manual request but requires reconfirmation.
Pre-existing results without the new semantic context conservatively require
reconfirmation on their next recalculation. No historical backfill is performed.

Prescription changes retain a manual course quantity and require reconfirmation;
an incomplete calculation also preserves it. Historical per-administration
manual quantities are converted using their previous course count/total, never
a newly edited count. Missing historical scope is blocked instead of guessed.

Hospital rule writes use existing `service_catalog:manage`; reads use
`service_catalog:view`. Direct authenticated writes are revoked and reads are
workspace-filtered by RLS. The settings route has no successful mock persistence
fallback. The approved follow-up leaves drug-group defaults, product-strength
editing/renaming and per-dose splitting policy unresolved.
