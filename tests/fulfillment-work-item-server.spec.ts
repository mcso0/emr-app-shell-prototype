import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";

import { createMockLiveAuditAppendGateway } from "../src/features/audit/server-audit-log-persistence-core";
import { createMockWorkspacePermissionAdapter } from "../src/features/auth/permission-resolver";
import { createMockInvoiceCandidateSyncGateway } from "../src/features/billing/server-invoice-candidate-sync-core";
import { createMockChartOrderLifecycleGateway } from "../src/features/chart/server-order-lifecycle-persistence-core";
import {
  createMockFulfillmentWorkItemGateway,
  createSupabaseFulfillmentWorkItemGateway,
  readFulfillmentWorkItemHistory,
  readFulfillmentWorkItems,
  resetMockFulfillmentWorkItemState,
  syncVetReviewedBillingCandidates,
  syncFulfillmentWorkItemsFromOrders,
  updateFulfillmentWorkItem,
  type FulfillmentWorkItemAction,
  type FulfillmentWorkItemUpdateInput,
} from "../src/features/fulfillment/server-fulfillment-work-item-core";
import {
  createDemoLiveNotificationEventStore,
  createDemoLiveNotificationStateStore,
  readLiveNotifications,
} from "../src/features/notifications/server-notifications-core";
import type { GlobalNotification } from "../src/features/notifications/mock-notifications";
import type { NotificationPersistenceGateway } from "../src/features/notifications/server-notification-persistence";

import { mockEncounters, mockGuardians, mockInvoiceLines, mockInvoices, mockOrders, mockPatients } from "../src/mocks/emr-domain";

function createUnassignedWorkItemDataset(encounterSuffix = "") {
  return {
    encounters: mockEncounters.map(encounter => ({ ...encounter, id: encounter.id + encounterSuffix })),
    guardians: mockGuardians, patients: mockPatients,
    invoices: mockInvoices.map(invoice => ({ ...invoice, id: invoice.id + encounterSuffix, encounterId: invoice.encounterId + encounterSuffix })),
    invoiceLines: mockInvoiceLines.map(line => ({ ...line, id: line.id + encounterSuffix, invoiceId: line.invoiceId + encounterSuffix })),
    orders: mockOrders.map(order => ({
      ...order, encounterId: order.encounterId + encounterSuffix,
      currentAssigneeUserId: undefined, status: "requested" as const, workStatus: "pending" as const,
    })),
  };
}

function createUnassignedWorkItemGateway(now?: () => string) {
  return createMockFulfillmentWorkItemGateway(createUnassignedWorkItemDataset(), now);
}

const workspaceId = "clair-demo";
const encounterId = "encounter-coco-260501";
const orderId = "order-coco-maropitant";
const workItemId = `fulfill-${orderId}`;
const migrationPath =
  "supabase/migrations/20260523094400_order_fulfillment_work_item_contract.sql";
const migration = existsSync(migrationPath)
  ? readFileSync(migrationPath, "utf8")
  : "";
const batchMigration = readFileSync(
  "supabase/migrations/20260719051725_performance_batch_rpc_followup.sql",
  "utf8",
);
const a3Migration = readFileSync(
  "supabase/migrations/20260819150622_clinical_master_phase1a3_order_authority.sql",
  "utf8",
);
const lifecycleMigration = readFileSync(
  "supabase/migrations/20260903003949_plan_order_work_lifecycle_and_rpc_boundary.sql",
  "utf8",
);
const displayContextMigration = readFileSync(
  "supabase/migrations/20260912121342_fulfillment_queue_display_context_readback.sql",
  "utf8",
);

let fulfillmentCommandSequence = 1000;

function transitionInput(
  action: FulfillmentWorkItemAction,
  expectedRevision: number,
  extra: Omit<
    FulfillmentWorkItemUpdateInput,
    "action" | "commandId" | "expectedRevision"
  > = {},
): FulfillmentWorkItemUpdateInput {
  fulfillmentCommandSequence += 1;
  return {
    action,
    commandId: `00000000-0000-4000-8000-${String(fulfillmentCommandSequence).padStart(12, "0")}`,
    expectedRevision,
    ...extra,
  };
}

test.beforeEach(() => {
  resetMockFulfillmentWorkItemState();
});

test("lifecycle migration repairs legacy started metadata before validating the stricter status shape", () => {
  expect(lifecycleMigration).toContain(
    "Historical completed rows were allowed to omit start metadata",
  );
  expect(lifecycleMigration).toContain(
    "task.status in ('in_progress','paused','partial_complete','complete')",
  );
  expect(lifecycleMigration).toContain("task.completed_at,");
  expect(lifecycleMigration).toContain("and event.event_type = 'started'");
  expect(lifecycleMigration).toContain("with lifecycle_projection as (");
  expect(lifecycleMigration).toContain(") is distinct from row(");
  expect(
    lifecycleMigration.indexOf(
      "Existing queue rows already carried the intended assignee",
    ),
  ).toBeLessThan(
    lifecycleMigration.indexOf(
      "-- Historical completed rows were allowed to omit start metadata",
    ),
  );
  expect(lifecycleMigration.indexOf("update public.order_tasks task\nset\n  started_at = coalesce(")).toBeLessThan(
    lifecycleMigration.indexOf("validate constraint order_tasks_started_status_check"),
  );
});

test("fulfillment history is scoped by workspace permission and preserves actor/reason transitions", async () => {
  const gateway = createUnassignedWorkItemGateway();
  const listed = await gateway.listWorkItems({
    queueType: "dispensing",
    workspaceId,
  });
  expect(listed.ok).toBe(true);
  if (!listed.ok) return;
  const workItem = listed.workItems.find(
    (item) => item.status === "requested",
  );
  expect(workItem).toBeDefined();
  if (!workItem) return;

  const claimed = await gateway.updateWorkItem({
    action: "claim", actorUserId: "user-tech", workItemId: workItem.id, workspaceId,
    commandId: "00000000-0000-4000-8000-000000000050",
    expectedRevision: workItem.rowRevision,
  });
  expect(claimed.ok).toBe(true);
  if (!claimed.ok) return;
  const claimedItem = claimed.workItems.find(item => item.id === workItem.id)!;

  const action =
    workItem.status === "requested"
      ? "start"
      : workItem.status === "in_progress"
        ? "return"
        : workItem.status === "paused"
          ? "resume"
          : "start";
  const updated = await gateway.updateWorkItem({
    action,
    actorUserId: "user-tech",
    commandId: "00000000-0000-4000-8000-000000000051",
    expectedRevision: claimedItem.rowRevision,
    reason: "history contract verification",
    workItemId: workItem.id,
    workspaceId,
  });
  expect(updated.ok).toBe(true);
  const nextStatus = action === "return" ? "returned" : "in_progress";

  const unauthenticated = await readFulfillmentWorkItemHistory({
    actorUserId: null,
    gateway,
    workItemId: workItem.id,
    workspaceId,
  });
  expect(unauthenticated).toMatchObject({
    ok: false,
    status: 401,
    denialReason: "unauthenticated",
  });

  const denied = await readFulfillmentWorkItemHistory({
    actorUserId: "user-front-desk",
    gateway,
    workItemId: workItem.id,
    workspaceId,
  });
  expect(denied).toMatchObject({
    ok: false,
    status: 403,
    denialReason: "permission_missing",
  });

  const allowed = await readFulfillmentWorkItemHistory({
    actorUserId: "user-tech",
    gateway,
    workItemId: workItem.id,
    workspaceId,
  });
  expect(allowed).toMatchObject({
    ok: true,
    status: 200,
    enforcedBy: "fulfillment-work-item-history-persistence",
    history: {
      workItemId: workItem.id,
      orderId: workItem.orderId,
      workspaceId,
      events: expect.arrayContaining([
        expect.objectContaining({
          actorUserId: "user-tech",
          previousStatus: workItem.status,
          nextStatus,
          reason: "history contract verification",
          source: "order_event",
        }),
      ]),
    },
  });

  const crossWorkspace = await readFulfillmentWorkItemHistory({
    actorUserId: "user-tech",
    gateway,
    workItemId: workItem.id,
    workspaceId: "workspace-foreign",
  });
  expect(crossWorkspace).toMatchObject({
    ok: false,
    status: 409,
    denialReason: "work_item_unavailable",
  });
});

