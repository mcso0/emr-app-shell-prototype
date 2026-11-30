import { expect, test } from "@playwright/test";
import { createMockWorkspacePermissionAdapter } from "../src/features/auth/permission-resolver";
import {
  createMockChartRevisionsGateway, createMockEncounterChartsGateway, createSupabaseChartRevisionsGateway,
  createSupabaseEncounterChartsGateway, listChartRevisions, manageEncounterCharts,
} from "../src/features/chart/server-encounter-charts-core";
import { useChartStore } from "../src/features/chart/store";
import type { Encounter, SoapNote, WaitingQueueEntry } from "../src/types/emr-domain";
import { chartOrderExpectedEtagHeader } from "../src/features/chart/order-version-contract";
import type { LiveAuditEventRecord } from "../src/features/audit/server-audit-log-persistence-core";

const workspaceId = "clair-demo";
const encounterId = "encounter-coco-260501";
const actor = "user-vet";
const headers = { "x-clair-demo-session-user-id": actor };
const note = (id: string): SoapNote => ({ id, encounterId, status: "draft", createdAt: "2026-09-09T00:00:00Z", updatedAt: "2026-09-09T00:00:00Z", authorUserId: actor });

test("chart creation rejects anonymous and foreign workspace requests", async ({ request }) => {
  const input = { encounterId, creationRequestId: crypto.randomUUID() };
  const anonymous = await request.post(`/api/workspaces/${workspaceId}/chart/encounter-charts`, { data: input });
  expect(anonymous.status()).toBe(401);
  const foreign = await request.post("/api/workspaces/clair-foreign-demo/chart/encounter-charts", { headers, data: input });
  expect(foreign.status()).toBe(403);
});

test("chart creation rejects completed, billing-ready, and waiting visits", async ({ request }) => {
  for (const blockedEncounterId of [
    "encounter-nabi-260414",
    "encounter-dubu-260501",
    "encounter-haru-260430",
  ]) {
    const response = await request.post(
      `/api/workspaces/${workspaceId}/chart/encounter-charts`,
      {
        headers,
        data: {
          encounterId: blockedEncounterId,
          creationRequestId: crypto.randomUUID(),
        },
      },
    );
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({
      ok: false,
      denialReason: "stale_status",
    });
  }
});

test("three API chart creates preserve distinct clinical times and idempotent retries", async ({ request }) => {
  const ids: string[] = [];
  for (const clinicalAt of ["2026-09-09T00:00:00Z", "2026-09-09T07:00:00Z", "2026-09-09T16:00:00Z"]) {
    const input = { encounterId, clinicalAt, creationRequestId: crypto.randomUUID() };
    const first = await request.post(`/api/workspaces/${workspaceId}/chart/encounter-charts`, { headers, data: input });
    expect(first.status()).toBe(200);
    const body = await first.json();
    expect(body.chart.clinicalAt).toBe(clinicalAt);
    expect(body.chart.status).toBe("draft");
    expect(body.chart).toMatchObject({
      authorUserId: actor,
      authorDisplayName: "이수지",
    });
    expect(body.chart.subjective ?? "").toBe("");
    const retry = await request.post(`/api/workspaces/${workspaceId}/chart/encounter-charts`, { headers, data: input });
    expect(retry.status()).toBe(200);
    expect((await retry.json()).chart.id).toBe(body.chart.id);
    ids.push(body.chart.id);
  }
  expect(new Set(ids).size).toBe(3);
  const list = await request.get(`/api/workspaces/${workspaceId}/chart/encounter-charts?encounterId=${encounterId}`, { headers });
  expect(list.status()).toBe(200);
  expect((await list.json()).charts.map((chart: SoapNote) => chart.id)).toEqual(expect.arrayContaining(ids));
});

test("database creation replay does not append a second audit event", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseEncounterChartsGateway({ rpc: async (name) => {
    calls.push(name);
    return { error: null, data: { ...note("chart-replay"), idempotentReplay: true } };
  } });
  const result = await manageEncounterCharts({ operation: "create", workspaceId, actorUserId: actor,
    input: { encounterId, creationRequestId: crypto.randomUUID() }, gateway,
    auditGateway: { appendAuditEvent: async () => { throw new Error("replay must not append audit"); } } as never,
  });
  expect(result).toMatchObject({ ok: true, chart: { id: "chart-replay" }, auditRecorded: false });
  expect(calls).toEqual(["clair_create_encounter_chart"]);
});

