import { resolveWorkspacePermission, type WorkspacePermissionAdapter, type WorkspacePermissionResolution } from "@/features/auth/permission-resolver";
import { emitLiveMutationAuditEvent, type LiveMutationAuditOptions } from "@/features/audit/server-mutation-audit-core";
import { getMockChartDiagnosisAssessments } from "@/features/chart/server-diagnosis-persistence-core";
import {
  createDemoChartSoapPermissionAdapter,
  createMockEncounterChart,
  getMockEncounterCharts,
  mapChartSoapConflict,
  mapSoapNote,
  putMockEncounterChart,
} from "@/features/chart/server-soap-note-persistence-core";
import { mockEncounters, mockWaitingQueueEntries } from "@/mocks/emr-domain";
import type { Encounter, SoapNote, WaitingQueueEntry } from "@/types/emr-domain";

export type EncounterChartsInput = {
  encounterId?: string;
  chartId?: string;
  creationRequestId?: string;
  clinicalAt?: string;
  expectedUpdatedAt?: string;
  reason?: string;
};
type ChartOperation = "list" | "create" | "ensure" | "sign" | "reopen";
type ChartGatewayInput = {
  operation: ChartOperation;
  workspaceId: string;
  actorUserId: string;
  actorDisplayName?: string;
  /** Owner/admin role, legacy hospital_admin, or 병원장. The database decides from its own rows. */
  actorAdministersCharts?: boolean;
  encounterId: string;
  chartId?: string;
  creationRequestId?: string;
  clinicalAt?: string;
  expectedUpdatedAt?: string;
  reason?: string;
  requestId?: string | null;
};
export type EncounterChartsResult =
  | { ok: true; status: 200; charts?: SoapNote[]; chart?: SoapNote; auditRecorded?: boolean }
  | { ok: false; status: 400 | 401 | 403 | 409 | 500; denialReason?: string; error?: string };
type GatewayResult = EncounterChartsResult & { auditHandledBy?: string; auditEventId?: string; idempotentReplay?: boolean };
export type EncounterChartsGateway = { execute(input: ChartGatewayInput): Promise<GatewayResult> };

const reopenReasonMaxLength = 2000;

