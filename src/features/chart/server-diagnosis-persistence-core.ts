import { getMockEncounterCharts, putMockEncounterChart, mapSoapNote } from "@/features/chart/server-soap-note-persistence-core";
import {
  createMockWorkspacePermissionAdapter,
  resolveWorkspacePermission,
  type WorkspacePermissionAdapter,
  type WorkspacePermissionDenialReason,
} from "@/features/auth/permission-resolver";
import { mockDiagnoses, mockEncounters } from "@/mocks/emr-domain";
import type { Diagnosis, DiagnosisType, Encounter, SoapNote } from "@/types/emr-domain";

export type ChartDiagnosisRowInput = {
  id?: string;
  diagnosisCatalogId?: string;
  diagnosisText?: string;
  diagnosisType?: DiagnosisType;
  isClosed?: boolean;
  isPrimary?: boolean;
  sortOrder?: number;
};

export type ChartDiagnosisInput = {
  encounterId?: string;
  chartId?: string;
  expectedVersion?: string;
  assessedDiagnosisIds?: string[];
  diagnoses?: ChartDiagnosisRowInput[];
};

export type ChartDiagnosisRow = Diagnosis & {
  diagnosisCatalogRevision?: number;
  systemLabel?: string;
  diseaseGroupLabel?: string;
  isPrimary: boolean;
  sortOrder: number;
  updatedByUserId?: string;
  updatedAt: string;
};

export type ChartDiagnosisContext = { version?: string; assessments?: ChartDiagnosisRow[]; chart?: SoapNote };
export type ChartDiagnosisConflict = "encounter_unavailable" | "stale_status" | "chart_unavailable" | "chart_id_required" | "signed_chart_read_only" | "diagnoses_conflict";
export type ChartDiagnosisGatewayResult =
  | ({ ok: true; diagnoses: ChartDiagnosisRow[] } & ChartDiagnosisContext)
  | { ok: false; status: 409; denialReason: ChartDiagnosisConflict }
  | { ok: false; status: 500; error: "db_read_failed" | "db_write_failed" };

export type ChartDiagnosisGateway = {
  readDiagnoses(input: {
    encounterId: string;
    chartId?: string;
    workspaceId: string;
  }): Promise<ChartDiagnosisGatewayResult>;
  saveDiagnoses(input: {
    actorUserId: string;
    diagnoses: NormalizedDiagnosisRowInput[];
    encounterId: string;
    chartId?: string;
    expectedVersion?: string;
    assessedDiagnosisIds?: string[];
    workspaceId: string;
  }): Promise<ChartDiagnosisGatewayResult>;
};

type NormalizedDiagnosisRowInput = Required<
  Pick<
    ChartDiagnosisRowInput,
    "diagnosisText" | "diagnosisType" | "isClosed" | "isPrimary" | "sortOrder"
  >
> &
  Pick<ChartDiagnosisRowInput, "diagnosisCatalogId" | "id">;

export type ChartDiagnosisReadResult =
  | {
      ok: true;
      status: 200;
      diagnoses: ChartDiagnosisRow[];
      version?: string;
      assessments?: ChartDiagnosisRow[];
      chart?: SoapNote;
      enforcedBy: "chart-diagnosis-persistence";
    }
  | {
      ok: false;
      status: 400;
      error: "invalid_input";
      fieldErrors: Partial<Record<"encounterId", string>>;
    }
  | { ok: false; status: 401 | 403; denialReason: WorkspacePermissionDenialReason }
  | { ok: false; status: 409; denialReason: ChartDiagnosisConflict }
  | { ok: false; status: 500; error: "db_read_failed" | "supabase_client_missing" };