test("first-chart preparation uses its dedicated idempotent RPC", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseEncounterChartsGateway({ rpc: async (name) => {
    calls.push(name);
    return { error: null, data: { ...note("chart-first"), idempotentReplay: true } };
  } });
  const result = await manageEncounterCharts({ operation: "ensure", workspaceId, actorUserId: actor,
    input: { encounterId }, gateway,
    auditGateway: { appendAuditEvent: async () => { throw new Error("existing first chart must not append audit"); } } as never,
  });
  expect(result).toMatchObject({ ok: true, chart: { id: "chart-first" }, auditRecorded: false });
  expect(calls).toEqual(["clair_ensure_encounter_first_chart"]);
});

async function createMockChart() {
  const result = await manageEncounterCharts({ operation: "create", workspaceId, actorUserId: actor,
    input: { encounterId, creationRequestId: crypto.randomUUID() }, auditGateway: null });
  expect(result).toMatchObject({ ok: true, chart: { status: "draft" } });
  return (result as { chart: SoapNote }).chart;
}

test("chart sign completes only the requested chart and records one audit event", async () => {
  const target = await createMockChart();
  const sibling = await createMockChart();
  const events: LiveAuditEventRecord[] = [];
  const result = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId, chartId: target.id, expectedUpdatedAt: target.updatedAt },
    auditGateway: { appendEvent: async (event) => { events.push(event); return { ok: true, event }; } },
  });
  expect(result).toMatchObject({ ok: true, status: 200, chart: { id: target.id, status: "signed" }, auditRecorded: true });
  const signed = (result as { chart: SoapNote }).chart;
  expect(signed.signedAt).toBeTruthy();
  expect(Date.parse(signed.updatedAt)).toBeGreaterThan(Date.parse(target.updatedAt));
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ actorUserId: actor, targetId: target.id, encounterId, after: { mode: "signed", chartId: target.id } });
  const list = await manageEncounterCharts({ operation: "list", workspaceId, actorUserId: actor, input: { encounterId } });
  const charts = (list as { charts: SoapNote[] }).charts;
  expect(charts.find((chart) => chart.id === target.id)?.status).toBe("signed");
  expect(charts.find((chart) => chart.id === sibling.id)?.status).toBe("draft");
});

test("chart sign repeated on a completed chart keeps the first completion", async () => {
  const target = await createMockChart();
  const first = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId, chartId: target.id, expectedUpdatedAt: target.updatedAt }, auditGateway: null });
  expect(first).toMatchObject({ ok: true, chart: { status: "signed" } });
  const firstChart = (first as { chart: SoapNote }).chart;
  const repeat = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId, chartId: target.id, expectedUpdatedAt: target.updatedAt }, auditGateway: null });
  expect(repeat).toMatchObject({ ok: true, status: 200, chart: { id: target.id, status: "signed",
    signedAt: firstChart.signedAt, updatedAt: firstChart.updatedAt } });
});

test("database sign replay on a completed chart does not append a second audit event", async () => {
  const calls: Array<{ name: string; args: Record<string, string | null> }> = [];
  const gateway = createSupabaseEncounterChartsGateway({ rpc: async (name, args) => {
    calls.push({ name, args });
    return { error: null, data: { ...note("chart-signed"), status: "signed", signedAt: "2026-09-09T01:00:00Z", idempotentReplay: true } };
  } });
  const result = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId, chartId: "chart-signed", expectedUpdatedAt: "2026-09-09T00:00:00Z" }, gateway, auditRequestId: "request-sign-replay",
    auditGateway: { appendEvent: async () => { throw new Error("replay must not append audit"); } },
  });
  expect(result).toMatchObject({ ok: true, chart: { id: "chart-signed", status: "signed" }, auditRecorded: false });
  expect(calls).toEqual([{ name: "clair_sign_encounter_chart", args: {
    p_workspace_id: workspaceId, p_encounter_id: encounterId, p_actor_user_id: actor, p_chart_id: "chart-signed",
    p_expected_updated_at: "2026-09-09T00:00:00Z", p_request_id: "request-sign-replay",
  } }]);
});