test("Supabase fulfillment history gateway validates and maps the dedicated RPC payload", async () => {
  const calls: Array<{ functionName: string; args: Record<string, unknown> }> =
    [];
  const gateway = createSupabaseFulfillmentWorkItemGateway({
    async rpc(functionName, args) {
      calls.push({ functionName, args });
      return {
        data: {
          workspaceId,
          workItemId: "00000000-0000-4000-8000-000000000901",
          orderId: "00000000-0000-4000-8000-000000000301",
          queueType: "dispensing",
          hasMore: false,
          nextCursor: null,
          events: [
            {
              id: "00000000-0000-4000-8000-000000000701",
              workItemId: "00000000-0000-4000-8000-000000000901",
              orderId: "00000000-0000-4000-8000-000000000301",
              previousStatus: "accepted",
              nextStatus: "in_progress",
              actorUserId: "00000000-0000-4000-8000-000000000003",
              reason: "조제 시작",
              createdAt: "2026-08-26T15:20:00.000Z",
              source: "order_event",
            },
          ],
        },
        error: null,
      };
    },
  });

  const result = await gateway.listWorkItemHistory({
    workspaceId,
    workItemId: "00000000-0000-4000-8000-000000000901",
  });

  expect(calls).toEqual([
    {
      functionName: "clair_list_fulfillment_work_item_history_v2",
      args: {
        p_before_created_at: null,
        p_before_event_id: null,
        p_limit: 50,
        p_workspace_id: workspaceId,
        p_work_item_id: "00000000-0000-4000-8000-000000000901",
      },
    },
  ]);
  expect(result).toMatchObject({
    ok: true,
    history: {
      queueType: "dispensing",
      events: [
        expect.objectContaining({
          previousStatus: "accepted",
          nextStatus: "in_progress",
          reason: "조제 시작",
        }),
      ],
    },
  });
});

