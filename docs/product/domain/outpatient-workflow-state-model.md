---
id: PRODUCT-DOMAIN-OUTPATIENT-WORKFLOW-STATE-MODEL
type: Domain State Model
title: "Outpatient Workflow State Model"
description: "Defines how appointment, reception, encounter, chart, order, result, billing, and audit states move together."
status: approved
area: product
doc_type: domain-state-model
tags: [domain, state-model, outpatient-workflow, billing, audit]
related_work:
  - DEN-176
  - DEN-335
supersedes: []
superseded_by: []
last_updated: 2026-05-31
---

# Outpatient Workflow State Model

This document defines the product-level state model for the CLAiR EMR outpatient workflow. It explains how appointment, reception, encounter, chart, order, result, billing, and audit states should move together.

Use this before implementing or changing outpatient screens, APIs, tests, or QA scenarios. This is a product/domain document, not a DB schema or migration plan.

## Scope

This model covers the Product MVP outpatient spine:

```mermaid
stateDiagram-v2
  [*] --> Appointment
  Appointment --> Reception: confirmed arrival
  Reception --> Consultation: check-in creates encounter
  Consultation --> Orders: chart/order work
  Orders --> Results: lab/imaging/treatment execution
  Orders --> Billing: billable candidates ready
  Results --> Billing: result-linked billable work
  Billing --> Completed: paid or closed
  Appointment --> Cancelled: cancelled or no-show
  Reception --> Cancelled: reception cancelled
  Consultation --> Cancelled: encounter cancelled/voided
  Billing --> Completed: unpaid closure with reason
```

Out of scope for this document:

- database schema, migrations, RLS, or RPC design
- production payment/refund/provider behavior
- full inpatient lifecycle
- automatic device or external provider integration
- final legal/compliance record policy

## State Objects

| Object | Product meaning | Primary owner |
| --- | --- | --- |
| Appointment | Planned visit before the patient is checked in | Front desk |
| Encounter | One outpatient visit/work episode after check-in | Front desk, vet |
| Waiting queue entry | Operational queue position for reception, consultation, treatment, or billing | Front desk, clinical support, billing operator |
| SOAP/chart | Clinical record for the encounter | Vet |
| Order | Requested clinical/support work such as dispensing, treatment, lab, or imaging | Vet, technician |
| Result/study | Manual or future provider-backed output from lab/imaging/treatment | Technician, vet |
| Invoice | Billable summary for the encounter | Front desk, billing operator, hospital admin |
| Audit event | Safe history of important workflow, role, billing, or clinical changes | System |

## Appointment States

| State | Meaning | Normal next states |
| --- | --- | --- |
| `requested` | Appointment request exists but is not confirmed | `confirmed`, `cancelled` |
| `confirmed` | Hospital accepted the appointment | `changed`, `checked_in`, `cancelled`, `no_show` |
| `changed` | Time, assignee, or purpose changed | `confirmed`, `checked_in`, `cancelled`, `no_show` |
| `checked_in` | Patient arrived and encounter was created | Encounter `waiting` |
| `cancelled` | Appointment intentionally cancelled before visit | terminal |
| `no_show` | Patient did not arrive | terminal |

Rules:

- Appointment check-in must create or link one encounter.
- `cancelled` and `no_show` should remain visible in guardian/patient history.
- Appointment changes need actor, time, and reason when they affect operational schedule.

## Encounter States

| State | Meaning | Normal next states |
| --- | --- | --- |
| `waiting` | Patient is checked in and waiting for consultation | `in_consultation`, `cancelled` |
| `in_consultation` | The patient was called and consultation started. A called visit stays in this state; an encounter has no completion state | `waiting` when the call is cancelled, `cancelled` |
| `cancelled` | Encounter was cancelled before a confirmed order or an invoice existed | terminal with reason |

Since CHART-PR-043 stage 2A (2026-11-30) nothing writes `ordered`, `ready_for_billing`, or `completed`. The transition of that stage rewrote the existing rows to `in_consultation`. The values remain in the status check and the type for history. The owner model is in [접수·차트·수납의 독립 생애주기 (초안)](reception-chart-billing-lifecycle-draft.md).

Primary transition rules:

| Transition | Trigger | Required checks |
| --- | --- | --- |
| none -> `waiting` | appointment check-in or walk-in reception | active workspace, patient, guardian if available, reception authority |
| `waiting` -> `in_consultation` | vet calls the patient or starts consultation | active encounter, assigned or allowed vet, queue state update |
| `in_consultation` -> `waiting` | call cancelled (`대기로 변경`) | consultation entry in progress, no confirmed order, no invoice |
| `waiting` or `in_consultation` -> `cancelled` | 접수 취소 | reason, actor, consultation entry not finished, no confirmed order, no invoice |

Paying an invoice does not change the encounter. Chart completion does not change the encounter status.

## Queue States