test("CHART-PR-043 mock projection finishes the visit with its last chart and reopens it with a new chart", async () => {
  // A visit prepared here: mock stores live for the whole process.
  const visitId = `encounter-projection-${crypto.randomUUID()}`;
  const encounters: Encounter[] = [{
    id: visitId, workspaceId, patientId: "patient-projection", encounterNo: "E-PROJECTION-0001",
    status: "in_consultation", checkedInAt: "2026-11-30T09:00:00+09:00",
    createdAt: "2026-11-30T09:00:00+09:00", updatedAt: "2026-11-30T09:00:00+09:00",
  }];
  const waitingQueueEntries: WaitingQueueEntry[] = [{
    id: `queue-${visitId}`, workspaceId, encounterId: visitId, queueType: "consultation",
    status: "in_progress", priority: "normal", enteredAt: "2026-11-30T09:00:00+09:00",
    calledAt: "2026-11-30T09:05:00+09:00",
  }];
  const gateway = createMockEncounterChartsGateway({ encounters, waitingQueueEntries });
  const run = (operation: "create" | "sign", input: Record<string, string>) =>
    manageEncounterCharts({ operation, workspaceId, actorUserId: actor, gateway, auditGateway: null,
      input: { encounterId: visitId, ...input } });

  const first = await run("create", { creationRequestId: crypto.randomUUID() });
  expect(first).toMatchObject({ ok: true, chart: { status: "draft" } });
  const firstChart = (first as { chart: SoapNote }).chart;
  expect(waitingQueueEntries[0].status).toBe("in_progress");
  expect(encounters[0].chartCompletedAt).toBeUndefined();

  const signed = await run("sign", { chartId: firstChart.id, expectedUpdatedAt: firstChart.updatedAt });
  expect(signed).toMatchObject({ ok: true, chart: { status: "signed" } });
  expect(waitingQueueEntries[0]).toMatchObject({ status: "done", finishedAt: expect.any(String) });
  expect(encounters[0]).toMatchObject({ status: "in_consultation", chartCompletedAt: expect.any(String), chartCompletedByUserId: actor });

  const reopened = await run("create", { creationRequestId: crypto.randomUUID() });
  expect(reopened).toMatchObject({ ok: true, chart: { status: "draft" } });
  expect(waitingQueueEntries[0].status).toBe("in_progress");
  expect(waitingQueueEntries[0].finishedAt).toBeUndefined();
  expect(encounters[0].chartCompletedAt).toBeUndefined();
  expect(encounters[0].chartCompletedByUserId).toBeUndefined();
});

test("chart sign rejects a stale expectedUpdatedAt without completing the chart", async () => {
  const target = await createMockChart();
  const result = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId, chartId: target.id, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }, auditGateway: null });
  expect(result).toMatchObject({ ok: false, status: 409, denialReason: "soap_note_conflict" });
  const list = await manageEncounterCharts({ operation: "list", workspaceId, actorUserId: actor, input: { encounterId } });
  expect((list as { charts: SoapNote[] }).charts.find((chart) => chart.id === target.id)?.status).toBe("draft");
});

test("chart sign rejects an encounter that is not in consultation", async () => {
  const waiting = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId: "encounter-haru-260430", chartId: "chart-not-created", expectedUpdatedAt: "2026-09-09T00:00:00Z" },
    auditGateway: { appendEvent: async () => { throw new Error("rejected sign must not append audit"); } },
  });
  expect(waiting).toMatchObject({ ok: false, status: 409, denialReason: "stale_status" });
  const gateway = createSupabaseEncounterChartsGateway({ rpc: async () => ({ data: null, error: { message: "stale_status" } }) });
  const database = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: actor,
    input: { encounterId, chartId: "chart-closed", expectedUpdatedAt: "2026-09-09T00:00:00Z" }, gateway, auditGateway: null });
  expect(database).toMatchObject({ ok: false, status: 409, denialReason: "stale_status" });
});

test("chart sign requires chart update permission", async () => {
  const gateway = { execute: async () => { throw new Error("denied sign must not reach the gateway"); } };
  for (const actorUserId of ["user-front-desk", "user-tech"]) {
    const result = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId,
      input: { encounterId, chartId: "chart-any", expectedUpdatedAt: "2026-09-09T00:00:00Z" }, gateway, auditGateway: null });
    expect(result).toMatchObject({ ok: false, status: 403, denialReason: "permission_missing" });
  }
  const anonymous = await manageEncounterCharts({ operation: "sign", workspaceId, actorUserId: null,
    input: { encounterId, chartId: "chart-any", expectedUpdatedAt: "2026-09-09T00:00:00Z" }, gateway, auditGateway: null });
  expect(anonymous).toMatchObject({ ok: false, status: 401 });
});