export type ChartDiagnosisSaveResult =
  | {
      ok: true;
      status: 200;
      diagnoses: ChartDiagnosisRow[];
      version?: string;
      assessments?: ChartDiagnosisRow[];
      chart?: SoapNote;
      enforcedBy: "chart-diagnosis-persistence";
    }
  | {
      ok: false;
      status: 400;
      error: "invalid_input";
      fieldErrors: Partial<Record<"diagnoses" | "encounterId", string>>;
    }
  | { ok: false; status: 401 | 403; denialReason: WorkspacePermissionDenialReason }
  | { ok: false; status: 409; denialReason: ChartDiagnosisConflict }
  | { ok: false; status: 500; error: "db_write_failed" | "supabase_client_missing" };

const mockAssessmentStore = new Map<string, ChartDiagnosisRow[]>();
const mockAssessmentRevisionStore = new Map<string, number>();
const mockDiagnosisStore = new Map<string, ChartDiagnosisRow[]>();
const diagnosisTypes = new Set<DiagnosisType>(["confirmed", "differential", "suspected"]);

/** The chart's mock assessments, for the mock revision snapshot. */
export function getMockChartDiagnosisAssessments(workspaceId: string, encounterId: string, chartId: string) {
  return mockAssessmentStore.get(buildAssessmentKey(workspaceId, encounterId, chartId)) ?? [];
}

export async function readChartDiagnoses({
  actorUserId,
  encounterId,
  chartId,
  gateway = createMockChartDiagnosisGateway(),
  permissionAdapter = createDemoChartDiagnosisPermissionAdapter(),
  workspaceId,
}: {
  actorUserId: string | null;
  encounterId: string | null | undefined;
  chartId?: string | null;
  gateway?: Pick<ChartDiagnosisGateway, "readDiagnoses">;
  permissionAdapter?: WorkspacePermissionAdapter;
  workspaceId: string;
}): Promise<ChartDiagnosisReadResult> {
  const normalizedEncounterId = trimToUndefined(encounterId);

  if (!normalizedEncounterId) {
    return {
      ok: false,
      status: 400,
      error: "invalid_input",
      fieldErrors: { encounterId: "진료 차트를 선택해 주세요." },
    };
  }

  const permission = resolveWorkspacePermission(permissionAdapter, {
    sessionUserId: actorUserId,
    workspaceId,
    requiredPermission: "chart:view",
  });

  if (!permission.allowed) {
    return {
      ok: false,
      status: permission.denialReason === "unauthenticated" ? 401 : 403,
      denialReason: permission.denialReason ?? "permission_missing",
    };
  }

  const result = await gateway.readDiagnoses({
    chartId: trimToUndefined(chartId),
    encounterId: normalizedEncounterId,
    workspaceId,
  });

  if (!result.ok) {
    if (result.status === 409 && result.denialReason === "encounter_unavailable") {
      return result;
    }
    return { ok: false, status: 500, error: "db_read_failed" };
  }

  return {
    ok: true,
    status: 200,
    diagnoses: result.diagnoses,
    version: result.version, assessments: result.assessments, chart: result.chart,
    enforcedBy: "chart-diagnosis-persistence",
  };
}

export async function saveChartDiagnoses({
  actorUserId,
  gateway = createMockChartDiagnosisGateway(),
  input,
  permissionAdapter = createDemoChartDiagnosisPermissionAdapter(),
  workspaceId,
}: {
  actorUserId: string | null;
  gateway?: Pick<ChartDiagnosisGateway, "saveDiagnoses">;
  input: ChartDiagnosisInput;
  permissionAdapter?: WorkspacePermissionAdapter;
  workspaceId: string;
}): Promise<ChartDiagnosisSaveResult> {
  const normalized = normalizeDiagnosisInput(input);
  const validation = validateDiagnosisInput(normalized);

  if (!validation.valid) {
    return {
      ok: false,
      status: 400,
      error: "invalid_input",
      fieldErrors: validation.fieldErrors,
    };
  }

  const permission = resolveWorkspacePermission(permissionAdapter, {
    sessionUserId: actorUserId,
    workspaceId,
    requiredPermission: "chart:update",
  });

  if (!permission.allowed) {
    return {
      ok: false,
      status: permission.denialReason === "unauthenticated" ? 401 : 403,
      denialReason: permission.denialReason ?? "permission_missing",
    };
  }

  const result = await gateway.saveDiagnoses({
    actorUserId: actorUserId ?? "",
    diagnoses: normalized.diagnoses,
    chartId: normalized.chartId, expectedVersion: normalized.expectedVersion, assessedDiagnosisIds: normalized.assessedDiagnosisIds,
    encounterId: normalized.encounterId,
    workspaceId,
  });

  if (!result.ok) {
    if (result.status === 409) return result;
    return { ok: false, status: 500, error: "db_write_failed" };
  }

  return {
    ok: true,
    status: 200,
    diagnoses: result.diagnoses,
    version: result.version, assessments: result.assessments, chart: result.chart,
    enforcedBy: "chart-diagnosis-persistence",
  };
}

