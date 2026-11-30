---
id: PRODUCT-DOMAIN-ENCOUNTER-MULTI-CHART
status: approved
area: product
doc_type: domain-contract
related_work:
  - CHART-PR-037
last_updated: 2026-10-01
---

# Multiple Charts Within One Encounter

This is the target behavior authorized on 2026-09-09 and delivered by PR #743. The 2026-09-12 current-record isolation follow-up is tracked in CHART-PR-037 and remains a local candidate until separately delivered.

## Identity and Time

An encounter remains one reception/visit episode. A chart is an independently authored SOAP note within that encounter. Reuse `soap_notes.id` as chart identity; retain the canonical V2 system scopes inside each note. A system scope is not another chart.

`+ 새 차트` opens a target-visit chooser before it creates anything. Identify each visit with its purpose, visit date/time, veterinarian, status, and existing chart count; do not expose the encounter or chart number as a selection aid. The current active visit is selected by default. Completed and other ineligible visits remain visible but disabled with an explanation, while only `in_consultation` and `ordered` visits are selectable. The confirmed action creates a blank draft under that visit and selects it without creating another encounter, queue entry, order, or invoice. The logged-in creator becomes the new chart's author/담당자. A retry with the same creation request ID returns the same note. The clinical timestamp defaults to now and is stored separately from immutable creation time. Crossing midnight does not change encounter identity. Display times in the workspace timezone (existing Korean workspace convention); visit counts remain encounter counts.

Patient chart history is primarily a list of individual, non-voided charts across the patient, not a list of encounters with one representative SOAP note. Its default `진료일` view groups the same chart rows by encounter check-in/creation date; the `작성일` view groups them by immutable chart `created_at`. Switching the segmented control never changes the selected chart and never changes the total shown only in the `차트 이력` header. Within either view, chart creation time plus chart ID provides stable descending order. `clinical_at` and `updated_at` never define the group. Selecting a chart row restores its actual encounter and chart identities. A chartless encounter contributes no row except when both the encounter and its consultation queue are still `waiting`; that uncalled reception contributes one `대기 중` row keyed by check-in time and encounter ID. History pagination must return every chart and eligible waiting reception exactly once even when timestamps are equal. The client keeps complete-history loading, including its bounded count-mismatch retry, but cancels superseded requests when the selected patient, queue encounter, workspace, or account changes or the chart unmounts. Cancellation must stop subsequent pages/retries, discard late results, and clear an abandoned loading state without presenting a database error. Selecting a historical chart within the same queue context does not restart patient history or change SOAP source selection. This cancellation follow-up is a local candidate recorded in CHART-PR-025; publication remains separately gated.

Selecting an uncalled waiting reception on its operating date opens the normal call flow. Selecting it after that date first warns that it is a past reception; cancellation performs no mutation, while confirmation continues to the same call flow. Calling transitions the original encounter and consultation queue atomically and ensures its first chart under the existing encounter lock. The encounter keeps its original reception/check-in identity, while the new chart's `clinical_at` and immutable `created_at` use the call time, so a past reception called today creates today's chart without creating another reception.

Within a visit, the oldest active chart is the first record and later charts are `추가 기록`. The first record needs no relation marker. An additional chart written on a different date keeps its source visit date in the existing `작성일` history. The default chart workspace has no additional-record relation banner or duplicate top-bar badge; it shows the selected chart's own timestamp, author, records, and orders. Encounter linkage, provenance, and permission rules remain unchanged. Transient chart information can be dismissed locally; failed reads, unsaved edits, and conflicts retain a compact status and recovery action when folded, and a new failure reopens the notice.

Calling or starting a consultation atomically ensures that first record and returns its real chart ID. Under the encounter write lock, reuse the oldest non-voided chart without changing its content, author, origin, timestamps, or signed state; create one blank draft only when no eligible chart exists. An already `in_consultation` or `ordered` encounter with no chart uses the same explicit, idempotent preparation mutation without repeating the patient call or queue transition. Chart list/read operations stay side-effect-free. `+ 새 차트` remains an intentional additional-record creation with its existing request-ID idempotency and never becomes the first-chart recovery path.