test("chart selection waits for SOAP and orders, and a failed save retains the current chart", async () => {
  const store = useChartStore;
  const oldState = store.getState();
  let resolveSoap!: (saved: boolean) => void;
  const ordered: string[] = [];
  store.setState({ selectedChartId: "a", encounterChartsScope: "test-scope", encounterCharts: [note("a"), note("b")],
    diagnosisSaving: false,
    flushActiveChart: () => new Promise<boolean>((resolve) => { ordered.push("soap"); resolveSoap = resolve; }),
    flushOrderEdits: async () => { ordered.push("orders"); return false; },
  });
  try {
    const switchAttempt = store.getState().selectChart("b");
    expect(store.getState().selectedChartId).toBe("a");
    resolveSoap(true);
    await switchAttempt;
    expect(ordered).toEqual(["soap", "orders"]);
    expect(store.getState().selectedChartId).toBe("a");
    store.setState({ flushActiveChart: async () => true, flushOrderEdits: async () => true });
    await store.getState().selectChart("b");
    expect(store.getState().selectedChartId).toBe("b");
    store.setState({ diagnosisSaving: true });
    await store.getState().selectChart("a");
    expect(store.getState().selectedChartId).toBe("b");
  } finally { store.setState(oldState); }
});

test("historical chart selection keeps a loaded chart active within the same past encounter", async () => {
  const store = useChartStore;
  const oldState = store.getState();
  store.setState({
    selectedEncounterId: "encounter-current",
    historyViewEncounterId: "encounter-past",
    historyViewChartId: "chart-past-a",
    selectedChartId: "chart-past-a",
    encounterChartsScope: "test-history-scope",
    encounterCharts: [note("chart-past-a"), note("chart-past-b")],
    diagnosisSaving: false,
    flushActiveChart: async () => true,
    flushOrderEdits: async () => true,
  });
  try {
    expect(
      await store
        .getState()
        .selectHistoryChart("encounter-past", "chart-past-b"),
    ).toBe(true);
    expect(store.getState()).toMatchObject({
      historyViewEncounterId: "encounter-past",
      historyViewChartId: "chart-past-b",
      selectedChartId: "chart-past-b",
    });

    store.setState({ selectedChartId: "" });
    expect(
      await store
        .getState()
        .selectHistoryChart("encounter-past", "chart-past-b"),
    ).toBe(true);
    expect(store.getState().selectedChartId).toBe("chart-past-b");
  } finally {
    store.setState(oldState);
  }
});

test("chart-specific draft API accepts chartId and preserves origin while rejecting unknown envelope fields", async ({ request }) => {
  const created = await request.post(`/api/workspaces/${workspaceId}/chart/encounter-charts`, {
    headers, data: { encounterId, creationRequestId: crypto.randomUUID() },
  });
  expect(created.ok()).toBe(true);
  const chartId = (await created.json()).chart.id;
  const url = `/api/workspaces/${workspaceId}/chart/order-drafts`;
  const before = await request.get(`${url}?encounterId=${encounterId}`, { headers });
  expect(before.ok()).toBe(true);
  const etag = (await before.json()).etag;
  const orderId = crypto.randomUUID();
  const input = { chartId, encounterId, expectedEtag: etag, removedOrderIds: [], rows: [
    { rowType: "individual", orderId, workspaceCatalogItemId: "ord-lab-cbc-baso", quantity: 1 },
  ] };
  const saved = await request.patch(url, { headers: { ...headers, [chartOrderExpectedEtagHeader]: etag }, data: input });
  expect(await saved.json()).toMatchObject({ ok: true, rows: expect.arrayContaining([
    expect.objectContaining({ orderId, originChartId: chartId }),
  ]) });
  const rejected = await request.patch(url, { headers: { ...headers, [chartOrderExpectedEtagHeader]: etag }, data: { ...input, arbitraryOverride: true } });
  expect(rejected.status()).toBe(400);
});