export function createMockChartDiagnosisGateway(
  dataset: {
    diagnoses?: Diagnosis[];
    encounters?: Encounter[];
  } = {
    diagnoses: mockDiagnoses,
    encounters: mockEncounters,
  },
  now = () => new Date().toISOString()
): ChartDiagnosisGateway {
  const encounters = dataset.encounters ?? [];
  const seedDiagnoses = dataset.diagnoses ?? [];

  return {
    async readDiagnoses({ encounterId, chartId, workspaceId }) {
      const encounter = findEncounter(encounters, workspaceId, encounterId);
      if (!encounter) return { ok: false, status: 409, denialReason: "encounter_unavailable" };

      const charts = getMockEncounterCharts(workspaceId, encounterId);
      if (chartId && !charts.some((chart) => chart.id === chartId)) return { ok: false, status: 409, denialReason: "chart_unavailable" };
      const rows = getStoredOrSeedDiagnoses({ encounterId, seedDiagnoses, workspaceId });
      const assessmentKey = chartId
        ? buildAssessmentKey(workspaceId, encounterId, chartId)
        : undefined;
      return {
        ok: true,
        ...(assessmentKey ? {
          version: buildMockDiagnosisVersion(rows, assessmentKey),
          assessments: mockAssessmentStore.get(assessmentKey) ?? [],
        } : {}),
        diagnoses: rows,
      };
    },
    async saveDiagnoses({ actorUserId, diagnoses, encounterId, chartId, expectedVersion, assessedDiagnosisIds, workspaceId }) {
      const encounter = findEncounter(encounters, workspaceId, encounterId);
      if (!encounter) return { ok: false, status: 409, denialReason: "encounter_unavailable" };
      if (!canMutateChart(encounter)) return { ok: false, status: 409, denialReason: "stale_status" };

      const existingRows = getStoredOrSeedDiagnoses({
        encounterId,
        seedDiagnoses,
        workspaceId,
      });
      const charts = getMockEncounterCharts(workspaceId, encounterId);
      const chart = charts.find((row) => row.id === chartId);
      if (!chartId && charts.length > 1) return { ok: false, status: 409, denialReason: "chart_id_required" };
      if (chartId && !chart) return { ok: false, status: 409, denialReason: "chart_unavailable" };
      if (chart?.status === "signed" || chart?.status === "amended") return { ok: false, status: 409, denialReason: "signed_chart_read_only" };
      const assessmentKey = chartId
        ? buildAssessmentKey(workspaceId, encounterId, chartId)
        : undefined;
      if (
        assessmentKey &&
        expectedVersion !== buildMockDiagnosisVersion(existingRows, assessmentKey)
      ) return { ok: false, status: 409, denialReason: "diagnoses_conflict" };
      const timestamp = now();
      const submittedRows = diagnoses.map((diagnosis) => {
        const existing = diagnosis.id
          ? existingRows.find((row) => row.id === diagnosis.id)
          : diagnosis.diagnosisCatalogId
            ? existingRows.find(
                (row) =>
                  row.diagnosisCatalogId === diagnosis.diagnosisCatalogId,
              )
            : existingRows.find(
                (row) => row.diagnosisText === diagnosis.diagnosisText,
              );

        return {
          id: diagnosis.id ?? existing?.id ?? crypto.randomUUID(),
          encounterId,
          diagnosisCatalogId: diagnosis.diagnosisCatalogId,
          diagnosisText: diagnosis.diagnosisText,
          diagnosisType: diagnosis.diagnosisType,
          closedAt: diagnosis.isClosed
            ? existing?.closedAt ?? timestamp
            : undefined,
          closedByUserId: diagnosis.isClosed
            ? existing?.closedByUserId ?? actorUserId
            : undefined,
          isPrimary: diagnosis.isPrimary,
          sortOrder: diagnosis.sortOrder,
          createdByUserId: existing?.createdByUserId ?? actorUserId,
          updatedByUserId: actorUserId,
          createdAt: existing?.createdAt ?? timestamp,
          updatedAt: timestamp,
        } satisfies ChartDiagnosisRow;
      });
      const submittedIds = new Set(submittedRows.map((row) => row.id));
      const submittedCatalogIds = new Set(
        submittedRows.flatMap((row) =>
          row.diagnosisCatalogId ? [row.diagnosisCatalogId] : [],
        ),
      );
      const rows = chart
        ? [
            ...existingRows.filter(
              (row) =>
                !submittedIds.has(row.id) &&
                (!row.diagnosisCatalogId ||
                  !submittedCatalogIds.has(row.diagnosisCatalogId)),
            ),
            ...submittedRows,
          ].map((row, index) => ({ ...row, sortOrder: index }))
        : submittedRows;

      mockDiagnosisStore.set(buildDiagnosisKey(workspaceId, encounterId), rows);

      if (chart) {
        const assessmentIds = new Set(
          assessedDiagnosisIds ?? submittedRows.map((row) => row.id),
        );
        const assessments = structuredClone(
          rows.filter((row) => assessmentIds.has(row.id)),
        );
        const chartAssessmentKey = buildAssessmentKey(
          workspaceId,
          encounterId,
          chart.id,
        );
        const previousAssessments = mockAssessmentStore.get(chartAssessmentKey) ?? [];
        if (JSON.stringify(previousAssessments) !== JSON.stringify(assessments)) {
          mockAssessmentRevisionStore.set(
            chartAssessmentKey,
            (mockAssessmentRevisionStore.get(chartAssessmentKey) ?? 0) + 1,
          );
        }
        mockAssessmentStore.set(chartAssessmentKey, assessments);
        const nextChart = { ...chart, updatedAt: new Date(Math.max(Date.parse(timestamp), Date.parse(chart.updatedAt) + 1)).toISOString() };
        putMockEncounterChart(workspaceId, nextChart);
        return {
          ok: true,
          diagnoses: rows,
          assessments,
          version: buildMockDiagnosisVersion(rows, chartAssessmentKey),
          chart: nextChart,
        };
      }
      return { ok: true, diagnoses: rows };
    },
  };
}

