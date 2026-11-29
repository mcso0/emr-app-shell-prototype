import { expect, test } from "@playwright/test";
import { createMockEncounterChartsGateway, createSupabaseEncounterChartsGateway, manageEncounterCharts } from "../src/features/chart/server-encounter-charts-core";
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