export async function manageEncounterCharts({
  operation, workspaceId, actorUserId, input,
  permissionAdapter = createDemoChartSoapPermissionAdapter(),
  gateway = createMockEncounterChartsGateway(), auditGateway, auditRequestId,
}: {
  operation: ChartOperation; workspaceId: string; actorUserId: string | null; input: EncounterChartsInput;
  permissionAdapter?: WorkspacePermissionAdapter; gateway?: EncounterChartsGateway;
  auditGateway?: LiveMutationAuditOptions["auditGateway"]; auditRequestId?: string | null;
}): Promise<EncounterChartsResult> {
  const encounterId = normalize(input.encounterId);
  const chartId = normalize(input.chartId);
  const creationRequestId = normalize(input.creationRequestId);
  const clinicalAt = normalize(input.clinicalAt);
  const expectedUpdatedAt = normalize(input.expectedUpdatedAt);
  const reason = normalize(input.reason);
  const needsChartToken = operation === "sign" || operation === "reopen";
  if (!encounterId || (operation === "create" && (!creationRequestId || !isUuid(creationRequestId)))
    || (needsChartToken && (!chartId || !expectedUpdatedAt || !validDate(expectedUpdatedAt)))
    || (clinicalAt !== undefined && !validDate(clinicalAt))
    || (input.reason !== undefined && typeof input.reason !== "string")) {
    return { ok: false, status: 400, error: "invalid_input" };
  }
  if (operation === "reopen" && (!reason || reason.length > reopenReasonMaxLength)) {
    return { ok: false, status: 400, denialReason: "reopen_reason_required" };
  }
  const permission = resolveWorkspacePermission(permissionAdapter, {
    sessionUserId: actorUserId, workspaceId,
    requiredPermission: operation === "list" ? "chart:view" : "chart:update",
  });
  if (!permission.allowed || !actorUserId) return {
    ok: false, status: permission.denialReason === "unauthenticated" || !actorUserId ? 401 : 403,
    denialReason: permission.denialReason ?? "permission_missing",
  };
  const result = await gateway.execute({ operation, workspaceId, actorUserId, encounterId,
    actorDisplayName: permissionAdapter.users.find((user) => user.id === actorUserId)?.displayName,
    actorAdministersCharts: operation === "reopen" ? administersCharts(permission) : undefined,
    chartId, creationRequestId, clinicalAt, expectedUpdatedAt, reason: operation === "reopen" ? reason : undefined,
    requestId: auditRequestId });
  if (!result.ok || operation === "list") return result;
  if (!result.chart) return { ok: false, status: 500, error: "db_write_failed" };
  if (result.idempotentReplay) return { ok: true, status: 200, chart: result.chart, auditRecorded: false };
  let auditRecorded = result.auditHandledBy === "database_transaction" && result.auditRecorded === true
    && Boolean(result.auditEventId);
  if (!auditRecorded) {
    const audit = await emitLiveMutationAuditEvent({ auditGateway, input: {
      workspaceId, actorUserId, eventType: "chart.soap_saved", targetType: "soap_note",
      targetId: result.chart.id, encounterId, requestId: auditRequestId,
      after: { mode: operation === "create" ? "created" : operation === "reopen" ? "reopened" : "signed", chartId: result.chart.id },
      metadata: { source: "encounter-charts" },
    } });
    if (!audit.ok) return { ok: false, status: 500, error: "db_write_failed" };
    auditRecorded = true;
  }
  return { ok: true, status: 200, chart: result.chart, auditRecorded };
}

// Draft 4.2: owner/admin permission roles, legacy hospital_admin, and 병원장 may
// reopen any chart. The encounter's 주치의 and the chart's 진료의 are checked
// against the encounter and chart rows.
function administersCharts(permission: WorkspacePermissionResolution) {
  return permission.assignedRoles.includes("hospital_admin")
    || permission.assignedPermissionRole?.roleType === "owner"
    || permission.assignedPermissionRole?.roleType === "admin"
    || permission.jobPosition?.key === "hospital_director";
}