export type SupabaseChartDiagnosisRpcClient = {
  rpc(functionName: "clair_get_chart_diagnosis_assessments", args: { p_workspace_id: string; p_encounter_id: string; p_chart_id: string }): Promise<{ data: unknown; error: { message?: string } | null }>;
  rpc(functionName: "clair_save_chart_diagnoses_v2", args: {
    p_workspace_id: string; p_actor_user_id: string; p_encounter_id: string; p_chart_id: string;
    p_diagnoses: NormalizedDiagnosisRowInput[]; p_expected_version: string | null; p_assessed_diagnosis_ids: string[] | null;
  }): Promise<{ data: unknown; error: { message?: string } | null }>;
  rpc(
    functionName: "clair_get_chart_diagnoses",
    args: {
      p_workspace_id: string;
      p_encounter_id: string;
    }
  ): Promise<{ data: unknown; error: { message?: string } | null }>;
  rpc(
    functionName: "clair_save_chart_diagnoses",
    args: {
      p_workspace_id: string;
      p_actor_user_id: string;
      p_encounter_id: string;
      p_diagnoses: Array<{
        diagnosisCatalogId?: string;
        diagnosisText: string;
        diagnosisType: DiagnosisType;
        id?: string;
        isClosed: boolean;
        isPrimary: boolean;
        sortOrder: number;
      }>;
    }
  ): Promise<{ data: unknown; error: { message?: string } | null }>;
};