| Queue type | Meaning | Typical states |
| --- | --- | --- |
| `reception` | New or pending front desk work | `waiting`, `called`, `in_progress`, `done`, `cancelled` |
| `consultation` | Patient waiting for or inside consultation | `waiting`, `called`, `in_progress`, `done`, `cancelled` |
| `treatment` | Order execution queue | `waiting`, `called`, `in_progress`, `done`, `cancelled` |
| `billing` | Billing or payment queue | `waiting`, `called`, `in_progress`, `done`, `cancelled` |

Rules:

- Queue state is operational display state. It must not replace encounter/order/invoice truth.
- The `consultation` entry of a called visit is a projection of chart state. It is `in_progress` while a chart of the visit is in progress and `done` when every chart is completed. Reopening a chart or adding a chart sets it back to `in_progress`. `encounters.chart_completed_at` follows the same rule. The chart queue, Home, the reception queue, and the vital write check read this entry.
- Cancelling a queue item does not automatically cancel the encounter unless the transition explicitly says so.

For the approved multi-chart target and individual signing versus encounter finalization, see [Encounter Multi-Chart Contract](encounter-multi-chart-contract.md). Delivery is tracked in CHART-PR-037.

## Chart And SOAP States

| State | Meaning | Normal next states |
| --- | --- | --- |
| `draft` | Vet is composing the chart | `autosaved`, `signed`, `voided` |
| `autosaved` | Draft was saved automatically | `signed`, `amended`, `voided` |
| `signed` | Chart note is finalized for the current workflow | `amended` |
| `amended` | Signed note has a later correction | `amended` |
| `voided` | Note should not be treated as active clinical record | terminal with reason |

Rules:

- SOAP/chart status is not the same as encounter status.
- Once a visit is called, the chart's own state decides what can be written in it. Encounter status and invoice state do not lock a chart.
- Amendments need reason, actor, timestamp, and audit/history.

## Order States

| State | Meaning | Normal next states |
| --- | --- | --- |
| `requested` | Vet requested work | `in_progress`, `re_requested`, `confirmed`, `cancelled` |
| `re_requested` | Order was sent back or changed after initial request | `in_progress`, `confirmed`, `cancelled` |
| `in_progress` | Technician/support work has started | `confirmed`, `completed`, `cancelled` |
| `confirmed` | Result or execution is ready for vet/billing review | `completed`, `re_requested`, `cancelled` |
| `completed` | Work is finished for the MVP workflow | terminal |
| `cancelled` | Order is cancelled and should not create new active work | terminal with reason |

Rules:

- A chart Plan/Order row remains a pre-request candidate while
  `order_confirmation_status` is `draft` or `pending`. Removing that candidate
  is an explicit, version-checked intent: omission from a draft save does not
  cancel it, while `removedOrderIds` may soft-cancel only same-encounter,
  unconfirmed roots and their unconfirmed set children.
- Candidate removal must fail atomically once confirmation, task/fulfillment,
  or billing artifacts exist. Those rows follow the separate cancellation or
  amendment workflow instead.
- Order work status can be simpler than order state: `pending` or `completed`.
- Result review and work execution can be separate, especially for lab/imaging. Billing candidate state is also separate and may advance through chart `Order 청구` without marking work complete.
- If unfinished selected orders are billed, the UI must confirm: `아직 완료되지 않은 오더가 있습니다. 수납을 진행할까요?`
- Cancelling an order must decide whether existing invoice candidates are removed, voided, or retained with explanation.
- Editing quantity, billable item, or status after billing candidate creation should produce audit/history.

## Result And Study States

| Object | States | Product rule |
| --- | --- | --- |
| Lab result | `pending`, `received`, `entered`, `completed`, `reviewed` | MVP supports manual entry; result review is separate from billing candidate state. |
| Equipment receipt | `received`, `matched`, `unmatched`, `ignored` | Use only as local/mock or future provider boundary unless approved. |
| Imaging study | `requested`, `captured`, `reading`, `read`, `reviewed` | Vet review and billing candidate state should be distinguishable. |

Rules:

- Result entry can complete an order operationally, but vet review may still be pending.
- Result correction needs reason, actor, timestamp, and safe audit payload.
- Attachments must be linked to the correct workspace, encounter, order/result, and patient context.

## Invoice And Payment States

| Invoice state | Meaning | Normal next states |
| --- | --- | --- |
| `draft` | Candidate-backed payable invoice exists in the billing queue; it is still selectable/editable before checkout | `issued`, `voided` |
| `issued` | Billing has started checkout / presented the payable amount; this can be an internal transition behind `수납 진행` | `paid`, `refund_requested`, `voided` |
| `paid` | Payment state is completed synthetically or by approved provider in future | `refund_requested` |
| `refund_requested` | Refund review was requested | `refunded`, `paid` |
| `refunded` | Refund is completed | terminal |
| `voided` | Invoice is cancelled before normal payment completion | terminal with reason |

| Payment state | Meaning |
| --- | --- |
| `none` | No payment intent or result exists |
| `unpaid` | Payment was explicitly deferred, declined, left unpaid after amount presentation, or became overdue; reason is required |
| `paid` | Payment completed in current approved scope |
| `failed` | Payment attempt failed |
| `refunded` | Payment refunded |

Rules:

- MVP/local-first billing may record synthetic payment completion; it is not provider confirmation.
- Server-side recalculation is required for amount integrity before payment/closure claims.
- Chart `Order 청구` should make selected billable orders visible as `수납대기` / payable billing candidates. They are not `미납` simply because same-day payment has not happened yet.
- Paid completion or approved unpaid closure changes the invoice only. The encounter stays as it is (CHART-PR-043 stage 2A).
- Refund approval is not a generic front desk action; exact live refund policy remains a later product decision.

## Role-Based Transition Matrix

| Transition area | Hospital admin | Vet | Technician | Front desk |
| --- | --- | --- | --- | --- |
| Appointment create/change/cancel/no-show | Admin | View or limited update if assigned | View | Create/update/cancel/no-show |
| Check-in and encounter creation | Admin | View | View | Create/check-in |
| Start consultation | Admin | Start/update assigned or allowed encounter | View | View |
| SOAP/chart complete/reopen/void | Admin for oversight and reopen; not default author | Create/complete/reopen | No chart mutation | No chart mutation |
| Order request/change/cancel | Admin | Request/update/cancel | Complete assigned operational work; limited update | View |
| Lab/imaging/treatment result entry | Admin | Review/update if allowed | Enter/complete assigned work | View |
| Invoice issue/payment state | Admin | View | Support actions if explicitly scoped | Issue/payment front-desk actions |
| Refund approval/live payment policy | Admin only after explicit product decision | No | No | No |
| Audit review | Admin | Limited or none unless scoped | No | No |

Client UI can guide this matrix, but server/API/DB checks define completion for live-capable work.

## Exception States And Recovery

| Exception | Product handling rule |
| --- | --- |
| Appointment cancellation | Preserve appointment history with actor/time/reason when operationally meaningful. |
| No-show | Do not create a normal completed encounter; keep visible in patient/guardian history. |
| Reception cancellation after check-in | Cancel or void encounter only with reason and downstream state review. |
| Duplicate patient/guardian | Do not silently merge; record duplicate override or create a review path. |
| Open orders at billing | Block billing completion, bypass with reason, or keep encounter in `ordered`; do not silently complete. |
| Order cancellation after invoice candidate | Decide whether invoice line is voided, removed, or retained with explanation. |
| Result correction | Keep correction history; do not overwrite clinically meaningful result without trace. |
| Unauthorized transition | Deny with safe error and keep state unchanged. |
| Reload/reopen | State should be reconstructable from canonical object states, not screen-local assumptions. |

## Audit Expectations

Important transitions should produce an audit event or domain history record:

- check-in and encounter creation
- encounter status change
- SOAP sign, amend, or void
- order request, edit, cancel, complete, or re-request
- lab/imaging result entry, correction, or review
- invoice issue, line edit, payment state change, unpaid closure, refund request/approval
- permission-sensitive denial for mutation attempts

Audit payloads should exclude raw clinical note bodies, secrets, tokens, provider payloads, and unnecessary sensitive personal data.

## Open Product Decisions

These should be decided before live pilot or before implementation enters the affected area:

- Whether invoice issue/payment finalization should require additional vet review for selected high-risk result types. Billing candidate creation itself is not blocked by default under DEN-335.
- Whether front desk can close unpaid invoices without hospital admin approval.
- Exact live refund approval workflow and roles.
- Whether technicians can cancel orders or only mark operational completion.
- How long signed SOAP notes remain directly editable before amendment-only behavior.
- Whether result review by vet is required before final invoice issue for each order type.

## Implementation Guidance For Codex

Before adding or changing outpatient behavior, answer:

1. Which state object changes: appointment, encounter, queue, chart, order, result, invoice, payment, or audit?
2. What is the old state and new state?
3. Which role is allowed to trigger it?
4. What other screens or queues must reflect the change?
5. What happens on cancel, duplicate, unauthorized access, reload, and correction?
6. Is this mock/session-only, local-first, remote staging, or production/live?
7. What focused test or QA scenario proves it?

If the answer requires DB/RLS design, remote Supabase, production deploy, real data, live payment, provider integration, or role policy change, stop and ask 승욱 before proceeding.

## Related Source Docs

- [SaaS Operating Map](../service/clair-emr-saas-operating-map.md)
- [Product MVP Scope And Non-Goals](../roadmap/product-mvp-scope.md)
- [Product User Flow](../user-flows/emr-saas-userflow.md)
- [Legacy MVP Feature Spec](../features/legacy-mvp-feature-spec.md)
- [Workspace Auth and Permission Domain](workspace-auth-permissions.md)
- [EMR Domain Entity Map](emr-domain-entity-map.md)
- [Role And Permission Source Map](role-permission-source-map.md)
- [MVP Current Status](../../engineering/current-status.md)
- [Agent RAG Map](../../_meta/agent-rag-map.md)

## Next Baseline Docs

After this state model, define:

- [EMR domain entity map](emr-domain-entity-map.md)
- [role/permission source normalization](role-permission-source-map.md)
- [mock/live boundary map](../../engineering/architecture/mock-live-boundary-map.md)
- [persistence and data security checklist](../../engineering/auth-security/persistence-data-security-checklist.md)