// CHART-PR-043 stage 2B: reopen and chart revisions. Each case prepares its own
// visit because the mock chart and revision stores live for the whole process.
const reopenActors = {
  author: "vet-reopen-author",
  primary: "vet-reopen-primary",
  other: "vet-reopen-other",
  legacyAdmin: "admin-reopen-legacy",
  owner: "owner-reopen-role",
  admin: "admin-reopen-role",
  director: "director-reopen-position",
  frontDesk: "front-desk-reopen",
} as const;
const reopenPermissionAdapter = createMockWorkspacePermissionAdapter({
  users: Object.values(reopenActors).map((id) => ({ id, status: "active" as const, displayName: `Synthetic ${id}` })),
  memberships: [
    { id: "m-reopen-author", workspaceId, userId: reopenActors.author, roles: ["vet"], status: "active" },
    { id: "m-reopen-primary", workspaceId, userId: reopenActors.primary, roles: ["vet"], status: "active" },
    { id: "m-reopen-other", workspaceId, userId: reopenActors.other, roles: ["vet"], status: "active" },
    { id: "m-reopen-legacy", workspaceId, userId: reopenActors.legacyAdmin, roles: ["hospital_admin"], status: "active" },
    { id: "m-reopen-owner", workspaceId, userId: reopenActors.owner, roles: [], status: "active",
      permissionRole: { key: "owner", label: "소유자", roleType: "owner", permissionIds: ["*"] } },
    { id: "m-reopen-admin", workspaceId, userId: reopenActors.admin, roles: [], status: "active",
      permissionRole: { key: "admin", label: "관리자", roleType: "admin", permissionIds: ["*"] } },
    { id: "m-reopen-director", workspaceId, userId: reopenActors.director, roles: ["vet"], status: "active",
      jobPosition: { key: "hospital_director", label: "병원장" } },
    { id: "m-reopen-front-desk", workspaceId, userId: reopenActors.frontDesk, roles: ["front_desk"], status: "active" },
  ],
});

function reopenVisit() {
  const visitId = `encounter-reopen-${crypto.randomUUID()}`;
  const encounters: Encounter[] = [{
    id: visitId, workspaceId, patientId: "patient-reopen", encounterNo: "E-REOPEN-0001",
    status: "in_consultation", primaryVeterinarianId: reopenActors.primary,
    checkedInAt: "2026-11-30T09:00:00+09:00", createdAt: "2026-11-30T09:00:00+09:00", updatedAt: "2026-11-30T09:00:00+09:00",
  }];
  const waitingQueueEntries: WaitingQueueEntry[] = [{
    id: `queue-${visitId}`, workspaceId, encounterId: visitId, queueType: "consultation",
    status: "in_progress", priority: "normal", enteredAt: "2026-11-30T09:00:00+09:00", calledAt: "2026-11-30T09:05:00+09:00",
  }];
  const gateway = createMockEncounterChartsGateway({ encounters, waitingQueueEntries });
  const run = (operation: "create" | "sign" | "reopen" | "list", actorUserId: string, input: Record<string, string>) =>
    manageEncounterCharts({ operation, workspaceId, actorUserId, gateway, permissionAdapter: reopenPermissionAdapter,
      auditGateway: null, input: { encounterId: visitId, ...input } });
  const completedChart = async () => {
    const created = await run("create", reopenActors.author, { creationRequestId: crypto.randomUUID() });
    const chart = (created as { chart: SoapNote }).chart;
    const signed = await run("sign", reopenActors.author, { chartId: chart.id, expectedUpdatedAt: chart.updatedAt });
    expect(signed).toMatchObject({ ok: true, chart: { status: "signed" } });
    return (signed as { chart: SoapNote }).chart;
  };
  const revisions = (actorUserId: string, chartId: string) => listChartRevisions({ workspaceId, actorUserId,
    permissionAdapter: reopenPermissionAdapter, gateway: createMockChartRevisionsGateway(encounters),
    input: { encounterId: visitId, chartId } });
  return { visitId, encounters, waitingQueueEntries, run, completedChart, revisions };
}

