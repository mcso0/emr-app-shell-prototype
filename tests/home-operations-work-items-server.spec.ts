import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

import { createMockWorkspacePermissionAdapter } from "../src/features/auth/permission-resolver";
import {
  createMockHomeOperationsWorkItemGateway,
  createSupabaseHomeOperationsWorkItemGateway,
  readHomeOperationsWorkItems,
} from "../src/features/home/server-home-operations-work-items-core";
import type { HomeOperationsWorkItem } from "../src/features/home/home.types";
import { getWorkspaceOperatingDate } from "../src/lib/emr-domain/demo-date";

const workspaceId = "workspace-clair-cheongdam";
const actorUserId = "49110000-0000-4000-8000-000000000001";
const operatingDate = "2026-07-05";
const migration = readFileSync(
  "supabase/migrations/20260705120000_home_operations_work_items_reader.sql",
  "utf8",
);

test("home operations core denies board access instead of returning empty work", async () => {
  const result = await readHomeOperationsWorkItems({
    actorUserId,
    workspaceId,
    filters: { date: operatingDate },
    permissionAdapter: createMockWorkspacePermissionAdapter({
      users: [{ id: actorUserId, status: "active" }],
      memberships: [],
    }),
    gateway: createMockHomeOperationsWorkItemGateway({
      ok: true,
      generatedAt: "2026-07-05T09:00:00+09:00",
      sourceStatus: "empty",
      items: [],
    }),
  });

  expect(result).toMatchObject({
    ok: false,
    status: 403,
    sourceStatus: "permission_denied",
    error: {
      code: "workspace_membership_missing",
    },
  });
});

test("home operations scope mine keeps only directly assigned personal work", async () => {
  const personal = createWorkItem({
    id: "lab:personal",
    assigneeUserId: actorUserId,
    sourceType: "lab",
  });
  const teamQueue = createWorkItem({
    id: "billing:team",
    sourceType: "billing",
    teamQueueId: "billing",
    teamQueueLabel: "수납팀 큐",
  });
  const assignmentMissing = createWorkItem({
    id: "imaging:missing",
    attentionSignals: ["assignment_missing"],
    sourceType: "imaging",
    teamQueueId: undefined,
    teamQueueLabel: undefined,
  });
  const result = await readHomeOperationsWorkItems({
    actorUserId,
    workspaceId,
    filters: { date: operatingDate, scope: "mine" },
    permissionAdapter: createMockWorkspacePermissionAdapter({
      users: [{ id: actorUserId, status: "active" }],
      memberships: [
        {
          id: "membership-general",
          workspaceId,
          userId: actorUserId,
          roles: ["technician"],
          status: "active",
        },
      ],
    }),
    gateway: createMockHomeOperationsWorkItemGateway({
      ok: true,
      generatedAt: "2026-07-05T09:00:00+09:00",
      sourceStatus: "live",
      items: [personal, teamQueue, assignmentMissing],
    }),
  });

  expect(result).toMatchObject({
    ok: true,
    status: 200,
    sourceStatus: "live",
    summary: {
      totalVisible: 1,
      mineCount: 1,
    },
  });
  expect(result.ok && result.items.map((item) => item.id)).toEqual([
    "lab:personal",
  ]);
});