export type EncounterChartsRpcClient = {
  rpc(name: "clair_list_encounter_charts" | "clair_create_encounter_chart" | "clair_ensure_encounter_first_chart" | "clair_sign_encounter_chart" | "clair_reopen_encounter_chart",
    args: Record<string, string | null>): Promise<{ data: unknown; error: { message?: string } | null }>;
};
export function createSupabaseEncounterChartsGateway(client: EncounterChartsRpcClient): EncounterChartsGateway {
  return { async execute(input) {
    const args: Record<string, string | null> = { p_workspace_id: input.workspaceId, p_encounter_id: input.encounterId };
    let name: Parameters<EncounterChartsRpcClient["rpc"]>[0] = "clair_list_encounter_charts";
    if (input.operation === "create") {
      name = "clair_create_encounter_chart";
      Object.assign(args, { p_actor_user_id: input.actorUserId, p_creation_request_id: input.creationRequestId!, p_clinical_at: input.clinicalAt ?? null });
    } else if (input.operation === "ensure") {
      name = "clair_ensure_encounter_first_chart";
      Object.assign(args, { p_actor_user_id: input.actorUserId });
    } else if (input.operation === "sign") {
      name = "clair_sign_encounter_chart";
      Object.assign(args, { p_actor_user_id: input.actorUserId, p_chart_id: input.chartId!,
        p_expected_updated_at: input.expectedUpdatedAt!, p_request_id: input.requestId ?? null });
    } else if (input.operation === "reopen") {
      name = "clair_reopen_encounter_chart";
      Object.assign(args, { p_actor_user_id: input.actorUserId, p_chart_id: input.chartId!, p_reason: input.reason ?? null,
        p_expected_updated_at: input.expectedUpdatedAt!, p_request_id: input.requestId ?? null });
    }
    const { data, error } = await client.rpc(name, args);
    if (error) {
      if (error.message?.includes("chart_reopen_not_allowed")) return { ok: false, status: 403, denialReason: "chart_reopen_not_allowed" };
      if (error.message?.includes("reopen_reason_required")) return { ok: false, status: 400, denialReason: "reopen_reason_required" };
      const reason = mapChartSoapConflict(error.message);
      if (reason) return { ok: false, status: 409, denialReason: reason };
      if (/unauthenticated|actor_mismatch|permission_missing|workspace_membership_missing/.test(error.message ?? "")) {
        return { ok: false, status: 403, denialReason: "permission_missing" };
      }
      return { ok: false, status: 500, error: input.operation === "list" ? "db_read_failed" : "db_write_failed" };
    }
    if (input.operation === "list") {
      if (!Array.isArray(data)) return { ok: false, status: 500, error: "db_read_failed" };
      const charts = data.map(mapSoapNote);
      if (charts.some((note) => !note)) return { ok: false, status: 500, error: "db_read_failed" };
      return { ok: true, status: 200, charts: charts as SoapNote[] };
    }
    const chart = mapSoapNote(data);
    if (!chart) return { ok: false, status: 500, error: "db_write_failed" };
    const audit = data as { auditEventId?: string; idempotentReplay?: boolean };
    return { ok: true, status: 200, chart, auditHandledBy: "database_transaction", auditRecorded: true, auditEventId: audit.auditEventId, idempotentReplay: audit.idempotentReplay };
  } };
}