test("CHART-PR-043 reopen lets 주치의, 진료의, administrators and 병원장 reopen a completed chart", async () => {
  for (const actorUserId of [reopenActors.author, reopenActors.primary, reopenActors.legacyAdmin,
    reopenActors.owner, reopenActors.admin, reopenActors.director]) {
    const visit = reopenVisit();
    const signed = await visit.completedChart();
    expect(visit.waitingQueueEntries[0].status).toBe("done");
    const result = await visit.run("reopen", actorUserId, {
      chartId: signed.id, expectedUpdatedAt: signed.updatedAt, reason: "  Synthetic late lab result  " });
    expect(result, actorUserId).toMatchObject({ ok: true, status: 200, auditRecorded: true,
      chart: { id: signed.id, status: "autosaved" } });
    const reopened = (result as { chart: SoapNote }).chart;
    expect(reopened.signedAt).toBeUndefined();
    expect(Date.parse(reopened.updatedAt)).toBeGreaterThan(Date.parse(signed.updatedAt));
    expect(visit.waitingQueueEntries[0].status).toBe("in_progress");
    expect(visit.encounters[0].chartCompletedAt).toBeUndefined();
    expect(await visit.revisions(actorUserId, signed.id)).toMatchObject({ ok: true, revisions: [{ revisionNo: 1, kind: "reopen",
      reason: "Synthetic late lab result", changedByUserId: actorUserId, snapshot: { id: signed.id, status: "signed" } }] });
    // The chart can be completed again.
    const again = await visit.run("sign", actorUserId, { chartId: signed.id, expectedUpdatedAt: reopened.updatedAt });
    expect(again).toMatchObject({ ok: true, chart: { status: "signed" } });
  }
});

test("CHART-PR-043 reopen refuses other vets, a missing reason, and a stale token", async () => {
  const visit = reopenVisit();
  const signed = await visit.completedChart();
  const input = { chartId: signed.id, expectedUpdatedAt: signed.updatedAt, reason: "Synthetic reopen reason" };
  expect(await visit.run("reopen", reopenActors.other, input))
    .toMatchObject({ ok: false, status: 403, denialReason: "chart_reopen_not_allowed" });
  expect(await visit.run("reopen", reopenActors.frontDesk, input))
    .toMatchObject({ ok: false, status: 403, denialReason: "permission_missing" });
  for (const reason of ["", "   ", "x".repeat(2001)]) {
    expect(await visit.run("reopen", reopenActors.author, { ...input, reason }))
      .toMatchObject({ ok: false, status: 400, denialReason: "reopen_reason_required" });
  }
  expect(await visit.run("reopen", reopenActors.author, { ...input, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }))
    .toMatchObject({ ok: false, status: 409, denialReason: "soap_note_conflict" });
  expect(await visit.run("reopen", reopenActors.author, { chartId: signed.id, reason: "Synthetic" }))
    .toMatchObject({ ok: false, status: 400, error: "invalid_input" });
  const list = await visit.run("list", reopenActors.author, {});
  expect((list as { charts: SoapNote[] }).charts.find((chart) => chart.id === signed.id)?.status).toBe("signed");
  expect(visit.waitingQueueEntries[0].status).toBe("done");
  expect(await visit.revisions(reopenActors.author, signed.id)).toMatchObject({ ok: true, revisions: [] });
});

test("CHART-PR-043 reopen of an in-progress chart is a replay without an audit event", async () => {
  const visit = reopenVisit();
  const created = await visit.run("create", reopenActors.author, { creationRequestId: crypto.randomUUID() });
  const chart = (created as { chart: SoapNote }).chart;
  const result = await manageEncounterCharts({ operation: "reopen", workspaceId, actorUserId: reopenActors.other,
    permissionAdapter: reopenPermissionAdapter, gateway: createMockEncounterChartsGateway({
      encounters: visit.encounters, waitingQueueEntries: visit.waitingQueueEntries }),
    auditGateway: { appendEvent: async () => { throw new Error("replay must not append audit"); } },
    input: { encounterId: visit.visitId, chartId: chart.id, expectedUpdatedAt: chart.updatedAt, reason: "Synthetic" } });
  expect(result).toMatchObject({ ok: true, chart: { id: chart.id, status: "draft", updatedAt: chart.updatedAt }, auditRecorded: false });
});