## Clinical Records

- SOAP content and optimistic revision belong to the selected chart.
- A completed chart is read-only: SOAP, diagnoses, order drafts, order confirmation, and vet-side order changes are refused. Do not silently reopen a completed chart on autosave. Since CHART-PR-043 stage 2B the amendment path is retired; an authorized user reopens the chart with a reason (`진행중으로 되돌리기`), and the completed content is kept as a revision with actor, time, and reason. The reopen rule is in [Workspace Auth and Permission Domain](workspace-auth-permissions.md). Fulfillment work on the chart's orders continues while the chart is completed.
- A change made on a later day than the chart's creation day keeps the previous SOAP content and diagnoses once per chart per day. A save that changes nothing keeps no revision.
- Diagnoses remain encounter-owned with stable IDs. Assessment renders only the selected chart's recorded diagnosis snapshot. Saving that snapshot merges its rows into the active encounter diagnosis set; removing a row from one chart assessment must not retire a diagnosis still owned by the encounter or rewrite another chart's snapshot.
- Orders retain encounter ownership for execution and billing and an immutable originating chart. Set descendants inherit their root's origin. Changing details, revisions, assignment, cancellation, or actual execution must not move the origin.
- A new chart never clones prior orders. The chart workspace renders only orders whose immutable origin is the selected chart; it has no encounter-scope selector. The table, category counts, footer counts, selected totals, and chart amount detail use that same row set. A set counts once at its top level and its price model must not charge both an included-sum parent and its children.
- Encounter-wide execution and billing ownership remain unchanged. The chart action navigates to the encounter billing workspace without issuing an encounter-wide billing write from the chart screen. Billing/history surfaces own encounter aggregation, tax, prior payments, and cross-chart review.
- Display filtering is not authorization. Draft save/removal, confirmation, cancellation, assignment, and execution mutations must still validate workspace, encounter, selected chart, immutable order origin, permission, and revision at the server/database boundary.
- Results remain order-owned. Reviewing a morning result in an afternoon chart does not move the order; the afternoon SOAP can record the interpretation.

## Completion

`차트 작성 완료` signs only the selected note. It does not sign another draft, close a queue, or create billing work. When that chart still has unconfirmed orders (`미확정`, `미입력`), a notice tells the user; completion proceeds on confirmation and the unconfirmed orders stay unchanged.

Since 2026-11-30 (CHART-PR-043 stage 1) the chart screen no longer offers encounter-level `진료 종료`. Stage 2A revoked `clair_complete_chart` from app roles. Stage 4 removes the `/chart/completion` route and its server code, and its migration drops `clair_complete_chart`, `clair_complete_chart_encounter_base`, and `clair_get_chart_completion`.

Since CHART-PR-043 stage 2A a called visit stays `in_consultation`, and chart state drives the visit's progress. Completing the last in-progress chart finishes the visit's consultation queue entry and sets `chart_completed_at`; a new chart on that visit re-opens both. A chart can be added to any called visit, including a past one, because closed encounter states no longer exist. Charts cannot be added to a `waiting` or `cancelled` encounter. Reopening a completed chart is defined in the lifecycle draft (`reception-chart-billing-lifecycle-draft.md`) and ships in stage 2B.

## Persistence and Compatibility

Existing SOAP IDs, documents, authors, timestamps, and revisions remain intact. Do not backfill synthetic notes for historical encounters without SOAP; the only automatic creation is the locked, audited first-chart preparation for an eligible active consultation. Existing orders without provable chart provenance remain encounter legacy records, never assigned by guessed timestamps and never shown as if they belonged to the selected chart. They remain available through encounter-owned billing/history paths. Legacy encounter-only writers must reject ambiguous multi-chart access instead of selecting the newest record. Chart-specific requests validate workspace, encounter, chart, user, permission, and expected revision at the database boundary and record audit atomically.

After multiple notes exist, rollback means disabling new creation while preserving chart-aware reads/writes and data. Restoring the old encounter unique index is not an acceptable rollback.