export function createMockEncounterChartsGateway(
  dataset: { encounters: Encounter[]; waitingQueueEntries: WaitingQueueEntry[] } = {
    encounters: mockEncounters, waitingQueueEntries: mockWaitingQueueEntries,
  },
): EncounterChartsGateway {
  const project = (encounter: Encounter, actorUserId: string) =>
    syncMockConsultationChartProgress(dataset.waitingQueueEntries, encounter, actorUserId);
  return { async execute(input) {
    const encounter = dataset.encounters.find((row) => row.workspaceId === input.workspaceId && row.id === input.encounterId);
    if (!encounter || encounter.status === "cancelled") return { ok: false, status: 409, denialReason: "encounter_unavailable" };
    const charts = getMockEncounterCharts(input.workspaceId, input.encounterId);
    if (input.operation === "list") return { ok: true, status: 200, charts };
    if (encounter.status !== "in_consultation" && encounter.status !== "ordered") return { ok: false, status: 409, denialReason: "stale_status" };
    if (input.operation === "create") {
      const chart = createMockEncounterChart(input.workspaceId, input.encounterId, input.actorUserId, input.creationRequestId!, input.clinicalAt, input.actorDisplayName);
      if (chart.authorUserId !== input.actorUserId) return { ok: false, status: 403, denialReason: "actor_mismatch" };
      project(encounter, input.actorUserId);
      return { ok: true, status: 200, chart };
    }
    if (input.operation === "ensure") {
      const existing = charts.at(-1);
      if (existing) return { ok: true, status: 200, chart: existing, idempotentReplay: true };
      const chart = createMockEncounterChart(
        input.workspaceId, input.encounterId, input.actorUserId, `initial-${input.encounterId}`, undefined, input.actorDisplayName,
      );
      project(encounter, input.actorUserId);
      return { ok: true, status: 200, chart };
    }
    const chart = charts.find((row) => row.id === input.chartId);
    if (!chart) return { ok: false, status: 409, denialReason: "chart_unavailable" };
    const completed = chart.status === "signed" || chart.status === "amended";
    if (input.operation === "reopen") {
      // Mirrors public.clair_reopen_encounter_chart.
      if (!completed) return { ok: true, status: 200, chart, idempotentReplay: true };
      const allowed = input.actorAdministersCharts === true || chart.authorUserId === input.actorUserId
        || encounter.primaryVeterinarianId === input.actorUserId;
      if (!allowed) return { ok: false, status: 403, denialReason: "chart_reopen_not_allowed" };
      if (chart.updatedAt !== input.expectedUpdatedAt) return { ok: false, status: 409, denialReason: "soap_note_conflict" };
      const reason = input.reason?.trim() ?? "";
      if (!reason || reason.length > reopenReasonMaxLength) return { ok: false, status: 400, denialReason: "reopen_reason_required" };
      const timestamp = new Date(Math.max(Date.now(), Date.parse(chart.updatedAt) + 1)).toISOString();
      appendMockChartRevision(input.workspaceId, chart.id, {
        kind: "reopen", reason, changedByUserId: input.actorUserId,
        changedByDisplayName: input.actorDisplayName ?? null, createdAt: timestamp,
        snapshot: createMockChartRevisionSnapshot(input.workspaceId, chart),
      });
      const reopened: SoapNote = { ...chart, status: "autosaved", signedAt: undefined, updatedAt: timestamp };
      putMockEncounterChart(input.workspaceId, reopened);
      project(encounter, input.actorUserId);
      return { ok: true, status: 200, chart: reopened };
    }
    if (completed) {
      // A replay also repairs the projection, as the database does.
      project(encounter, input.actorUserId);
      return { ok: true, status: 200, chart, idempotentReplay: true };
    }
    if (chart.updatedAt !== input.expectedUpdatedAt) return { ok: false, status: 409, denialReason: "soap_note_conflict" };
    const timestamp = new Date(Math.max(Date.now(), Date.parse(chart.updatedAt) + 1)).toISOString();
    const signed: SoapNote = { ...chart, status: "signed", signedAt: timestamp, updatedAt: timestamp };
    putMockEncounterChart(input.workspaceId, signed);
    project(encounter, input.actorUserId);
    return { ok: true, status: 200, chart: signed };
  } };
}

// Mirrors private.clair_sync_consultation_chart_progress: chart state is
// projected onto the consultation queue entry and encounter.chartCompletedAt.
function syncMockConsultationChartProgress(
  waitingQueueEntries: WaitingQueueEntry[], encounter: Encounter, actorUserId: string,
) {
  if (encounter.status === "waiting" || encounter.status === "cancelled") return;
  const charts = getMockEncounterCharts(encounter.workspaceId, encounter.id);
  if (charts.length === 0) return;
  const queueEntry = waitingQueueEntries.find((row) => row.workspaceId === encounter.workspaceId
    && row.encounterId === encounter.id && row.queueType === "consultation" && row.status !== "cancelled");
  const timestamp = new Date().toISOString();
  if (charts.every((chart) => chart.status === "signed" || chart.status === "amended")) {
    if (queueEntry && (queueEntry.status === "in_progress" || queueEntry.status === "called")) {
      queueEntry.status = "done";
      queueEntry.finishedAt ??= timestamp;
    }
    if (!encounter.chartCompletedAt) {
      encounter.chartCompletedAt = timestamp;
      encounter.chartCompletedByUserId = actorUserId;
      encounter.updatedAt = timestamp;
    }
  } else if (encounter.status === "in_consultation" || encounter.status === "ordered") {
    if (queueEntry?.status === "done") {
      queueEntry.status = "in_progress";
      queueEntry.finishedAt = undefined;
    }
    if (encounter.chartCompletedAt || encounter.chartCompletedByUserId) {
      encounter.chartCompletedAt = undefined;
      encounter.chartCompletedByUserId = undefined;
      encounter.updatedAt = timestamp;
    }
  }
}