test("CHART-PR-043 database reopen sends the RPC arguments and maps its refusals", async () => {
  const calls: Array<{ name: string; args: Record<string, string | null> }> = [];
  const gateway = createSupabaseEncounterChartsGateway({ rpc: async (name, args) => {
    calls.push({ name, args });
    return { error: null, data: { ...note("chart-reopened"), status: "autosaved", auditHandledBy: "database_transaction",
      auditRecorded: true, auditEventId: "audit-reopen" } };
  } });
  const result = await manageEncounterCharts({ operation: "reopen", workspaceId, actorUserId: actor, gateway,
    auditRequestId: "request-reopen",
    auditGateway: { appendEvent: async () => { throw new Error("database audit must not be appended twice"); } },
    input: { encounterId, chartId: "chart-reopened", expectedUpdatedAt: "2026-09-09T00:00:00Z", reason: " Synthetic reason " } });
  expect(result).toMatchObject({ ok: true, chart: { id: "chart-reopened", status: "autosaved" }, auditRecorded: true });
  expect(calls).toEqual([{ name: "clair_reopen_encounter_chart", args: {
    p_workspace_id: workspaceId, p_encounter_id: encounterId, p_actor_user_id: actor, p_chart_id: "chart-reopened",
    p_reason: "Synthetic reason", p_expected_updated_at: "2026-09-09T00:00:00Z", p_request_id: "request-reopen",
  } }]);
  for (const [message, expected] of [
    ["chart_reopen_not_allowed", { status: 403, denialReason: "chart_reopen_not_allowed" }],
    ["reopen_reason_required", { status: 400, denialReason: "reopen_reason_required" }],
    ["soap_note_conflict", { status: 409, denialReason: "soap_note_conflict" }],
    ["stale_status", { status: 409, denialReason: "stale_status" }],
    ["chart_unavailable", { status: 409, denialReason: "chart_unavailable" }],
    ["permission_missing", { status: 403, denialReason: "permission_missing" }],
  ] as const) {
    const refusing = createSupabaseEncounterChartsGateway({ rpc: async () => ({ data: null, error: { message } }) });
    const refused = await manageEncounterCharts({ operation: "reopen", workspaceId, actorUserId: actor, gateway: refusing,
      auditGateway: null, input: { encounterId, chartId: "chart-any", expectedUpdatedAt: "2026-09-09T00:00:00Z", reason: "Synthetic" } });
    expect(refused, message).toMatchObject({ ok: false, ...expected });
  }
});

test("CHART-PR-043 chart revisions need chart:view and report the viewer's reopen access", async () => {
  const calls: Array<{ name: string; args: Record<string, string> }> = [];
  const revision = { id: "revision-1", revisionNo: 2, kind: "late_edit", reason: null, changedByUserId: "user-vet",
    changedByDisplayName: "이수지", createdAt: "2026-11-30T01:00:00Z", snapshot: { subjective: "Synthetic S", diagnosis_assessments: [] } };
  const gateway = createSupabaseChartRevisionsGateway({ rpc: async (name, args) => {
    calls.push({ name, args });
    return { data: [revision], error: null };
  } });
  const read = (actorUserId: string | null, target: ReturnType<typeof createSupabaseChartRevisionsGateway>, input: { encounterId?: string; chartId?: string } = { encounterId, chartId: "chart-revisions" }) =>
    listChartRevisions({ workspaceId, actorUserId, permissionAdapter: reopenPermissionAdapter, gateway: target, input });
  expect(await read(reopenActors.author, gateway))
    .toMatchObject({ ok: true, revisions: [revision], reopenAccess: { chartUpdate: true, administersCharts: false } });
  expect(calls).toEqual([{ name: "clair_list_chart_revisions", args: {
    p_workspace_id: workspaceId, p_encounter_id: encounterId, p_chart_id: "chart-revisions" } }]);
  for (const actorUserId of [reopenActors.legacyAdmin, reopenActors.owner, reopenActors.admin, reopenActors.director]) {
    expect(await read(actorUserId, gateway), actorUserId)
      .toMatchObject({ ok: true, reopenAccess: { chartUpdate: true, administersCharts: true } });
  }
  expect(await read(reopenActors.frontDesk, gateway))
    .toMatchObject({ ok: true, reopenAccess: { chartUpdate: false, administersCharts: false } });
  const denied = { listRevisions: async () => { throw new Error("denied read must not reach the gateway"); } };
  expect(await read(null, denied)).toMatchObject({ ok: false, status: 401 });
  expect(await read("user-not-a-member", denied)).toMatchObject({ ok: false, status: 403 });
  expect(await read(reopenActors.author, denied, { encounterId })).toMatchObject({ ok: false, status: 400, error: "invalid_input" });
  const invalidKind = createSupabaseChartRevisionsGateway({ rpc: async () => ({ data: [{ ...revision, kind: "other" }], error: null }) });
  expect(await read(reopenActors.author, invalidKind)).toMatchObject({ ok: false, status: 500, error: "db_read_failed" });
  const missingChart = createSupabaseChartRevisionsGateway({ rpc: async () => ({ data: null, error: { message: "chart_unavailable" } }) });
  expect(await read(reopenActors.author, missingChart)).toMatchObject({ ok: false, status: 409, denialReason: "chart_unavailable" });
});