function sourceClient(rows: Record<string, unknown[]> = {}, fulfillment: unknown[] = []) {
  const calls: string[] = [];
  return {
    calls,
    async rpc(name: string, args: Record<string, unknown>) {
      calls.push(`${name}:${args.p_queue_type}`);
      expect(args.p_date).toBe(operatingDate);
      expect(args.p_include_completed).toEqual(expect.any(Boolean));
      expect(args.p_include_cancelled).toEqual(expect.any(Boolean));
      if (name === "clair_get_home_operations_source_snapshot_v2") {
        expect(args.p_workspace_id).toBe(workspaceId);
        expect(args).not.toHaveProperty("p_offset");
        expect(args).not.toHaveProperty("p_limit");
        const data = Object.fromEntries(["appointments", "encounters", "waiting_queue_entries", "patients", "guardians", "invoices", "invoice_lines", "orders", "user_memberships"].map((table) => {
          return [table, (rows[table] ?? []).map((value) => ({ workspace_id: workspaceId, assigned_staff_user_ids: [actorUserId], ...value as object }))];
        }));
        return { error: null, data };
      }
      expect(name).toBe("clair_list_home_fulfillment_work_items");
      expect(args.p_workspace_id).toBe(workspaceId);
      return { error: null, data: fulfillment.map((value) => Object.fromEntries(Object.entries(value as object).map(([key, field]) => [key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`), field]))) };
    },

  };
}
const gatewayInput = { actorUserId, includeCancelled: false, includeCompleted: false, operatingDate, scope: "all" as const, workspaceId, allowedSourceTypes: ["reception", "appointment", "consultation", "lab", "billing"] as HomeOperationsWorkItem["sourceType"][] };
const permissionAdapter = createMockWorkspacePermissionAdapter({
  users: [{ id: actorUserId, status: "active" }],
  memberships: [{ id: "member", userId: actorUserId, workspaceId, roles: ["hospital_admin"], status: "active" }],
});

test("home reads authorized sources, scheduled dates, identities, names and exact work targets", async () => {
  const client = sourceClient({
    appointments: [{ id: "appointment", patient_id: "patient", guardian_id: "guardian", status: "confirmed", created_at: "2026-06-20T09:00:00+09:00", scheduled_start_at: `${operatingDate}T10:00:00+09:00`, created_by_user_id: actorUserId, assigned_veterinarian_id: actorUserId }],
    patients: [{ id: "patient", name: "나나" }], guardians: [{ id: "guardian", name: "김보호" }],
    user_memberships: [{ id: "member", user_id: actorUserId, users: { display_name: "김수의" } }],
  }, [{ id: "work", workspaceId, patientId: "patient", encounterId: "encounter", queueType: "lab", status: "requested", createdAt: "2026-06-20T09:00:00+09:00", dueAt: `${operatingDate}T11:00:00+09:00`, requestedByUserId: actorUserId, assignedToUserId: actorUserId, sourceSnapshot: { patientName: "나나", orderDisplayName: "CBC" } }]);
  const response = await createSupabaseHomeOperationsWorkItemGateway(client).listHomeOperationsWorkItems(gatewayInput);
  expect(response.ok).toBe(true);
  if (!response.ok) return;
  const lab = response.items.find((item) => item.sourceType === "lab")!;
  expect(lab).toMatchObject({ patientId: "patient", operatingDate, requesterUserId: actorUserId, assigneeUserId: actorUserId, assigneeName: "김수의" });
  expect(lab.sourceHref).toContain("labResultId=live-lab-work");
  expect(lab.sourceHref).toContain(`date=${operatingDate}`);
  expect(lab.attentionSignals).not.toContain("long_stay");
  const appointment = response.items.find((item) => item.sourceType === "appointment")!;
  expect(appointment.operatingDate).toBe(operatingDate);
  expect(appointment.assigneeUserIds).toEqual([actorUserId]);
  expect(appointment.assigneeName).toBe("김수의");
  expect(response.sourceStatus).toBe("live");
  expect(appointment.requestedAt).toBe("2026-06-20T09:00:00+09:00");
  expect(appointment.attentionSignals).not.toContain("long_stay");
  expect(client.calls.filter((name) => name.startsWith("clair_list_home_fulfillment"))).toEqual(["clair_list_home_fulfillment_work_items:lab"]);
});

test("home enriches fulfillment context without snapshot names and fails closed on an incomplete reader response", async () => {
  const client = sourceClient({
    encounters: [{ id: "encounter", patient_id: "patient", guardian_id: "guardian", status: "completed", checked_in_at: "2026-01-01T09:00:00+09:00" }],
    patients: [{ id: "patient", name: "나나" }], guardians: [{ id: "guardian", name: "김보호" }],
  }, [{ id: "work", workspaceId, encounterId: "encounter", queueType: "lab", status: "requested", createdAt: `${operatingDate}T09:00:00+09:00`, sourceSnapshot: { orderDisplayName: "CBC" } }]);
  const result = await createSupabaseHomeOperationsWorkItemGateway(client).listHomeOperationsWorkItems(gatewayInput);
  expect(result.ok && result.items[0]).toMatchObject({ patientId: "patient", patientName: "나나", guardianId: "guardian", guardianName: "김보호" });
  const unavailable = await createSupabaseHomeOperationsWorkItemGateway({ async rpc() { return { data: {}, error: null }; } }).listHomeOperationsWorkItems(gatewayInput);
  expect(unavailable).toEqual({ ok: false, error: "db_read_failed", retryable: true });
});

test("home joins registered user pictures by scoped identity and preserves multiple assignees", async () => {
  const secondUserId = "second-vet";
  const client = sourceClient({
    appointments: [{ id: "appointment", status: "confirmed", scheduled_start_at: `${operatingDate}T10:00:00+09:00`, created_by_user_id: actorUserId, assigned_staff_user_ids: [actorUserId, secondUserId] }],
    user_memberships: [{ user_id: actorUserId, users: { display_name: "김수의" } }, { user_id: secondUserId, users: { display_name: "이수의" } }],
  });
  const scopedReads: string[] = [];
  const result = await createSupabaseHomeOperationsWorkItemGateway(client, {
    async listWorkspaceStaff(input) {
      scopedReads.push(input.workspaceId);
      expect(input.operatingDate).toBeUndefined();
      return { ok: true, staff: [
        { id: actorUserId, displayName: "김수의", roles: [], status: "active", avatarUrl: "https://photos.test/signed-one" },
        { id: secondUserId, displayName: "이수의", roles: [], status: "active", avatarUrl: "https://photos.test/signed-two" },
        { id: "unrelated", displayName: "김수의", roles: [], status: "active", avatarUrl: "https://photos.test/wrong-name-match" },
      ] };
    },
  }).listHomeOperationsWorkItems(gatewayInput);
  expect(scopedReads).toEqual([workspaceId]);
  expect(result.ok && result.items[0]).toMatchObject({
    requesterUserId: actorUserId,
    requesterAvatarUrl: "https://photos.test/signed-one",
    assigneeUserIds: [actorUserId, secondUserId],
    assigneeAvatarUrls: { [actorUserId]: "https://photos.test/signed-one", [secondUserId]: "https://photos.test/signed-two" },
  });
  expect(result.ok && result.items[0].assigneeAvatarUrls).not.toHaveProperty("unrelated");
});

test("optional profile read failure keeps Home work and names available", async () => {
  const client = sourceClient({
    appointments: [{ id: "appointment", status: "confirmed", scheduled_start_at: `${operatingDate}T10:00:00+09:00`, created_by_user_id: actorUserId }],
    user_memberships: [{ user_id: actorUserId, users: { display_name: "김수의" } }],
  });
  const result = await createSupabaseHomeOperationsWorkItemGateway(client, {
    async listWorkspaceStaff() { return { ok: false, error: "db_read_failed" }; },
  }).listHomeOperationsWorkItems(gatewayInput);
  expect(result).toMatchObject({ ok: true, sourceStatus: "live", items: [{ requesterName: "김수의", assigneeName: "김수의" }] });
  expect(result.ok && result.items[0].requesterAvatarUrl).toBeUndefined();
});

test("billing uses invoice guardian context when encounter guardian is absent", async () => {
  const client = sourceClient({
    encounters: [{ id: "encounter", patient_id: "patient", status: "completed", checked_in_at: "2026-01-01T09:00:00+09:00" }],
    patients: [{ id: "patient", name: "나나" }], guardians: [{ id: "invoice-guardian", name: "김보호" }],
    invoices: [{ id: "invoice", encounter_id: "encounter", guardian_id: "invoice-guardian", status: "draft", billing_requested_at: `${operatingDate}T09:00:00+09:00`, created_at: `${operatingDate}T09:00:00+09:00` }],
    invoice_lines: [{ id: "line", invoice_id: "invoice", billing_candidate_id: "candidate", created_at: `${operatingDate}T09:00:00+09:00` }],
  });
  const result = await createSupabaseHomeOperationsWorkItemGateway(client).listHomeOperationsWorkItems(gatewayInput);
  expect(result.ok && result.items.find((item) => item.sourceType === "billing")).toMatchObject({ patientName: "나나", guardianName: "김보호" });
});

test("scoped source migration errors fail closed without the historical reader fallback", async () => {
  const calls: string[] = [];
  const result = await createSupabaseHomeOperationsWorkItemGateway({ async rpc(name) {
    calls.push(name);
    return { data: null, error: { message: "function missing" } };
  } }).listHomeOperationsWorkItems(gatewayInput);
  expect(result).toEqual({ ok: false, error: "db_read_failed", retryable: true });
  expect(calls).toEqual(["clair_get_home_operations_source_snapshot_v2"]);
});

test("a compact fulfillment failure keeps the explicit partial-source contract", async () => {
  const client = sourceClient({ appointments: [{ id: "appointment", status: "confirmed", scheduled_start_at: `${operatingDate}T10:00:00+09:00` }] });
  const result = await createSupabaseHomeOperationsWorkItemGateway({ async rpc(name, args) {
    if (name === "clair_list_home_fulfillment_work_items") return { data: null, error: { message: "read failed" } };
    return client.rpc(name, args);
  } }).listHomeOperationsWorkItems(gatewayInput);
  expect(result).toMatchObject({ ok: true, sourceStatus: "partial", accessIssues: [{ code: "fulfillment_read_failed", sourceType: "lab" }] });
  expect(result.ok && result.items.map((item) => item.id)).toEqual(["appointment:appointment"]);
});

test("home consumes the complete scalar snapshot beyond row caps and separates current patient counts from selected work date", async () => {
  // Current patients follow today's check-ins, not the selected work date.
  const checkedInToday = `${getWorkspaceOperatingDate(workspaceId)}T00:00:01+09:00`;
  const client = sourceClient({
    appointments: Array.from({ length: 1503 }, (_, index) => ({ id: `appointment-${index}`, status: "confirmed", scheduled_start_at: `${operatingDate}T10:00:00+09:00` })),
    encounters: [
      { id: "one", patient_id: "patient-a", status: "waiting", checked_in_at: checkedInToday },
      { id: "two", patient_id: "patient-a", status: "in_consultation", checked_in_at: checkedInToday },
      { id: "billing-first", patient_id: "patient-b", status: "in_consultation", checked_in_at: checkedInToday, chart_completed_at: checkedInToday },
      { id: "three", patient_id: "patient-b", status: "waiting", checked_in_at: checkedInToday },
      { id: "four", patient_id: "patient-c", status: "in_consultation", checked_in_at: checkedInToday, chart_completed_at: checkedInToday },
    ],
    invoices: [{ id: "invoice-billing-first", encounter_id: "billing-first", status: "issued", payment_state: "unpaid", created_at: checkedInToday }],
  });
  const response = await createSupabaseHomeOperationsWorkItemGateway(client).listHomeOperationsWorkItems(gatewayInput);
  expect(response).toMatchObject({ ok: true, currentPatients: { present: 2, waiting: 1, inProgress: 1 } });
  expect(response.ok && response.items.filter((item) => item.sourceType === "appointment")).toHaveLength(1503);
  expect(client.calls.filter((name) => name.startsWith("clair_get_home"))).toHaveLength(1);
});

test("CHART-PR-043 current patients count today's waiting, charting and unpaid visits only", async () => {
  const today = `${getWorkspaceOperatingDate(workspaceId)}T00:00:01+09:00`;
  const pastDay = "2026-01-01T09:00:00+09:00";
  const client = sourceClient({
    encounters: [
      { id: "waiting", patient_id: "patient-waiting", status: "waiting", checked_in_at: today },
      { id: "charting", patient_id: "patient-charting", status: "in_consultation", checked_in_at: today, chart_completed_at: null },
      { id: "finished", patient_id: "patient-finished", status: "in_consultation", checked_in_at: today, chart_completed_at: today },
      { id: "finished-unpaid", patient_id: "patient-unpaid", status: "in_consultation", checked_in_at: today, chart_completed_at: today },
      { id: "finished-paid", patient_id: "patient-paid", status: "in_consultation", checked_in_at: today, chart_completed_at: today },
      { id: "past-charting", patient_id: "patient-past", status: "in_consultation", checked_in_at: pastDay, chart_completed_at: null },
      { id: "cancelled", patient_id: "patient-cancelled", status: "cancelled", checked_in_at: today },
    ],
    // No consultation queue rows: a past selected date or a user without chart:view.
    invoices: [
      { id: "invoice-unpaid", encounter_id: "finished-unpaid", status: "issued", payment_state: "unpaid", created_at: today },
      { id: "invoice-paid", encounter_id: "finished-paid", status: "paid", payment_state: "paid", created_at: today },
    ],
  });
  const response = await createSupabaseHomeOperationsWorkItemGateway(client).listHomeOperationsWorkItems(gatewayInput);
  expect(response).toMatchObject({ ok: true, currentPatients: { present: 3, waiting: 1, inProgress: 1 } });
});

test("CHART-PR-043 a chart author who is not the primary veterinarian sees the visit in 내 업무", async () => {
  const at = `${operatingDate}T09:00:00+09:00`;
  const client = sourceClient({
    encounters: [
      { id: "authored", patient_id: "patient", status: "in_consultation", checked_in_at: at, primary_veterinarian_id: "primary-vet", open_chart_author_user_ids: [actorUserId, "primary-vet"] },
      { id: "foreign", patient_id: "patient", status: "in_consultation", checked_in_at: at, primary_veterinarian_id: "primary-vet", open_chart_author_user_ids: [] },
    ],
    waiting_queue_entries: [
      { id: "queue-authored", encounter_id: "authored", queue_type: "consultation", status: "in_progress", entered_at: at },
      { id: "queue-foreign", encounter_id: "foreign", queue_type: "consultation", status: "in_progress", entered_at: at },
    ],
  });
  const result = await readHomeOperationsWorkItems({ actorUserId, workspaceId, filters: { date: operatingDate, scope: "mine" }, permissionAdapter, gateway: createSupabaseHomeOperationsWorkItemGateway(client) });
  const consultation = result.ok ? result.items.filter((item) => item.sourceType === "consultation") : [];
  expect(consultation.map((item) => item.id)).toEqual(["consultation:queue-authored"]);
  expect(consultation[0]).toMatchObject({ assigneeUserId: "primary-vet", assigneeUserIds: ["primary-vet", actorUserId], isMyWork: true });
});

test("home excludes future work, old completed work, foreign fulfillment and unanchored invoices", async () => {
  const work = { workspaceId, patientId: "patient", encounterId: "encounter", queueType: "lab", status: "requested", createdAt: "2026-07-04T09:00:00+09:00" };
  const client = sourceClient({
    invoices: [{ id: "invoice", encounter_id: "encounter", created_at: `${operatingDate}T09:00:00+09:00`, status: "draft" }],
    invoice_lines: [{ id: "line", invoice_id: "invoice", order_id: "order", created_at: `${operatingDate}T09:00:00+09:00` }],
    orders: [{ id: "order", billing_candidate_id: null }],
  }, [{ ...work, id: "previous" }, { ...work, id: "future", dueAt: "2026-07-06T09:00:00+09:00" }, { ...work, id: "completed", status: "completed" }, { ...work, id: "foreign", workspaceId: "another" }]);
  const response = await createSupabaseHomeOperationsWorkItemGateway(client).listHomeOperationsWorkItems({ ...gatewayInput, includeCompleted: true });
  expect(response.ok && response.items.map((item) => item.id)).toEqual(["lab:previous"]);
  expect(response.ok && response.items[0].sourceHref).toContain("date=2026-07-04");
});

test("cancelled fulfillment is returned only when explicitly included", async () => {
  const cancelled = { id: "cancelled", workspaceId, patientId: "patient", encounterId: "encounter", queueType: "lab", status: "cancelled", createdAt: `${operatingDate}T09:00:00+09:00`, dueAt: `${operatingDate}T10:00:00+09:00` };
  const client = sourceClient({}, [cancelled]);
  const gateway = createSupabaseHomeOperationsWorkItemGateway(client);
  const omitted = await gateway.listHomeOperationsWorkItems(gatewayInput);
  const included = await gateway.listHomeOperationsWorkItems({ ...gatewayInput, includeCancelled: true });
  expect(omitted.ok).toBe(true);
  expect(included.ok).toBe(true);
  expect(omitted.ok && omitted.items.some((item) => item.id === "lab:cancelled")).toBe(false);
  expect(included.ok && included.items.find((item) => item.id === "lab:cancelled")?.progressState).toBe("cancelled");
});

test("core derives assigned and requested independently and rejects foreign or unauthorized rows before counts", async () => {
  const result = await readHomeOperationsWorkItems({ actorUserId, workspaceId, filters: { date: operatingDate }, permissionAdapter,
    gateway: createMockHomeOperationsWorkItemGateway({ ok: true, generatedAt: "now", sourceStatus: "live", items: [
      createWorkItem({ id: "assigned", assigneeUserId: actorUserId }),
      createWorkItem({ id: "requested", requesterUserId: actorUserId }),
      createWorkItem({ id: "foreign", workspaceId: "another" }),
      createWorkItem({ id: "hidden", permissionMode: "hidden" }),
    ] }),
  });
  expect(result.ok && result.items.map(({ id, isMyWork, isRequestedWork }) => ({ id, isMyWork, isRequestedWork }))).toEqual([
    { id: "assigned", isMyWork: true, isRequestedWork: false }, { id: "requested", isMyWork: false, isRequestedWork: true },
  ]);
  let sources: string[] = [];
  await readHomeOperationsWorkItems({ actorUserId, workspaceId, filters: {}, permissionAdapter: {
    ...permissionAdapter, memberships: [{ ...permissionAdapter.memberships[0], roles: [], permissionRole: { key: "home-only", label: "Home", roleType: "custom", permissionIds: ["reception:view"] } }],
  }, gateway: { async listHomeOperationsWorkItems(input) { sources = input.allowedSourceTypes; return { ok: true, generatedAt: "now", sourceStatus: "empty", items: [] }; } } });
  expect(sources).toEqual(["reception", "appointment"]);
});

test("operational walk-in assignees are personal reception work independently of clinical owner", async () => {
  const client = sourceClient({
    encounters: [{ id: "encounter", patient_id: "patient", status: "waiting", checked_in_at: `${operatingDate}T09:00:00+09:00`, primary_veterinarian_id: "another-vet" }],
    waiting_queue_entries: [{ id: "queue", encounter_id: "encounter", queue_type: "consultation", status: "waiting", entered_at: `${operatingDate}T09:00:00+09:00` }],
    user_memberships: [{ id: "member", user_id: actorUserId, users: { display_name: "접수 담당" } }],
  });
  const result = await readHomeOperationsWorkItems({ actorUserId, workspaceId, filters: { date: operatingDate, scope: "mine" }, permissionAdapter, gateway: createSupabaseHomeOperationsWorkItemGateway(client) });
  expect(result.ok && result.items.map((item) => item.id)).toEqual(["reception:encounter"]);
  expect(result.ok && result.items[0]).toMatchObject({ assigneeUserIds: [actorUserId], assigneeName: "접수 담당", sourceHref: `/w/${workspaceId}/reception?encounterId=encounter&modulePanel=open` });
});

test("home operations migration is additive and exposes read-only aggregate RPC", () => {
  expect(migration).toContain(
    "create or replace function public.clair_list_home_operations_work_items",
  );
  expect(migration).toContain("from public.appointments");
  expect(migration).toContain("from public.waiting_queue_entries");
  expect(migration).toContain("from public.order_fulfillment_work_items");
  expect(migration).toContain("from public.invoice_lines");
  expect(migration).toContain(
    "grant execute on function public.clair_list_home_operations_work_items",
  );
  expect(migration).not.toMatch(/\b(drop|truncate|delete\s+from|update\s+public\.)\b/i);
});

function createWorkItem(
  overrides: Partial<HomeOperationsWorkItem>,
): HomeOperationsWorkItem {
  return {
    id: "lab:default",
    workspaceId,
    sourceType: "lab",
    sourceId: "00000000-0000-4000-8000-000000000001",
    sourceStatus: "requested",
    title: "CBC 검사",
    progressState: "waiting",
    attentionSignals: ["team_queue"],
    requestedAt: "2026-07-05T09:00:00+09:00",
    operatingDate,
    sourceHref: `/w/${workspaceId}/lab?modulePanel=open`,
    permissionMode: "full",
    teamQueueId: "lab",
    teamQueueLabel: "임상병리팀 큐",
    ...overrides,
  };
}