// ---------------------------------------------------------------------------
// Chart revisions (public.clair_list_chart_revisions)
// ---------------------------------------------------------------------------

export type ChartRevisionKind = "reopen" | "late_edit" | "amendment";
export type ChartRevision = {
  id: string;
  revisionNo: number;
  kind: ChartRevisionKind;
  reason: string | null;
  changedByUserId: string | null;
  changedByDisplayName: string | null;
  createdAt: string;
  /** The stored chart row in snake_case plus `diagnosis_assessments`. */
  snapshot: Record<string, unknown>;
};
export type ChartRevisionsInput = { encounterId?: string; chartId?: string };
export type ChartRevisionsResult =
  | {
      ok: true; status: 200; revisions: ChartRevision[];
      /** A display hint only: the reopen RPC decides. 주치의 and 진료의 are checked by the client from the rows it shows. */
      reopenAccess: { chartUpdate: boolean; administersCharts: boolean };
    }
  | { ok: false; status: 400 | 401 | 403 | 409 | 500; denialReason?: string; error?: string };
type ChartRevisionsGatewayResult =
  | { ok: true; revisions: ChartRevision[] }
  | { ok: false; status: 403 | 409 | 500; denialReason?: string; error?: string };
export type ChartRevisionsGateway = {
  listRevisions(input: { workspaceId: string; encounterId: string; chartId: string }): Promise<ChartRevisionsGatewayResult>;
};

export async function listChartRevisions({
  workspaceId, actorUserId, input,
  permissionAdapter = createDemoChartSoapPermissionAdapter(),
  gateway = createMockChartRevisionsGateway(),
}: {
  workspaceId: string; actorUserId: string | null; input: ChartRevisionsInput;
  permissionAdapter?: WorkspacePermissionAdapter; gateway?: ChartRevisionsGateway;
}): Promise<ChartRevisionsResult> {
  const encounterId = normalize(input.encounterId);
  const chartId = normalize(input.chartId);
  if (!encounterId || !chartId) return { ok: false, status: 400, error: "invalid_input" };
  const permission = resolveWorkspacePermission(permissionAdapter, {
    sessionUserId: actorUserId, workspaceId, requiredPermission: "chart:view",
  });
  if (!permission.allowed || !actorUserId) return {
    ok: false, status: permission.denialReason === "unauthenticated" || !actorUserId ? 401 : 403,
    denialReason: permission.denialReason ?? "permission_missing",
  };
  const result = await gateway.listRevisions({ workspaceId, encounterId, chartId });
  if (!result.ok) return result;
  return {
    ok: true, status: 200, revisions: result.revisions,
    reopenAccess: {
      chartUpdate: permission.effectivePermissionIds.includes("chart:update"),
      administersCharts: administersCharts(permission),
    },
  };
}

export type ChartRevisionsRpcClient = {
  rpc(name: "clair_list_chart_revisions", args: { p_workspace_id: string; p_encounter_id: string; p_chart_id: string }):
    Promise<{ data: unknown; error: { message?: string } | null }>;
};
export function createSupabaseChartRevisionsGateway(client: ChartRevisionsRpcClient): ChartRevisionsGateway {
  return { async listRevisions({ workspaceId, encounterId, chartId }) {
    const { data, error } = await client.rpc("clair_list_chart_revisions", {
      p_workspace_id: workspaceId, p_encounter_id: encounterId, p_chart_id: chartId,
    });
    if (error) {
      const reason = mapChartSoapConflict(error.message);
      if (reason) return { ok: false, status: 409, denialReason: reason };
      if (/unauthenticated|actor_mismatch|permission_missing|workspace_membership_missing/.test(error.message ?? "")) {
        return { ok: false, status: 403, denialReason: "permission_missing" };
      }
      return { ok: false, status: 500, error: "db_read_failed" };
    }
    if (!Array.isArray(data)) return { ok: false, status: 500, error: "db_read_failed" };
    const revisions = data.map(mapChartRevision);
    if (revisions.some((revision) => !revision)) return { ok: false, status: 500, error: "db_read_failed" };
    return { ok: true, revisions: revisions as ChartRevision[] };
  } };
}