export function createSupabaseChartDiagnosisGateway(
  client: SupabaseChartDiagnosisRpcClient
): ChartDiagnosisGateway {
  return {
    async readDiagnoses({ encounterId, chartId, workspaceId }) {
      const { data, error } = chartId
        ? await client.rpc("clair_get_chart_diagnosis_assessments", { p_workspace_id: workspaceId, p_encounter_id: encounterId, p_chart_id: chartId })
        : await client.rpc("clair_get_chart_diagnoses", {
        p_workspace_id: workspaceId,
        p_encounter_id: encounterId,
      });

      if (error) {
        const conflict = (["encounter_unavailable", "stale_status", "chart_unavailable", "chart_id_required", "signed_chart_read_only", "diagnoses_conflict"] as const).find((reason) => error.message?.includes(reason));
        if (conflict) return { ok: false, status: 409, denialReason: conflict };
        if (error.message?.includes("encounter_unavailable")) {
          return { ok: false, status: 409, denialReason: "encounter_unavailable" };
        }
        return { ok: false, status: 500, error: "db_read_failed" };
      }

      if (chartId) {
        const context = data as { diagnoses?: unknown; assessments?: unknown; version?: unknown; chart?: unknown } | null;
        if (!context || !Array.isArray(context.diagnoses) || !Array.isArray(context.assessments) || typeof context.version !== "string") {
          return { ok: false, status: 500, error: "db_read_failed" };
        }
        return { ok: true, diagnoses: mapDiagnosisRows(context.diagnoses), assessments: mapDiagnosisRows(context.assessments),
          version: context.version, chart: mapSoapNote(context.chart) ?? undefined };
      }
      return { ok: true, diagnoses: mapDiagnosisRows(data) };
    },
    async saveDiagnoses({ actorUserId, diagnoses, encounterId, chartId, expectedVersion, assessedDiagnosisIds, workspaceId }) {
      const args = {
        p_workspace_id: workspaceId,
        p_actor_user_id: actorUserId,
        p_encounter_id: encounterId,
        p_diagnoses: diagnoses.map((diagnosis) => ({
          id: normalizeUuidForRpc(diagnosis.id),
          diagnosisCatalogId: normalizeUuidForRpc(diagnosis.diagnosisCatalogId),
          diagnosisText: diagnosis.diagnosisText,
          diagnosisType: diagnosis.diagnosisType,
          isClosed: diagnosis.isClosed,
          isPrimary: diagnosis.isPrimary,
          sortOrder: diagnosis.sortOrder,
        })),
      };
      const { data, error } = chartId
        ? await client.rpc("clair_save_chart_diagnoses_v2", { ...args, p_chart_id: chartId,
          p_expected_version: expectedVersion ?? null, p_assessed_diagnosis_ids: assessedDiagnosisIds ?? null })
        : await client.rpc("clair_save_chart_diagnoses", args);

      if (error) {
        const conflict = (["encounter_unavailable", "stale_status", "chart_unavailable", "chart_id_required", "signed_chart_read_only", "diagnoses_conflict"] as const).find((reason) => error.message?.includes(reason));
        if (conflict) return { ok: false, status: 409, denialReason: conflict };
        if (error.message?.includes("encounter_unavailable")) {
          return { ok: false, status: 409, denialReason: "encounter_unavailable" };
        }
        if (error.message?.includes("stale_status")) {
          return { ok: false, status: 409, denialReason: "stale_status" };
        }
        return { ok: false, status: 500, error: "db_write_failed" };
      }

      if (chartId) {
        const context = data as { diagnoses?: unknown; assessments?: unknown; version?: unknown; chart?: unknown } | null;
        if (!context || !Array.isArray(context.diagnoses) || !Array.isArray(context.assessments) || typeof context.version !== "string") {
          return { ok: false, status: 500, error: "db_read_failed" };
        }
        return { ok: true, diagnoses: mapDiagnosisRows(context.diagnoses), assessments: mapDiagnosisRows(context.assessments),
          version: context.version, chart: mapSoapNote(context.chart) ?? undefined };
      }
      return { ok: true, diagnoses: mapDiagnosisRows(data) };
    },
  };
}