test("fulfillment work item routes sync from chart orders, read by queue, and mutate lifecycle", async ({
  request,
}) => {
  const clientSessionId = "fulfillment-work-item-route-notification";
  const unauthenticated = await request.post(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/sync-from-orders`,
    { data: { encounterId, orderIds: [orderId] } },
  );
  expect(unauthenticated.status()).toBe(401);
  await expectJson(unauthenticated, {
    ok: false,
    denialReason: "unauthenticated",
  });

  const synced = await request.post(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/sync-from-orders`,
    {
      data: { encounterId, orderIds: [orderId] },
      headers: { "x-clair-demo-session-user-id": "user-vet" },
    },
  );
  expect(synced.status()).toBe(200);
  const syncedBody = (await synced.json()) as {
    ok: true;
    enforcedBy: string;
    workItems: Array<{
      id: string;
      orderId: string;
      queueType: string;
      rowRevision: number;
      sourceSnapshot: { orderDisplayName: string; patientName?: string };
      status: "cancelled" | "completed" | "in_progress" | "paused" | "requested" | "returned";
    }>;
  };
  expect(syncedBody.enforcedBy).toBe("fulfillment-work-item-persistence");
  expect(syncedBody.workItems).toEqual([
    expect.objectContaining({
      id: workItemId,
      orderId,
      queueType: "dispensing",
      sourceSnapshot: expect.objectContaining({
        orderDisplayName: "Maropitant 16mg T",
        patientName: "코코",
      }),
    }),
  ]);
  const syncedWorkItem = syncedBody.workItems[0];

  const readBack = await request.get(
    `/api/workspaces/${workspaceId}/fulfillment/work-items?queueType=dispensing&encounterId=${encounterId}`,
    { headers: { "x-clair-demo-session-user-id": "user-tech" } },
  );
  expect(readBack.status()).toBe(200);
  const readBody = (await readBack.json()) as {
    ok: true;
    summary: {
      encounterId?: string;
      queueType: string;
      statusCounts: Record<string, number>;
      totalCount: number;
      workspaceId: string;
    };
    workItems: Array<{ id: string; orderId: string }>;
  };
  expect(readBody.summary).toMatchObject({
    encounterId,
    queueType: "dispensing",
    totalCount: expect.any(Number),
    workspaceId,
  });
  expect(readBody.summary.totalCount).toBe(readBody.workItems.length);
  expect(readBody.summary.statusCounts).toEqual(
    expect.objectContaining({
      requested: expect.any(Number),
      paused: expect.any(Number),
      in_progress: expect.any(Number),
      completed: expect.any(Number),
      cancelled: expect.any(Number),
      returned: expect.any(Number),
    }),
  );
  expect(readBody.workItems).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: workItemId, orderId }),
    ]),
  );

  const unauthenticatedHistory = await request.get(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}/history`,
  );
  expect(unauthenticatedHistory.status()).toBe(401);

  const historyReadback = await request.get(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}/history`,
    { headers: { "x-clair-demo-session-user-id": "user-tech" } },
  );
  expect(historyReadback.status()).toBe(200);
  await expectJson(historyReadback, {
    ok: true,
    enforcedBy: "fulfillment-work-item-history-persistence",
    history: {
      workspaceId,
      workItemId,
      orderId,
      queueType: "dispensing",
      events: expect.arrayContaining([
        expect.objectContaining({
          nextStatus: "requested",
          source: "work_item_created",
        }),
      ]),
    },
  });

  if (syncedWorkItem?.status === "completed") {
    return;
  }

  const frontDeskDenied = await request.patch(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
    {
      data: transitionInput("assign", syncedWorkItem?.rowRevision ?? 1, {
        assignedToUserId: "user-front-desk",
      }),
      headers: { "x-clair-demo-session-user-id": "user-front-desk" },
    },
  );
  expect(frontDeskDenied.status()).toBe(403);
  await expectJson(frontDeskDenied, {
    ok: false,
    denialReason: "permission_missing",
  });

  let currentWorkItem = syncedWorkItem;
  if (!currentWorkItem || ["cancelled", "completed", "returned"].includes(currentWorkItem.status)) {
    return;
  }

  if (currentWorkItem.status === "requested") {
    const invalidCompletion = await request.patch(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
      {
        data: transitionInput("complete", currentWorkItem.rowRevision),
        headers: { "x-clair-demo-session-user-id": "user-tech" },
      },
    );
    expect(invalidCompletion.status()).toBe(403);
    await expectJson(invalidCompletion, {
      ok: false,
      denialReason: "permission_missing",
    });

    const assigned = await request.patch(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
      {
        data: transitionInput("claim", currentWorkItem.rowRevision),
        headers: { "x-clair-demo-session-user-id": "user-tech" },
      },
    );
    expect(assigned.status()).toBe(200);
    const assignedBody = (await assigned.json()) as {
      workItems: typeof syncedBody.workItems;
    };
    currentWorkItem = assignedBody.workItems.find((item) => item.id === workItemId)!;

    const notStartedCompletion = await request.patch(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
      {
        data: transitionInput("complete", currentWorkItem.rowRevision),
        headers: { "x-clair-demo-session-user-id": "user-tech" },
      },
    );
    expect(notStartedCompletion.status()).toBe(409);
    await expectJson(notStartedCompletion, { ok: false, denialReason: "invalid_transition" });

    const started = await request.patch(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
      {
        data: transitionInput("start", currentWorkItem.rowRevision),
        headers: { "x-clair-demo-session-user-id": "user-tech" },
      },
    );
    expect(started.status()).toBe(200);
    const startedBody = (await started.json()) as {
      workItems: typeof syncedBody.workItems;
    };
    currentWorkItem = startedBody.workItems.find((item) => item.id === workItemId)!;
  }

  if (currentWorkItem.status === "paused") {
    const resumed = await request.patch(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
      {
        data: transitionInput("resume", currentWorkItem.rowRevision),
        headers: { "x-clair-demo-session-user-id": "user-tech" },
      },
    );
    expect(resumed.status()).toBe(200);
    const resumedBody = (await resumed.json()) as {
      workItems: typeof syncedBody.workItems;
    };
    currentWorkItem = resumedBody.workItems.find((item) => item.id === workItemId)!;
  }

  expect(currentWorkItem.status).toBe("in_progress");

  const otherOwnerCompletion = await request.patch(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
    {
      data: transitionInput("complete", currentWorkItem.rowRevision),
      headers: { "x-clair-demo-session-user-id": "user-admin" },
    },
  );
  expect(otherOwnerCompletion.status()).toBe(403);
  await expectJson(otherOwnerCompletion, { ok: false, denialReason: "permission_missing" });

  const completed = await request.patch(
    `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
    {
      data: transitionInput("complete", currentWorkItem.rowRevision),
      headers: {
        "x-clair-demo-client-session-id": clientSessionId,
        "x-clair-demo-session-user-id": "user-tech",
      },
    },
  );
  expect(completed.status()).toBe(200);
  const completedBody = (await completed.json()) as {
    ok: true;
    downstreamSync?: {
      billingCandidateCount: number;
      lifecycleStatus?: string;
    };
    workItems: Array<{ completedAt?: string | null; status: string }>;
  };
  expect(completedBody.workItems[0]).toMatchObject({
    status: "completed",
  });
  expect(completedBody.workItems[0]?.completedAt).toEqual(expect.any(String));
  expect(completedBody.downstreamSync).toMatchObject({
    billingCandidateCount: 0,
    lifecycleStatus: "completed",
  });

  const lifecycleReadBack = await request.get(
    `/api/workspaces/${workspaceId}/chart/order-lifecycle?encounterId=${encounterId}`,
    { headers: { "x-clair-demo-session-user-id": "user-tech" } },
  );
  expect(lifecycleReadBack.status()).toBe(200);
  const lifecycleReadBody = (await lifecycleReadBack.json()) as {
    ok: true;
    lifecycles: Array<{ orderId: string; status: string }>;
  };
  expect(
    lifecycleReadBody.lifecycles.find((row) => row.orderId === orderId)?.status,
  ).toBe("completed");

  const candidateReadBack = await request.get(
    `/api/workspaces/${workspaceId}/billing/invoice-candidates?encounterId=${encounterId}`,
    { headers: { "x-clair-demo-session-user-id": "user-tech" } },
  );
  expect(candidateReadBack.status()).toBe(200);
  const candidateReadBody = (await candidateReadBack.json()) as {
    ok: true;
    candidates: Array<{ orderId: string }>;
  };
  expect(
    candidateReadBody.candidates.some(
      (candidate) => candidate.orderId === orderId,
    ),
  ).toBe(true); // Pre-existing mock candidate remains untouched.

  const notifications = await request.get(
    `/api/workspaces/${workspaceId}/notifications?filter=all&limit=50`,
    {
      headers: {
        "x-clair-demo-client-session-id": clientSessionId,
        "x-clair-demo-session-user-id": "user-front-desk",
      },
    },
  );
  expect(notifications.status()).toBe(200);
  const notificationBody = (await notifications.json()) as {
    ok: true;
    notifications: Array<{
      badgeCount: boolean;
      eventKey: string;
      sourceEntityId: string | null;
      sourceRoute: string | null;
    }>;
  };
  expect(notificationBody.notifications).toEqual(
    expect.not.arrayContaining([
      expect.objectContaining({
        badgeCount: false,
        eventKey: "billing_waiting_ready",
        sourceEntityId: `billcand-${orderId}`,
        sourceRoute: `/w/${workspaceId}/billing?modulePanel=open&encounterId=${encounterId}`,
      }),
    ]),
  );
});

test("fulfillment core enforces chart sync permission and workspace encounter scope", async () => {
  const frontDeskDenied = await syncFulfillmentWorkItemsFromOrders({
    actorUserId: "user-front-desk",
    workspaceId,
    input: { encounterId, orderIds: [orderId] },
  });
  expect(frontDeskDenied).toMatchObject({
    ok: false,
    status: 403,
    denialReason: "permission_missing",
  });

  const crossWorkspaceDenied = await syncFulfillmentWorkItemsFromOrders({
    actorUserId: "user-vet",
    workspaceId: "other-workspace",
    input: { encounterId, orderIds: [orderId] },
    permissionAdapter: createMockWorkspacePermissionAdapter({
      users: [{ id: "user-vet", status: "active" }],
      memberships: [
        {
          id: "membership-vet-other",
          workspaceId: "other-workspace",
          userId: "user-vet",
          roles: ["vet"],
          status: "active",
        },
      ],
    }),
  });
  expect(crossWorkspaceDenied).toMatchObject({
    ok: false,
    status: 409,
    denialReason: "encounter_unavailable",
  });
});

test("phase-1 treatment fulfillment intentionally shares dispensing permissions", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(
    undefined,
    () => "2026-05-27T04:00:00.000Z",
  );
  const treatmentEncounterId = "encounter-kong-260501";
  const treatmentOrderId = "order-kong-fluid";
  const permissionAdapter = createMockWorkspacePermissionAdapter({
    users: [{ id: "user-dispensing-only", status: "active" }],
    memberships: [
      {
        id: "membership-dispensing-only",
        workspaceId,
        userId: "user-dispensing-only",
        roles: ["technician"],
        status: "active",
      },
    ],
    permissionPolicies: [
      {
        workspaceId,
        role: "technician",
        permissionIds: ["dispensing:view", "dispensing:complete"] as never,
      },
    ],
  });

  const read = await readFulfillmentWorkItems({
    actorUserId: "user-dispensing-only",
    filters: { queueType: "treatment", encounterId: treatmentEncounterId },
    gateway,
    permissionAdapter,
    workspaceId,
  });
  expect(read).toMatchObject({
    ok: true,
    status: 200,
    workItems: [expect.objectContaining({ queueType: "treatment" })],
  });

  const accepted = await updateFulfillmentWorkItem({
    actorUserId: "user-dispensing-only",
    gateway,
    input: transitionInput("claim", 1),
    loadPermissionAdapter: async () => permissionAdapter,
    workItemId: `fulfill-${treatmentOrderId}`,
    workspaceId,
  });
  expect(accepted).toMatchObject({
    ok: true,
    status: 200,
    workItems: [
      expect.objectContaining({
        assignedToUserId: "user-dispensing-only",
        queueType: "treatment",
        status: "requested",
      }),
    ],
  });
});

/** The caller's permissions plus a gateway that records which queues the item lookup reads. */
function createTreatmentUpdate(permissionIds: string[], displayName?: string) {
  const gateway = createMockFulfillmentWorkItemGateway(undefined, () => "2026-05-27T04:00:00.000Z");
  const lookedUp: string[] = [];
  const recording = {
    ...gateway,
    listWorkItems: (input: Parameters<typeof gateway.listWorkItems>[0]) => {
      lookedUp.push(input.queueType);
      return gateway.listWorkItems(input);
    },
  };
  const permissionAdapter = createMockWorkspacePermissionAdapter({
    users: [{ id: "user-treatment", status: "active", ...(displayName ? { displayName } : {}) }],
    memberships: [{ id: "membership-treatment", workspaceId, userId: "user-treatment", roles: ["technician"], status: "active" }],
    permissionPolicies: [{ workspaceId, role: "technician", permissionIds: permissionIds as never }],
  });
  const update = (input: FulfillmentWorkItemUpdateInput) => updateFulfillmentWorkItem({
    actorUserId: "user-treatment", gateway: recording, input,
    loadPermissionAdapter: async () => permissionAdapter,
    workItemId: "fulfill-order-kong-fluid", workspaceId,
  });
  return { lookedUp, update };
}

test("the caller's queue only orders the item lookup and never widens access", async () => {
  const allowed = ["dispensing:view", "dispensing:complete"];
  const lookups: [string | undefined, string[]][] = [
    ["treatment", ["treatment"]],
    ["imaging", ["imaging", "lab", "dispensing", "treatment"]],
    ["unknown", ["lab", "imaging", "dispensing", "treatment"]],
    [undefined, ["lab", "imaging", "dispensing", "treatment"]],
  ];
  for (const [queueType, expected] of lookups) {
    resetMockFulfillmentWorkItemState();
    const { lookedUp, update } = createTreatmentUpdate(allowed);
    expect(await update(transitionInput("claim", 1, { queueType }))).toMatchObject({ ok: true });
    expect(lookedUp).toEqual(expected);
  }

  // Lab rights do not reach a treatment order, whatever queue the caller names.
  for (const queueType of ["lab", "treatment"]) {
    resetMockFulfillmentWorkItemState();
    const { update } = createTreatmentUpdate(["lab:view", "lab:complete"]);
    expect(await update(transitionInput("claim", 1, { queueType }))).toMatchObject({ ok: false, status: 403 });
  }
});

test("a saved status change says who the assignee is and whether the caller manages it", async () => {
  const { update } = createTreatmentUpdate(["dispensing:view", "dispensing:complete"], "합성 담당자");
  expect(await update(transitionInput("claim", 1))).toMatchObject({
    ok: true, workItems: [{ assignedToUserId: "user-treatment", assignedToDisplayName: "합성 담당자", canManage: true }],
  });

  resetMockFulfillmentWorkItemState();
  const unnamed = await createTreatmentUpdate(["dispensing:view", "dispensing:complete"]).update(transitionInput("claim", 1));
  expect(unnamed).toMatchObject({ ok: true, workItems: [{ canManage: true }] });
  if (unnamed.ok) expect(unnamed.workItems[0].assignedToDisplayName).toBeUndefined();

  // Work handed to someone else is no longer the caller's, and that name is not the caller's to know.
  const handedOver = createTreatmentUpdate(["dispensing:view", "dispensing:complete"], "합성 담당자");
  resetMockFulfillmentWorkItemState();
  await handedOver.update(transitionInput("claim", 1));
  await handedOver.update(transitionInput("start", 2));
  const handoff = await handedOver.update(transitionInput("handoff", 3, { assignedToUserId: "user-tech", reason: "합성 인계" }));
  expect(handoff).toMatchObject({ ok: true, workItems: [{ assignedToUserId: "user-tech", canManage: false }] });
  if (handoff.ok) expect(handoff.workItems[0].assignedToDisplayName).toBeUndefined();
});

test("a failed permission read stops the status change before anything is written", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(undefined, () => "2026-05-27T04:00:00.000Z");
  let writes = 0;
  await expect(updateFulfillmentWorkItem({
    actorUserId: "user-treatment",
    gateway: { ...gateway, updateWorkItem: (input) => { writes += 1; return gateway.updateWorkItem(input); } },
    input: transitionInput("claim", 1, { queueType: "treatment" }),
    loadPermissionAdapter: async () => { throw new Error("permission read failed"); },
    workItemId: "fulfill-order-kong-fluid", workspaceId,
  })).rejects.toThrow("permission read failed");
  expect(writes).toBe(0);
});

test("fulfillment read filters work items by selected operating date", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(
    undefined,
    () => "2026-06-25T01:00:00.000Z",
  );
  await syncFulfillmentWorkItemsFromOrders({
    actorUserId: "user-vet",
    gateway,
    input: { encounterId, orderIds: [orderId] },
    workspaceId,
  });

  const selectedDate = await readFulfillmentWorkItems({
    actorUserId: "user-tech",
    filters: { date: "2026-05-01", queueType: "dispensing" },
    gateway,
    workspaceId,
  });
  const otherDate = await readFulfillmentWorkItems({
    actorUserId: "user-tech",
    filters: { date: "2026-06-25", queueType: "dispensing" },
    gateway,
    workspaceId,
  });

  expect(selectedDate).toMatchObject({ ok: true });
  expect(selectedDate.ok ? selectedDate.summary : null).toMatchObject({
    date: "2026-05-01",
    queueType: "dispensing",
    totalCount: selectedDate.ok ? selectedDate.workItems.length : 0,
    workspaceId,
  });
  expect(selectedDate.ok ? selectedDate.workItems : []).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: workItemId })]),
  );
  expect(otherDate).toMatchObject({
    ok: true,
    summary: {
      date: "2026-06-25",
      queueType: "dispensing",
      statusCounts: {
        paused: 0,
        cancelled: 0,
        completed: 0,
        in_progress: 0,
        requested: 0,
        returned: 0,
      },
      totalCount: 0,
      workspaceId,
    },
    workItems: [],
  });
});

test("patient history read returns only the requested patient's work items", async () => {
  const gateway = createMockFulfillmentWorkItemGateway();
  await syncFulfillmentWorkItemsFromOrders({
    actorUserId: "user-vet",
    gateway,
    input: { encounterId, orderIds: [orderId] },
    workspaceId,
  });
  const listed = await gateway.listWorkItems({ queueType: "dispensing", workspaceId });
  expect(listed.ok).toBe(true);
  if (!listed.ok) return;
  const patientId = listed.workItems.find((item) => item.patientId)?.patientId;
  expect(patientId).toBeTruthy();
  if (!patientId) return;

  const result = await readFulfillmentWorkItems({
    actorUserId: "user-tech",
    filters: { patientId, queueType: "dispensing" },
    gateway,
    workspaceId,
  });
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.workItems.length).toBeGreaterThan(0);
  expect(result.workItems.every((item) => item.patientId === patientId)).toBe(true);
  expect(result.summary.totalCount).toBe(result.workItems.length);

  const absent = await readFulfillmentWorkItems({
    actorUserId: "user-tech",
    filters: { patientId: "another-patient", queueType: "dispensing" },
    gateway,
    workspaceId,
  });
  expect(absent).toMatchObject({ ok: true, workItems: [], summary: { totalCount: 0 } });
});

test("fulfillment read rejects invalid selected operating dates", async () => {
  const result = await readFulfillmentWorkItems({
    actorUserId: "user-tech",
    filters: { date: "2026-6-25", queueType: "dispensing" },
    workspaceId,
  });

  expect(result).toMatchObject({
    ok: false,
    status: 400,
    error: "invalid_input",
    fieldErrors: { date: "invalid_date" },
  });
});

test("fulfillment mock gateway routes catalog snapshots idempotently to downstream queues", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(
    undefined,
    () => "2026-05-26T13:10:00.000Z",
  );
  const catalogOrderId = "catalog-order-den-287-cbc";
  const snapshot = {
    billingName: "CBC 검사",
    billingReflectionEnabled: true,
    destinationModule: "lab",
    inHospitalOrderName: "CBC",
    internalInstruction: "채혈 후 검사실로 전달",
    lineTotalSnapshot: 35000,
    orderId: catalogOrderId,
    priceKrw: 35000,
    quantity: 1,
    sourcePresetId: "std-ord-lab-cbc",
    standardOrderName: "CBC 검사",
    taskRequired: true,
  };

  const first = await gateway.syncFromOrders({
    actorUserId: "user-vet",
    encounterId,
    orderIds: [catalogOrderId],
    orderSnapshots: [snapshot],
    workspaceId,
  });
  const second = await gateway.syncFromOrders({
    actorUserId: "user-vet",
    encounterId,
    orderIds: [catalogOrderId],
    orderSnapshots: [snapshot],
    workspaceId,
  });

  expect(first).toMatchObject({
    ok: true,
    workItems: [
      {
        id: `fulfill-${catalogOrderId}`,
        orderId: catalogOrderId,
        queueType: "lab",
        sourceSnapshot: {
          billingReflectionEnabled: true,
          instruction: "채혈 후 검사실로 전달",
          orderDisplayName: "CBC",
          serviceItemId: "std-ord-lab-cbc",
          detail: {
            billingName: "CBC 검사",
            destinationModule: "lab",
            lineTotalSnapshot: 35000,
            quantity: 1,
            standardOrderName: "CBC 검사",
            unitPriceSnapshot: 35000,
          },
        },
        status: "requested",
      },
    ],
  });
  expect(second).toMatchObject(first);

  const chartOnly = await gateway.syncFromOrders({
    actorUserId: "user-vet",
    encounterId,
    orderIds: ["catalog-order-den-287-chart-only"],
    orderSnapshots: [
      {
        ...snapshot,
        destinationModule: "chart_only",
        orderId: "catalog-order-den-287-chart-only",
      },
    ],
    workspaceId,
  });
  expect(chartOnly).toMatchObject({ ok: true, workItems: [] });
});

test("B3 fulfillment creates work only for selected atomic children and keeps the frozen snapshot", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(
    undefined,
    () => "2026-08-20T05:10:00.000Z",
  );
  const parentId = "b3-fulfillment-parent";
  const childId = "b3-fulfillment-child";
  const result = await gateway.syncFromOrders({
    actorUserId: "user-vet",
    encounterId,
    orderIds: [parentId, childId],
    orderSnapshots: [
      {
        orderId: parentId,
        rowType: "set",
        billingReflectionEnabled: true,
        destinationModule: "treatment",
        taskRequired: true,
        inHospitalOrderName: "Caller parent must not become work",
      },
      {
        orderId: childId,
        rowType: "set_child",
        billingReflectionEnabled: true,
        destinationModule: "treatment",
        taskRequired: true,
        inHospitalOrderName: "Caller child must not replace frozen name",
        appliedSnapshot: {
          rowType: "set_child",
          effectiveDisplayName: "Frozen atomic child",
          effectiveBillingName: "Frozen atomic child billing",
          destinationModule: "treatment",
          billingReflectionEnabled: true,
          categoryGroup: "treatment",
          quantity: 1,
          priceKrw: 3200,
        },
      },
    ],
    workspaceId,
  });

  expect(result).toMatchObject({
    ok: true,
    workItems: [
      {
        orderId: childId,
        sourceSnapshot: {
          orderDisplayName: "Frozen atomic child",
          detail: { unitPriceSnapshot: 3200 },
        },
      },
    ],
  });
});

test("dispensing fulfillment preserves approved and service-review server-frozen lineages", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(
    undefined,
    () => "2026-08-26T06:20:00.000Z",
  );
  const approvedLineage = {
    schemaVersion: 1 as const,
    sourceDispensingProfileId: "01740000-0000-4000-8000-000000000001",
    sourceDispensingProfileRevision: 1,
    sourceMedicationProductId: "01730000-0000-4000-8000-000000000001",
    sourceMedicationProductRevision: 1,
    sourceClinicalReviewId: "01750000-0000-4000-8000-000000000001",
    sourceEvidenceFingerprint: "a".repeat(64),
    clinicalUseAllowed: true,
    dispensingProfileSnapshot: {
      dosageForm: "Tablet",
      routes: ["oral"],
      strengthSnapshot: [{ numeratorValue: 25, numeratorUnit: "mg" }],
      targetSpecies: ["dog"],
    },
    dispensingProfileSnapshotSha256: "b".repeat(64),
  };
  const serviceReviewLineage = {
    ...approvedLineage,
    sourceClinicalReviewId: null,
    clinicalUseAllowed: false,
    serviceReviewOnly: true as const,
    serviceReviewReleaseId: "78a57bf0-10a8-47db-9ae1-8a8cff79b2c4",
  };
  const result = await gateway.syncFromOrders({
    actorUserId: "user-vet",
    encounterId,
    orderIds: [
      "pr017-approved-dispensing-order",
      "pr017-service-review-dispensing-order",
    ],
    orderSnapshots: [
      {
        orderId: "pr017-approved-dispensing-order",
        billingReflectionEnabled: true,
        destinationModule: "dispensing",
        taskRequired: true,
        inHospitalOrderName: "PR-017 reviewed medicine",
        appliedSnapshot: {
          billingReflectionEnabled: true,
          destinationModule: "dispensing",
          dispensingLineage: approvedLineage,
          effectiveDisplayName: "PR-017 reviewed medicine",
          rowType: "individual",
          taskRequired: true,
        },
      },
      {
        orderId: "pr017-service-review-dispensing-order",
        billingReflectionEnabled: true,
        destinationModule: "dispensing",
        taskRequired: true,
        inHospitalOrderName: "PR-017 service-review medicine",
        appliedSnapshot: {
          billingReflectionEnabled: true,
          destinationModule: "dispensing",
          dispensingLineage: serviceReviewLineage,
          effectiveDisplayName: "PR-017 service-review medicine",
          rowType: "individual",
          taskRequired: true,
        },
      },
    ],
    workspaceId,
  });

  expect(result).toMatchObject({
    ok: true,
    workItems: [
      {
        orderId: "pr017-approved-dispensing-order",
        queueType: "dispensing",
        sourceSnapshot: { dispensingLineage: approvedLineage },
      },
      {
        orderId: "pr017-service-review-dispensing-order",
        queueType: "dispensing",
        sourceSnapshot: { dispensingLineage: serviceReviewLineage },
      },
    ],
  });
});

test("fulfillment core blocks terminal-state transitions", async () => {
  const gateway = createMockFulfillmentWorkItemGateway(
    undefined,
    () => "2026-05-23T09:44:00.000Z",
  );
  await syncFulfillmentWorkItemsFromOrders({
    actorUserId: "user-vet",
    workspaceId,
    input: { encounterId, orderIds: [orderId] },
    gateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("claim", 1),
    gateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("start", 2),
    gateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("complete", 3),
    gateway,
  });

  const reopenDenied = await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("return", 4, { reason: "terminal guard" }),
    gateway,
  });
  expect(reopenDenied).toMatchObject({
    ok: false,
    status: 409,
    denialReason: "invalid_transition",
  });
});

test("dispensing completion updates lifecycle and waits for explicit billing request", async () => {
  const timestamp = () => "2026-05-23T10:40:00.000Z";
  const gateway = createMockFulfillmentWorkItemGateway(undefined, timestamp);
  const lifecycleGateway = createMockChartOrderLifecycleGateway(
    undefined,
    timestamp,
  );
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    undefined,
    timestamp,
  );

  await syncFulfillmentWorkItemsFromOrders({
    actorUserId: "user-vet",
    workspaceId,
    input: { encounterId, orderIds: [orderId] },
    gateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("claim", 1),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("start", 2),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });

  const completed = await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("complete", 3),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
    auditNow: timestamp,
  });

  expect(completed).toMatchObject({
    ok: true,
    downstreamSync: {
      auditEventCount: 1,
      billingCandidateCount: 0,
      billingSkippedReason: "explicit_billing_request_required",
      lifecycleStatus: "completed",
    },
  });

  const lifecycles = await lifecycleGateway.readOrderLifecycles({
    encounterId,
    workspaceId,
  });
  expect(lifecycles).toMatchObject({ ok: true });
  expect(
    lifecycles.ok
      ? lifecycles.lifecycles.find((row) => row.orderId === orderId)?.status
      : null,
  ).toBe("completed");

  const candidates = await invoiceCandidateGateway.listInvoiceCandidates({
    encounterId,
    workspaceId,
  });
  expect(candidates).toMatchObject({ ok: true });
  expect(
    candidates.ok
      ? candidates.candidates.find((candidate) => candidate.orderId === orderId)
      : null,
  ).toMatchObject({ syncedAt: "1970-01-01T00:00:00.000Z" });
});

test("dispensing completion does not emit billing-ready notifications", async () => {
  const timestamp = () => "2026-05-26T14:40:00.000Z";
  const gateway = createMockFulfillmentWorkItemGateway(undefined, timestamp);
  const lifecycleGateway = createMockChartOrderLifecycleGateway(
    undefined,
    timestamp,
  );
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    undefined,
    timestamp,
  );
  const notificationEventStore = createDemoLiveNotificationEventStore();
  const notificationStateStore = createDemoLiveNotificationStateStore();

  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("claim", 1),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("start", 2),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });

  const completed = await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("complete", 3),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
    notificationEventStore,
    notificationStateStore,
    emitBillingReadyNotifications: true,
  });

  expect(completed).toMatchObject({
    ok: true,
    downstreamSync: {
      billingCandidateCount: 0,
      billingSkippedReason: "explicit_billing_request_required",
      billingReadyNotificationCount: 0,
    },
  });

  const frontDeskFeed = await readLiveNotifications({
    actorUserId: "user-front-desk",
    eventStore: notificationEventStore,
    filter: "all",
    notifications: [],
    stateStore: notificationStateStore,
    workspaceId,
  });

  expect(frontDeskFeed).toMatchObject({ ok: true, counts: { badge: 0, unread: 0 }, notifications: [] });

  const techFeed = await readLiveNotifications({
    actorUserId: "user-tech",
    eventStore: notificationEventStore,
    filter: "all",
    notifications: [],
    stateStore: notificationStateStore,
    workspaceId,
  });

  expect(techFeed).toMatchObject({
    ok: true,
    notifications: [],
  });
});

test("dispensing completion does not persist a billing-ready event", async () => {
  const timestamp = () => "2026-05-26T14:40:00.000Z";
  const gateway = createMockFulfillmentWorkItemGateway(undefined, timestamp);
  const lifecycleGateway = createMockChartOrderLifecycleGateway(
    undefined,
    timestamp,
  );
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    undefined,
    timestamp,
  );
  const persistedEvents: Array<
    Parameters<NotificationPersistenceGateway["emitNotificationEvent"]>[0]
  > = [];
  const notificationPersistenceGateway =
    createRecordingNotificationPersistenceGateway(persistedEvents);

  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("claim", 1),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("start", 2),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });

  const completed = await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("complete", 3),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
    notificationEventScopeId: null,
    notificationPersistenceGateway,
    emitBillingReadyNotifications: true,
  });

  expect(completed).toMatchObject({
    ok: true,
    downstreamSync: {
      billingCandidateCount: 0,
      billingSkippedReason: "explicit_billing_request_required",
      billingReadyNotificationCount: 0,
    },
  });
  expect(persistedEvents).toEqual([]);
});

test("dispensing completion is independent of the billing notification gateway", async () => {
  const timestamp = () => "2026-05-26T14:40:00.000Z";
  const gateway = createMockFulfillmentWorkItemGateway(undefined, timestamp);
  const lifecycleGateway = createMockChartOrderLifecycleGateway(
    undefined,
    timestamp,
  );
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    undefined,
    timestamp,
  );

  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("claim", 1),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });
  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("start", 2),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
  });

  const completed = await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    workspaceId,
    workItemId,
    input: transitionInput("complete", 3),
    gateway,
    lifecycleGateway,
    invoiceCandidateGateway,
    notificationPersistenceGateway:
      createThrowingNotificationPersistenceGateway(),
    emitBillingReadyNotifications: true,
  });

  expect(completed).toMatchObject({
    ok: true,
    downstreamSync: {
      billingCandidateCount: 0,
      billingSkippedReason: "explicit_billing_request_required",
      billingReadyNotificationCount: 0,
      lifecycleStatus: "completed",
    },
  });

  const candidates = await invoiceCandidateGateway.listInvoiceCandidates({
    encounterId,
    workspaceId,
  });
  expect(candidates).toMatchObject({
    ok: true,
    candidates: expect.arrayContaining([expect.objectContaining({ orderId, syncedAt: "1970-01-01T00:00:00.000Z" })]),
  });
});

test("fulfillment completion holds lab and imaging billing until vet review", async () => {
  const timestamp = () => "2026-05-26T14:40:00.000Z";
  const gateway = createUnassignedWorkItemGateway(timestamp);
  const lifecycleGateway = createMockChartOrderLifecycleGateway(
    undefined,
    timestamp,
  );
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    undefined,
    timestamp,
  );
  const notificationEventStore = createDemoLiveNotificationEventStore();
  const notificationStateStore = createDemoLiveNotificationStateStore();
  const auditGateway = createMockLiveAuditAppendGateway();
  const labOrderId = "order-kong-cbc";

  for (const [action, revision] of [["claim", 1], ["start", 2]] as const) {
    const prepared = await updateFulfillmentWorkItem({
      actorUserId: "user-tech", gateway, workspaceId,
      workItemId: `fulfill-${labOrderId}`,
      input: transitionInput(action, revision),
    });
    expect(prepared, JSON.stringify(prepared)).toMatchObject({ ok: true, status: 200 });
  }

  const completed = await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    gateway,
    input: transitionInput("complete", 3),
    invoiceCandidateGateway,
    lifecycleGateway,
    workItemId: `fulfill-${labOrderId}`,
    workspaceId,
  });

  expect(completed).toMatchObject({
    ok: true,
    downstreamSync: {
      billingCandidateCount: 0,
      billingSkippedReason: "vet_review_required",
      lifecycleStatus: "completed",
    },
  });

  const reviewed = await syncVetReviewedBillingCandidates({
    actorUserId: "user-vet",
    auditGateway,
    auditNow: timestamp,
    auditRequestId: "req-vet-review-billing",
    emitBillingReadyNotifications: true,
    gateway,
    input: {
      encounterId: "encounter-kong-260501",
      orderIds: [labOrderId],
    },
    invoiceCandidateGateway,
    notificationEventStore,
    notificationStateStore,
    workspaceId,
  });
  expect(reviewed).toMatchObject({
    ok: true,
    auditEventCount: 1,
    billingCandidates: [expect.objectContaining({ orderId: labOrderId })],
    enforcedBy: "fulfillment-vet-review-billing-gate",
    emittedNotifications: { billingWaitingReady: 1 },
    reviewedWorkItems: [expect.objectContaining({ orderId: labOrderId })],
    status: 200,
  });
  expect(auditGateway.events).toEqual([
    expect.objectContaining({
      actorUserId: "user-vet",
      encounterId: "encounter-kong-260501",
      eventType: "billing.invoice_candidate_generated",
      requestId: "req-vet-review-billing",
      targetType: "invoice",
      metadata: expect.objectContaining({
        source: "fulfillment-vet-review-billing-gate",
        workItemId: `fulfill-${labOrderId}`,
      }),
    }),
  ]);

  const frontDeskFeed = await readLiveNotifications({
    actorUserId: "user-front-desk",
    eventStore: notificationEventStore,
    filter: "all",
    notifications: [],
    stateStore: notificationStateStore,
    workspaceId,
  });
  expect(frontDeskFeed).toMatchObject({
    ok: true,
    notifications: [
      expect.objectContaining({
        badgeCount: false,
        dedupeKey: `encounter-kong-260501-${labOrderId}-billing_waiting_ready`,
        eventKey: "billing_waiting_ready",
        sourceEntityId: `billcand-${labOrderId}`,
        sourceRoute: `/w/${workspaceId}/billing?modulePanel=open&encounterId=encounter-kong-260501`,
      }),
    ],
  });

  const directSync = await invoiceCandidateGateway.syncInvoiceCandidates({
    actorUserId: "user-tech",
    encounterId: "encounter-kong-260501",
    orderIds: [labOrderId],
    workspaceId,
  });
  expect(directSync).toMatchObject({
    ok: true,
    candidates: [expect.objectContaining({ orderId: labOrderId })],
  });

  const invalidReview = await syncVetReviewedBillingCandidates({
    actorUserId: "user-vet",
    gateway,
    input: {
      encounterId: "encounter-kong-260501",
      orderIds: ["order-kong-maropitant"],
    },
    invoiceCandidateGateway,
    workspaceId,
  });
  expect(invalidReview).toMatchObject({
    ok: false,
    denialReason: "invalid_review_gate",
    status: 409,
  });
});

test("vet-reviewed billing sync persists billing-ready notification through the DB gateway", async () => {
  const timestamp = () => "2026-05-26T14:40:00.000Z";
  const dataset = createUnassignedWorkItemDataset("-notification");
  const gateway = createMockFulfillmentWorkItemGateway(dataset, timestamp);
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    dataset,
    timestamp,
  );
  const auditGateway = createMockLiveAuditAppendGateway();
  const persistedEvents: Array<
    Parameters<NotificationPersistenceGateway["emitNotificationEvent"]>[0]
  > = [];
  const notificationPersistenceGateway =
    createRecordingNotificationPersistenceGateway(persistedEvents);
  const labOrderId = "order-kong-cbc";

  for (const [action, revision] of [["claim", 1], ["start", 2]] as const) {
    const prepared = await updateFulfillmentWorkItem({
      actorUserId: "user-tech", gateway, workspaceId,
      lifecycleGateway: createMockChartOrderLifecycleGateway(dataset, timestamp),
      workItemId: `fulfill-${labOrderId}`,
      input: transitionInput(action, revision),
    });
    expect(prepared, JSON.stringify(prepared)).toMatchObject({ ok: true, status: 200 });
  }

  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    gateway,
    input: transitionInput("complete", 3),
    invoiceCandidateGateway,
    lifecycleGateway: createMockChartOrderLifecycleGateway(
      dataset,
      timestamp,
    ),
    workItemId: `fulfill-${labOrderId}`,
    workspaceId,
  });

  const reviewed = await syncVetReviewedBillingCandidates({
    actorUserId: "user-vet",
    auditGateway,
    auditNow: timestamp,
    auditRequestId: "req-vet-review-billing-persisted",
    emitBillingReadyNotifications: true,
    gateway,
    input: {
      encounterId: "encounter-kong-260501-notification",
      orderIds: [labOrderId],
    },
    invoiceCandidateGateway,
    notificationEventScopeId: null,
    notificationPersistenceGateway,
    workspaceId,
  });

  expect(reviewed).toMatchObject({
    ok: true,
    emittedNotifications: { billingWaitingReady: 1 },
  });
  expect(persistedEvents).toEqual([
    expect.objectContaining({
      actorUserId: "user-vet",
      badgeCount: false,
      dedupeKey: `encounter-kong-260501-notification-${labOrderId}-billing_waiting_ready`,
      eventKey: "billing_waiting_ready",
      eventScopeId: null,
      source: expect.objectContaining({
        entity_id: `billcand-${labOrderId}`,
        kind: "billing_candidate",
        route: `/w/${workspaceId}/billing?modulePanel=open&encounterId=encounter-kong-260501-notification`,
      }),
      workspaceId,
    }),
  ]);
});

test("vet-reviewed billing sync preserves candidate owner denial as 403", async () => {
  const seedGateway = createMockFulfillmentWorkItemGateway();
  const labOrderId = "order-kong-cbc";
  const gateway = {
    async listWorkItems(input: Parameters<typeof seedGateway.listWorkItems>[0]) {
      const result = await seedGateway.listWorkItems(input);
      if (!result.ok) return result;
      return { ...result, workItems: result.workItems.map(item => ({ ...item, status: "completed" as const })) };
    },
  };
  const result = await syncVetReviewedBillingCandidates({
    actorUserId: "user-vet", gateway, workspaceId,
    input: { encounterId: "encounter-kong-260501", orderIds: [labOrderId] },
    invoiceCandidateGateway: {
      async syncInvoiceCandidates() {
        return { ok: false, status: 403, denialReason: "permission_missing" };
      },
    },
  });
  expect(result).toEqual({ ok: false, status: 403, denialReason: "permission_missing" });
});

test("vet-reviewed billing sync keeps audit and candidate success when DB notification persistence rejects", async () => {
  const timestamp = () => "2026-05-26T14:40:00.000Z";
  const dataset = createUnassignedWorkItemDataset("-notification-failure");
  const gateway = createMockFulfillmentWorkItemGateway(dataset, timestamp);
  const invoiceCandidateGateway = createMockInvoiceCandidateSyncGateway(
    dataset,
    timestamp,
  );
  const auditGateway = createMockLiveAuditAppendGateway();
  const labOrderId = "order-kong-cbc";

  for (const [action, revision] of [["claim", 1], ["start", 2]] as const) {
    const prepared = await updateFulfillmentWorkItem({
      actorUserId: "user-tech", gateway, workspaceId,
      lifecycleGateway: createMockChartOrderLifecycleGateway(dataset, timestamp),
      workItemId: `fulfill-${labOrderId}`,
      input: transitionInput(action, revision),
    });
    expect(prepared, JSON.stringify(prepared)).toMatchObject({ ok: true, status: 200 });
  }

  await updateFulfillmentWorkItem({
    actorUserId: "user-tech",
    gateway,
    input: transitionInput("complete", 3),
    invoiceCandidateGateway,
    lifecycleGateway: createMockChartOrderLifecycleGateway(
      dataset,
      timestamp,
    ),
    workItemId: `fulfill-${labOrderId}`,
    workspaceId,
  });

  const reviewed = await syncVetReviewedBillingCandidates({
    actorUserId: "user-vet",
    auditGateway,
    auditNow: timestamp,
    auditRequestId: "req-vet-review-billing-persisted-failure",
    emitBillingReadyNotifications: true,
    gateway,
    input: {
      encounterId: "encounter-kong-260501-notification-failure",
      orderIds: [labOrderId],
    },
    invoiceCandidateGateway,
    notificationPersistenceGateway:
      createThrowingNotificationPersistenceGateway(),
    workspaceId,
  });

  expect(reviewed).toMatchObject({
    ok: true,
    auditEventCount: 1,
    billingCandidates: [expect.objectContaining({ orderId: labOrderId })],
    emittedNotifications: { billingWaitingReady: 0 },
  });
  expect(auditGateway.events).toEqual([
    expect.objectContaining({
      actorUserId: "user-vet",
      eventType: "billing.invoice_candidate_generated",
      requestId: "req-vet-review-billing-persisted-failure",
    }),
  ]);
});

test("fulfillment Supabase gateway preserves actor, workspace, encounter, selected orders, and transition payload", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseFulfillmentWorkItemGateway({
    async rpc(functionName: string, args: Record<string, unknown>) {
      calls.push(
        `${functionName}:${args.p_workspace_id}:${args.p_encounter_id ?? args.p_work_item_id}:${args.p_actor_user_id ?? "read"}`,
      );
      return {
        data: [
          {
            id: "00000000-0000-4000-8000-000000000901",
            workspaceId,
            patientId: "00000000-0000-4000-8000-000000000111",
            patientName: "모카",
            guardianName: "정보호",
            requesterName: "김민준",
            encounterId,
            orderId: "00000000-0000-4000-8000-000000000301",
            taskId: "00000000-0000-4000-8000-000000000801",
            taskAttemptNo: 1,
            taskStatus: "paused",
            clinicalOrderType: "clinical_lab",
            destinationModule: "lab",
            orderType: "lab",
            queueType: "lab",
            status: "requested",
            priority: "normal",
            requestedByUserId: "00000000-0000-4000-8000-000000000002",
            requestCycle: 1,
            rowRevision: 1,
            assignedToUserId: null,
            dueAt: null,
            completedAt: null,
            cancelledAt: null,
            returnedAt: null,
            reason: null,
            sourceSnapshot: {
              orderDisplayName: "CBC 검사",
              billingReflectionEnabled: true,
              detail: {},
              workspaceCatalogItemId: "a3-catalog-cbc",
              sourceMasterRecordId: "a3-master-cbc",
              sourceMasterRevision: 2,
            },
            createdAt: "2026-05-23T09:44:00.000Z",
            updatedAt: "2026-05-23T09:44:00.000Z",
          },
        ],
        error: null,
      };
    },
  });

  const synced = await gateway.syncFromOrders({
    actorUserId: "00000000-0000-4000-8000-000000000002",
    workspaceId,
    encounterId: "00000000-0000-4000-8000-000000000101",
    orderIds: ["00000000-0000-4000-8000-000000000301"],
    orderSnapshots: [
      {
        billingReflectionEnabled: true,
        destinationModule: "lab",
        guardianName: "DEN-327 Guardian",
        inHospitalOrderName: "DEN-327 CBC",
        orderId: "00000000-0000-4000-8000-000000000301",
        patientName: "DEN-327 Patient",
        sourcePresetId: "std-den-327-cbc",
        workspaceCatalogItemId: "a3-catalog-cbc",
        sourceMasterRecordId: "a3-master-cbc",
        sourceMasterRevision: 2,
      },
    ],
  });
  const updated = await gateway.updateWorkItem({
    action: "assign",
    actorUserId: "00000000-0000-4000-8000-000000000003",
    commandId: "00000000-0000-4000-8000-000000000902",
    expectedRevision: 1,
    workspaceId,
    workItemId: "00000000-0000-4000-8000-000000000901",
    assignedToUserId: "00000000-0000-4000-8000-000000000003",
  });

  expect(calls).toEqual([
    `clair_sync_fulfillment_work_items_from_orders:${workspaceId}:00000000-0000-4000-8000-000000000101:00000000-0000-4000-8000-000000000002`,
    `clair_transition_fulfillment_work_item:${workspaceId}:00000000-0000-4000-8000-000000000901:00000000-0000-4000-8000-000000000003`,
  ]);
  expect(synced).toMatchObject({
    ok: true,
    workItems: [
      {
        clinicalOrderType: "clinical_lab",
        destinationModule: "lab",
        queueType: "lab",
        patientId: "00000000-0000-4000-8000-000000000111",
        patientName: "모카",
        guardianName: "정보호",
        requesterName: "김민준",
        taskAttemptNo: 1,
        taskId: "00000000-0000-4000-8000-000000000801",
        taskStatus: "paused",
        sourceSnapshot: {
          orderDisplayName: "CBC 검사",
          workspaceCatalogItemId: "a3-catalog-cbc",
          sourceMasterRecordId: "a3-master-cbc",
          sourceMasterRevision: 2,
        },
      },
    ],
  });
  expect(synced.ok && synced.workItems[0]?.sourceSnapshot).not.toHaveProperty(
    "patientName",
  );
  expect(synced.ok && synced.workItems[0]?.sourceSnapshot).not.toHaveProperty(
    "requestingVetName",
  );
  expect(updated).toMatchObject({
    ok: true,
    workItems: [{ status: "requested" }],
  });
});

test("system exam projections fail closed before entering a fulfillment queue", async () => {
  const gateway = createSupabaseFulfillmentWorkItemGateway({
    async rpc() {
      return {
        data: [
          {
            id: "00000000-0000-4000-8000-000000000903",
            workspaceId,
            encounterId,
            orderId: "00000000-0000-4000-8000-000000000303",
            orderType: "treatment",
            queueType: "treatment",
            status: "requested",
            priority: "normal",
            requestedByUserId: "00000000-0000-4000-8000-000000000002",
            requestCycle: 1,
            rowRevision: 1,
            clinicalOrderType: "system_exam",
            destinationModule: null,
            assignedToUserId: null,
            dueAt: null,
            completedAt: null,
            cancelledAt: null,
            returnedAt: null,
            reason: null,
            sourceSnapshot: {
              orderDisplayName: "심혈관계 신체검사",
              billingReflectionEnabled: false,
              detail: {},
            },
            createdAt: "2026-08-31T09:44:00.000Z",
            updatedAt: "2026-08-31T09:44:00.000Z",
          },
        ],
        error: null,
      };
    },
  });

  const result = await gateway.listWorkItems({
    workspaceId,
    queueType: "treatment",
  });

  expect(result).toEqual({ ok: true, workItems: [] });
});

test("fulfillment order sync persists the frozen source snapshot without an enrichment RPC", async () => {
  const gateway = createSupabaseFulfillmentWorkItemGateway({
    async rpc() {
      return {
        data: [
          {
            id: "00000000-0000-4000-8000-000000000902",
            workspaceId,
            encounterId,
            orderId: "00000000-0000-4000-8000-000000000302",
            orderType: "lab",
            queueType: "lab",
            status: "requested",
            priority: "normal",
            requestedByUserId: "00000000-0000-4000-8000-000000000002",
            requestCycle: 1,
            rowRevision: 1,
            assignedToUserId: null,
            dueAt: null,
            completedAt: null,
            cancelledAt: null,
            returnedAt: null,
            reason: null,
            sourceSnapshot: {
              orderDisplayName: "CBC 검사",
              billingReflectionEnabled: true,
              detail: {},
            },
            createdAt: "2026-05-23T09:44:00.000Z",
            updatedAt: "2026-05-23T09:44:00.000Z",
          },
        ],
        error: null,
      };
    },
  });

  const synced = await gateway.syncFromOrders({
    actorUserId: "00000000-0000-4000-8000-000000000002",
    workspaceId,
    encounterId: "00000000-0000-4000-8000-000000000101",
    orderIds: ["00000000-0000-4000-8000-000000000302"],
    orderSnapshots: [
      {
        billingReflectionEnabled: true,
        destinationModule: "lab",
        guardianName: "DEN-327 Guardian",
        inHospitalOrderName: "DEN-327 CBC",
        orderId: "00000000-0000-4000-8000-000000000302",
        patientName: "DEN-327 Patient",
      },
    ],
  });

  expect(synced).toMatchObject({
    ok: true,
    workItems: [
      {
        sourceSnapshot: {
          orderDisplayName: "CBC 검사",
        },
      },
    ],
  });
});

test("fulfillment migration defines local-first schema/RPC boundary without secrets", () => {
  expect(migration).toContain(
    "create table if not exists public.order_fulfillment_work_items",
  );
  expect(migration).toContain(
    "workspace_id text not null references public.workspaces",
  );
  expect(migration).toContain(
    "order_id uuid not null references public.orders",
  );
  expect(migration).toContain("source_snapshot jsonb");
  expect(migration).toContain(
    "private.clair_is_active_workspace_member(p_workspace_id)",
  );
  expect(migration).toContain(
    "create or replace function public.clair_list_fulfillment_work_items",
  );
  expect(migration).toContain(
    "create or replace function public.clair_sync_fulfillment_work_items_from_orders",
  );
  expect(migration).toContain(
    "create or replace function public.clair_update_fulfillment_work_item",
  );
  expect(migration).toContain("private.clair_fulfillment_transition_allowed");
  expect(migration).toContain(
    "grant execute on function public.clair_update_fulfillment_work_item",
  );
  expect(migration).not.toMatch(
    /service[_-]?role|db_password|SUPABASE_SECRET|real patient/i,
  );
  expect(a3Migration).toContain(
    "revoke all on function public.clair_enrich_fulfillment_work_item_snapshots(text,uuid,jsonb)",
  );
  expect(a3Migration).toContain(
    "drop function if exists public.clair_enrich_fulfillment_work_item_snapshots(text,uuid,jsonb)",
  );
  expect(a3Migration).not.toContain(
    "create or replace function public.clair_enrich_fulfillment_work_item_snapshots",
  );
  expect(batchMigration).toContain(
    "create or replace function public.clair_enrich_fulfillment_work_item_snapshots",
  );
  expect(batchMigration).toContain("jsonb_to_recordset");
});

test("fulfillment queue display context stays workspace-scoped and separate from the frozen snapshot", () => {
  expect(displayContextMigration).toContain("'patientId', encounter.patient_id");
  expect(displayContextMigration).toContain("'patientName', patient.name");
  expect(displayContextMigration).toContain("'guardianName', guardian.name");
  expect(displayContextMigration).toContain("'requesterName', requester.display_name");
  expect(displayContextMigration).toContain("'sourceSnapshot', item.source_snapshot");
  expect(displayContextMigration).toContain(
    "requester_membership.workspace_id = item.workspace_id",
  );
  expect(displayContextMigration).toContain(
    "requester_membership.status = 'active'",
  );
  expect(displayContextMigration).toContain(
    "revoke all on function public.clair_list_fulfillment_work_items",
  );
  expect(displayContextMigration).toContain("from public, anon, service_role");
  expect(displayContextMigration).toContain("to authenticated");
});

async function expectJson(
  response: { json(): Promise<unknown> },
  expected: Record<string, unknown>,
) {
  const body = await response.json();
  expect(body).toMatchObject(expected);
}

function createRecordingNotificationPersistenceGateway(
  persistedEvents: Array<
    Parameters<NotificationPersistenceGateway["emitNotificationEvent"]>[0]
  >,
): NotificationPersistenceGateway {
  return {
    async readNotificationSnapshot() { throw new Error("Producer must not read notification snapshots"); },
    async mutateNotificationState() { throw new Error("Producer must not mutate notification state"); },
    async emitNotificationEvent(event) {
      persistedEvents.push(event);
      return {
        ok: true,
        status: 200,
        action: "created",
        notification: {
          id: `persisted-${event.dedupeKey}`,
        } as GlobalNotification,
        enforcedBy: "notification-event-persistence-gateway",
      };
    },
    async listNotificationEvents() {
      return {
        ok: true,
        status: 200,
        notifications: [],
        enforcedBy: "notification-event-persistence-gateway",
      };
    },
    async listNotificationUserStates() {
      return {
        ok: true,
        status: 200,
        states: [],
        enforcedBy: "notification-user-state-persistence-gateway",
      };
    },
    async upsertNotificationUserState() {
      return {
        ok: true,
        status: 200,
        enforcedBy: "notification-user-state-persistence-gateway",
      };
    },
    async markNotificationUserStatesRead() {
      return {
        ok: true,
        status: 200,
        updatedCount: 0,
        enforcedBy: "notification-user-state-persistence-gateway",
      };
    },
  };
}

function createThrowingNotificationPersistenceGateway(): NotificationPersistenceGateway {
  return {
    async readNotificationSnapshot() { throw new Error("Producer must not read notification snapshots"); },
    async mutateNotificationState() { throw new Error("Producer must not mutate notification state"); },
    async emitNotificationEvent() {
      throw new Error("simulated notification persistence outage");
    },
    async listNotificationEvents() {
      return {
        ok: true,
        status: 200,
        notifications: [],
        enforcedBy: "notification-event-persistence-gateway",
      };
    },
    async listNotificationUserStates() {
      return {
        ok: true,
        status: 200,
        states: [],
        enforcedBy: "notification-user-state-persistence-gateway",
      };
    },
    async upsertNotificationUserState() {
      return {
        ok: true,
        status: 200,
        enforcedBy: "notification-user-state-persistence-gateway",
      };
    },
    async markNotificationUserStatesRead() {
      return {
        ok: true,
        status: 200,
        updatedCount: 0,
        enforcedBy: "notification-user-state-persistence-gateway",
      };
    },
  };
}