const chartRevisionKinds = new Set<string>(["reopen", "late_edit", "amendment"]);
export function mapChartRevision(value: unknown): ChartRevision | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.revisionNo !== "number" || typeof row.kind !== "string"
    || !chartRevisionKinds.has(row.kind) || typeof row.createdAt !== "string"
    || !row.snapshot || typeof row.snapshot !== "object" || Array.isArray(row.snapshot)) return null;
  const text = (field: unknown) => typeof field === "string" && field.trim() ? field : null;
  return {
    id: row.id, revisionNo: row.revisionNo, kind: row.kind as ChartRevisionKind,
    reason: text(row.reason), changedByUserId: text(row.changedByUserId),
    changedByDisplayName: text(row.changedByDisplayName), createdAt: row.createdAt,
    snapshot: row.snapshot as Record<string, unknown>,
  };
}

const mockChartRevisionStore = new Map<string, ChartRevision[]>();
function appendMockChartRevision(workspaceId: string, chartId: string, revision: Omit<ChartRevision, "id" | "revisionNo">) {
  const key = `${workspaceId}:${chartId}`;
  const current = mockChartRevisionStore.get(key) ?? [];
  const revisionNo = current.reduce((max, row) => Math.max(max, row.revisionNo), 0) + 1;
  mockChartRevisionStore.set(key, [...current, { ...revision, id: crypto.randomUUID(), revisionNo }]);
}
// Mirrors private.clair_chart_revision_snapshot: the chart row in snake_case and
// the chart's diagnosis assessments. The row stores the scopes of a version 2
// document (the blocks of a version 1 document) beside the schema version.
function createMockChartRevisionSnapshot(workspaceId: string, chart: SoapNote): Record<string, unknown> {
  const document = chart.blockDocument;
  return {
    id: chart.id, workspace_id: workspaceId, encounter_id: chart.encounterId, author_user_id: chart.authorUserId ?? null,
    subjective: chart.subjective ?? "", objective: chart.objective ?? "", assessment: chart.assessment ?? "", plan: chart.plan ?? "",
    block_document: document ? (document.schemaVersion === 2 ? document.scopes : document.blocks) : null,
    block_document_schema_version: document?.schemaVersion ?? null, status: chart.status, signed_at: chart.signedAt ?? null,
    autosaved_at: chart.autosavedAt ?? null, clinical_at: chart.clinicalAt ?? chart.createdAt,
    created_at: chart.createdAt, updated_at: chart.updatedAt,
    diagnosis_assessments: getMockChartDiagnosisAssessments(workspaceId, chart.encounterId, chart.id),
  };
}

export function createMockChartRevisionsGateway(
  encounters: Encounter[] = mockEncounters,
): ChartRevisionsGateway {
  return { async listRevisions({ workspaceId, encounterId, chartId }) {
    const encounter = encounters.find((row) => row.workspaceId === workspaceId && row.id === encounterId);
    if (!encounter || encounter.status === "cancelled") return { ok: false, status: 409, denialReason: "encounter_unavailable" };
    if (!getMockEncounterCharts(workspaceId, encounterId).some((chart) => chart.id === chartId)) {
      return { ok: false, status: 409, denialReason: "chart_unavailable" };
    }
    const revisions = [...(mockChartRevisionStore.get(`${workspaceId}:${chartId}`) ?? [])]
      .sort((a, b) => b.revisionNo - a.revisionNo);
    return { ok: true, revisions };
  } };
}

function normalize(value: unknown) { return typeof value === "string" && value.trim() ? value.trim() : undefined; }
function validDate(value: string) { return !Number.isNaN(Date.parse(value)); }
function isUuid(value: string) { return /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value); }