export function createDemoChartDiagnosisPermissionAdapter() {
  return createMockWorkspacePermissionAdapter({
    users: [
      { id: "playwright-default-session", status: "active", displayName: "Playwright Admin" },
      { id: "user-admin", status: "active", displayName: "송민재" },
      { id: "user-front-desk", status: "active", displayName: "최유나" },
      { id: "user-vet", status: "active", displayName: "이수지" },
      { id: "user-tech", status: "active", displayName: "송하윤" },
    ],
    memberships: [
      {
        id: "membership-playwright-admin",
        workspaceId: "clair-demo",
        userId: "playwright-default-session",
        roles: ["hospital_admin"],
        status: "active",
      },
      {
        id: "membership-admin",
        workspaceId: "clair-demo",
        userId: "user-admin",
        roles: ["hospital_admin"],
        status: "active",
      },
      {
        id: "membership-front-desk",
        workspaceId: "clair-demo",
        userId: "user-front-desk",
        roles: ["front_desk"],
        status: "active",
      },
      {
        id: "membership-vet",
        workspaceId: "clair-demo",
        userId: "user-vet",
        roles: ["vet"],
        status: "active",
      },
      {
        id: "membership-tech",
        workspaceId: "clair-demo",
        userId: "user-tech",
        roles: ["technician"],
        status: "active",
      },
    ],
  });
}

function findEncounter(encounters: Encounter[], workspaceId: string, encounterId: string) {
  return encounters.find(
    (encounter) =>
      encounter.id === encounterId &&
      encounter.workspaceId === workspaceId &&
      encounter.status !== "cancelled"
  );
}

function canMutateChart(encounter: Encounter) {
  return encounter.status === "in_consultation" || encounter.status === "ordered";
}

function getStoredOrSeedDiagnoses({
  encounterId,
  seedDiagnoses,
  workspaceId,
}: {
  encounterId: string;
  seedDiagnoses: Diagnosis[];
  workspaceId: string;
}) {
  const stored = mockDiagnosisStore.get(buildDiagnosisKey(workspaceId, encounterId));
  if (stored) return stored;

  return seedDiagnoses
    .filter((diagnosis) => diagnosis.encounterId === encounterId)
    .map((diagnosis, index) => ({
      ...diagnosis,
      isPrimary: diagnosis.isPrimary ?? index === 0,
      sortOrder: diagnosis.sortOrder ?? index,
      updatedByUserId: diagnosis.updatedByUserId,
      updatedAt: diagnosis.updatedAt ?? diagnosis.createdAt,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function buildDiagnosisKey(workspaceId: string, encounterId: string) {
  return `${workspaceId}:${encounterId}`;
}

function buildAssessmentKey(
  workspaceId: string,
  encounterId: string,
  chartId: string,
) {
  return `${workspaceId}:${encounterId}:${chartId}`;
}

function buildMockDiagnosisVersion(
  rows: ChartDiagnosisRow[],
  assessmentKey: string,
) {
  return JSON.stringify({
    assessmentRevision: mockAssessmentRevisionStore.get(assessmentKey) ?? 0,
    diagnoses: rows,
  });
}

function normalizeDiagnosisInput(input: ChartDiagnosisInput) {
  return {
    encounterId: trimToUndefined(input.encounterId) ?? "",
    chartId: trimToUndefined(input.chartId),
    expectedVersion: trimToUndefined(input.expectedVersion),
    assessedDiagnosisIds: Array.isArray(input.assessedDiagnosisIds) ? input.assessedDiagnosisIds.filter((id): id is string => typeof id === "string") : undefined,
    diagnoses: Array.isArray(input.diagnoses)
      ? input.diagnoses.map((row, index) => ({
          id: trimToUndefined(row.id),
          diagnosisCatalogId: trimToUndefined(row.diagnosisCatalogId),
          diagnosisText: normalizeField(row.diagnosisText),
          diagnosisType: diagnosisTypes.has(row.diagnosisType ?? "suspected")
            ? row.diagnosisType ?? "suspected"
            : "suspected",
          isClosed: row.isClosed === true,
          isPrimary: row.isPrimary === true,
          sortOrder: Number.isInteger(row.sortOrder) ? Number(row.sortOrder) : index,
        }))
      : [],
  };
}

function validateDiagnosisInput(input: ReturnType<typeof normalizeDiagnosisInput>) {
  const fieldErrors: Partial<Record<"diagnoses" | "encounterId", string>> = {};

  if (!input.encounterId) fieldErrors.encounterId = "진료 차트를 선택해 주세요.";
  if (input.diagnoses.length > 30) fieldErrors.diagnoses = "진단명은 최대 30개까지 저장할 수 있습니다.";

  const hasInvalidRow = input.diagnoses.some(
    (row) => !row.diagnosisText || row.diagnosisText.length > 500
  );
  if (hasInvalidRow) fieldErrors.diagnoses = "진단명을 확인해 주세요.";

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false as const, fieldErrors };
  }

  return { valid: true as const, fieldErrors: {} };
}

function normalizeField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function trimToUndefined(value?: string | null) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function normalizeUuidForRpc(value?: string) {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : undefined;
}

function mapDiagnosisRows(value: unknown): ChartDiagnosisRow[] {
  if (!Array.isArray(value)) return [];

  return value.reduce<ChartDiagnosisRow[]>((rows, item) => {
    const row = mapDiagnosisRow(item);
    if (row) rows.push(row);
    return rows;
  }, []);
}

function mapDiagnosisRow(value: unknown): ChartDiagnosisRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<ChartDiagnosisRow>;

  if (
    typeof row.id !== "string" ||
    typeof row.encounterId !== "string" ||
    typeof row.diagnosisText !== "string" ||
    typeof row.diagnosisType !== "string" ||
    typeof row.createdByUserId !== "string" ||
    typeof row.createdAt !== "string" ||
    typeof row.updatedAt !== "string"
  ) {
    return null;
  }

  return {
    id: row.id,
    encounterId: row.encounterId,
    diagnosisCatalogId: trimToUndefined(row.diagnosisCatalogId),
    diagnosisCatalogRevision:
      typeof row.diagnosisCatalogRevision === "number"
        ? row.diagnosisCatalogRevision
        : undefined,
    diagnosisText: row.diagnosisText,
    diagnosisType: row.diagnosisType as DiagnosisType,
    systemId: trimToUndefined(row.systemId),
    systemLabel: trimToUndefined(row.systemLabel),
    diseaseGroupLabel: trimToUndefined(row.diseaseGroupLabel),
    closedAt: trimToUndefined(row.closedAt),
    closedByUserId: trimToUndefined(row.closedByUserId),
    isPrimary: row.isPrimary === true,
    sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 0,
    createdByUserId: row.createdByUserId,
    updatedByUserId: trimToUndefined(row.updatedByUserId),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
