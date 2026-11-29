import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

import { createMockWorkspacePermissionAdapter } from "../src/features/auth/permission-resolver";
import {
  createSupabaseChartLiveQueueGateway,
  readChartLiveQueue,
  type SupabaseChartLiveQueueClient,
} from "../src/features/chart/server-chart-live-queue-core";
import { getChartQueueStatusId } from "../src/features/chart/data";
import type { Encounter, WaitingQueueEntry } from "../src/types/emr-domain";

const workspaceId = "clair-demo";
const firstEncounter: Encounter = {
  id: "19426000-0000-4000-8000-000000000001",
  workspaceId,
  patientId: "19421000-0000-4000-8000-000000000001",
  guardianId: "19420000-0000-4000-8000-000000000001",
  encounterNo: "E-DEN194-0001",
  primaryVeterinarianId: "19410000-0000-4000-8000-000000000001",
  status: "waiting",
  checkedInAt: "2026-05-30T00:00:00.000Z",
  createdAt: "2026-05-30T00:00:00.000Z",
  updatedAt: "2026-05-30T00:00:00.000Z",
};
const secondEncounter: Encounter = {
  ...firstEncounter,
  id: "19426000-0000-4000-8000-000000000002",
  patientId: "19421000-0000-4000-8000-000000000002",
  guardianId: "19420000-0000-4000-8000-000000000002",
  encounterNo: "E-DEN194-0002",
  primaryVeterinarianId: "19410000-0000-4000-8000-000000000002",
};
const billingEncounter: Encounter = {
  ...firstEncounter,
  id: "19426000-0000-4000-8000-000000000099",
  encounterNo: "E-DEN194-BILL",
};
const queueEntry = (encounter: Encounter, queueType: WaitingQueueEntry["queueType"], sortOrder: number) =>
  ({
    id: `queue-${encounter.id}`,
    workspaceId,
    encounterId: encounter.id,
    queueType,
    status: "waiting",
    priority: "normal",
    sortOrder,
    enteredAt: "2026-05-30T01:00:00.000Z",
  }) satisfies WaitingQueueEntry;

test("chart live queue hydrates multiple live encounters without patient-specific bridges", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient(calls) as unknown as SupabaseChartLiveQueueClient,
  );

  const result = await gateway.listChartQueue({ workspaceId });

  expect(result).toMatchObject({
    ok: true,
    queue: [
      {
        encounter: { id: firstEncounter.id, encounterNo: "E-DEN194-0001" },
        patient: { name: "Kong Synthetic" },
        primaryGuardian: { name: "DEN-194 Guardian 01" },
        veterinarianName: "청담 원장",
      },
      {
        encounter: { id: secondEncounter.id, encounterNo: "E-DEN194-0002" },
        patient: { name: "Nabi Synthetic" },
        primaryGuardian: { name: "DEN-194 Guardian 02" },
        veterinarianName: "김도윤",
      },
    ],
  });
  expect(calls).toEqual([
    "rpc:clair_list_chart_queue:clair-demo:2026-05-01",
    "from:patients:clair-demo:19421000-0000-4000-8000-000000000001,19421000-0000-4000-8000-000000000002",
    "from:guardians:clair-demo:19420000-0000-4000-8000-000000000001,19420000-0000-4000-8000-000000000002",
    "from:users::19410000-0000-4000-8000-000000000001,19410000-0000-4000-8000-000000000002",
  ]);
});

test("chart live queue keeps the day's finished encounters as 완료 and drops cancelled ones", async () => {
  const finished = { ...firstEncounter, id: "19426000-0000-4000-8000-000000000010", status: "ready_for_billing" as const, chartCompletedAt: "2026-05-30T02:00:00.000Z" };
  const paid = { ...firstEncounter, id: "19426000-0000-4000-8000-000000000011", status: "completed" as const };
  const cancelled = { ...firstEncounter, id: "19426000-0000-4000-8000-000000000012", status: "cancelled" as const };
  const done = (encounter: Encounter, sortOrder: number) => ({ ...queueEntry(encounter, "consultation", sortOrder), status: "done" as const });
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient([], {
      embeddedProfiles: true,
      extraQueueRows: [
        { encounter: finished, queueEntry: done(finished, 4), patient: patientRows[0], primaryGuardian: guardianRows[0] },
        { encounter: paid, queueEntry: done(paid, 5), patient: patientRows[0], primaryGuardian: guardianRows[0] },
        { encounter: cancelled, queueEntry: done(cancelled, 6), patient: patientRows[0], primaryGuardian: guardianRows[0] },
      ],
    }) as unknown as SupabaseChartLiveQueueClient,
  );

  const result = await gateway.listChartQueue({ workspaceId });

  expect(result.ok && result.queue.map((record) => record.encounter.id)).toEqual([
    firstEncounter.id, secondEncounter.id, finished.id, paid.id,
  ]);
  expect(getChartQueueStatusId(finished, done(finished, 4))).toBe("completed");
  expect(getChartQueueStatusId(paid, done(paid, 5))).toBe("completed");
  expect(getChartQueueStatusId(firstEncounter, { status: "called" })).toBe("in_progress");
});

test("chart live queue passes the selected operating date to reception queue read", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient(calls) as unknown as SupabaseChartLiveQueueClient,
  );

  await gateway.listChartQueue({ workspaceId, date: "2026-06-25" });

  expect(calls[0]).toBe("rpc:clair_list_chart_queue:clair-demo:2026-06-25");
});

test("chart uses scoped embedded queue profiles when direct reads are forbidden and guardian is absent", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient(calls, { directProfileReadFails: true, embeddedProfiles: true, missingGuardian: true }) as unknown as SupabaseChartLiveQueueClient,
  );
  const result = await gateway.listChartQueue({ workspaceId });
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.queue).toHaveLength(2);
  expect(result.queue[0].patient.name).toBe("Kong Synthetic");
  expect(result.queue[1].patient.name).toBe("Nabi Synthetic");
  expect(result.queue[1].primaryGuardian).toBeUndefined();
  expect(calls.some((call) => /from:(patients|guardians)|patient_guardian_lookup/.test(call))).toBe(false);
});

test("legacy profile lookup tolerates an absent guardian and malformed rows", async () => {
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient([], { directProfileReadFails: true, missingGuardian: true, malformedLookup: true }) as unknown as SupabaseChartLiveQueueClient,
  );
  const result = await gateway.listChartQueue({ workspaceId });
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.queue).toHaveLength(2);
  expect(result.queue[1].primaryGuardian).toBeUndefined();
});

test("incomplete or foreign-workspace lookup fails instead of hiding a queued patient", async () => {
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient([], {
      directProfileReadFails: true,
      lookupRows: [
        { patient: patientRows[0], primaryGuardian: guardianRows[0] },
        { patient: { ...patientRows[1], workspace_id: "other-workspace" } },
      ],
    }) as unknown as SupabaseChartLiveQueueClient,
  );
  expect(await gateway.listChartQueue({ workspaceId })).toEqual({ ok: false, error: "db_read_failed" });
});

test("chart live queue falls back to reception profile lookup when direct profile read is blocked", async () => {
  const calls: string[] = [];
  const gateway = createSupabaseChartLiveQueueGateway(
    createFakeChartLiveQueueClient(calls, { directProfileReadFails: true }) as unknown as SupabaseChartLiveQueueClient,
  );

  const result = await gateway.listChartQueue({ workspaceId });

  expect(result).toMatchObject({
    ok: true,
    queue: [
      {
        encounter: { id: firstEncounter.id },
        patient: { name: "Kong Synthetic" },
        primaryGuardian: { name: "DEN-194 Guardian 01" },
      },
      {
        encounter: { id: secondEncounter.id },
        patient: { name: "Nabi Synthetic" },
        primaryGuardian: { name: "DEN-194 Guardian 02" },
      },
    ],
  });
  expect(calls).toEqual([
    "rpc:clair_list_chart_queue:clair-demo:2026-05-01",
    "from:patients:clair-demo:19421000-0000-4000-8000-000000000001,19421000-0000-4000-8000-000000000002",
    "from:guardians:clair-demo:19420000-0000-4000-8000-000000000001,19420000-0000-4000-8000-000000000002",
    "from:users::19410000-0000-4000-8000-000000000001,19410000-0000-4000-8000-000000000002",
    "rpc:clair_search_reception_patient_guardian_lookup:clair-demo",
  ]);
});

test("chart live queue read uses chart view permission and blocks fixture fallback in denied live scope", async () => {
  const denied = await readChartLiveQueue({
    actorUserId: "user-without-chart",
    gateway: {
      async listChartQueue() {
        throw new Error("gateway should not be called");
      },
    },
    permissionAdapter: createMockWorkspacePermissionAdapter({
      users: [{ id: "user-without-chart", status: "active" }],
      memberships: [
        {
          id: "membership-without-chart",
          workspaceId,
          userId: "user-without-chart",
          roles: ["front_desk"],
          status: "active",
        },
      ],
      permissionPolicies: [
        {
          workspaceId,
          role: "front_desk",
          permissionIds: ["reception:view"],
        },
      ],
    }),
    workspaceId,
  });

  expect(denied).toMatchObject({
    ok: false,
    status: 403,
    denialReason: "permission_missing",
  });
});

test("chart live queue route stays server-owned and separate from demo encounter bridge", () => {
  const routeSource = readFileSync(
    "src/app/api/workspaces/[workspaceId]/chart/live-queue/route.ts",
    "utf8",
  );
  const serverSource = readFileSync("src/features/chart/server-chart-live-queue.ts", "utf8");
  const coreSource = readFileSync(
    "src/features/chart/server-chart-live-queue-core.ts",
    "utf8",
  );

  expect(routeSource).toContain("readServerSession");
  expect(routeSource).toContain("loadWorkspacePermissionAdapterFromDb");
  expect(routeSource).toContain("createSupabaseChartLiveQueueGateway");
  expect(serverSource).toContain('import "server-only"');
  expect(coreSource).toContain('from("patients")');
  expect(coreSource).toContain('from("guardians")');
  expect(coreSource).toContain('from("users")');
  expect(coreSource).not.toContain("stagingDemoEncounterNoCandidates");
  expect(`${routeSource}\n${serverSource}\n${coreSource}`).not.toMatch(
    /service[_-]?role|db_password|SUPABASE_SECRET/i,
  );
});

test("Cheongdam prepared-empty mode keeps live chart queue records visible", () => {
  const moduleSource = readFileSync("src/features/chart/module.tsx", "utf8");

  expect(moduleSource).toContain("const items = useMemo(");
  expect(moduleSource).toContain(
    'const liveMode = liveQueueStatus === "ready" || liveQueueRecords.length > 0;',
  );
  expect(moduleSource).toContain("() => (liveMode ? liveItems : mockItems)");
  expect(moduleSource).toContain(
    "legacySalesDemo ? getChartQueueItems() : emptyChartQueueItems",
  );
  expect(moduleSource).not.toContain(
    "const items = preparedEmptyClinic ? [] : liveMode ? liveItems : mockItems;",
  );
});

test("Cheongdam live chart selection recovers live encounters without legacy fixture overwrite", () => {
  const storeSource = readFileSync("src/features/chart/store.ts", "utf8");
  const moduleSource = readFileSync("src/features/chart/module.tsx", "utf8");

  expect(storeSource).toContain('selectedEncounterId: ""');
  expect(storeSource).toContain("selectedOperatingDateByWorkspace");
  expect(storeSource).toContain("liveQueueScope");
  expect(moduleSource).toContain("chooseRecoverableLiveEncounterId");
  expect(moduleSource).toContain(
    'setSelectedQueueItem("treatment", nextSelectedEncounterId)',
  );
  expect(moduleSource).toContain("replaceLiveChartSelection");
  expect(moduleSource).not.toContain("chart-selected-encounter");
  expect(moduleSource).toContain(
    "if (options.allowMockFallback === false) return null;",
  );
  const allowMockFallbackBlocks = [
    ...moduleSource.matchAll(/const allowMockFallback =[\s\S]*?;/g),
  ]
    .map((match) => match[0])
    .join("\n");

  expect(allowMockFallbackBlocks).not.toContain("explicitQueryEncounterId");
});

function createFakeChartLiveQueueClient(
  calls: string[],
  options: { directProfileReadFails?: boolean; embeddedProfiles?: boolean; extraQueueRows?: unknown[]; missingGuardian?: boolean; malformedLookup?: boolean; lookupRows?: unknown[] } = {},
) {
  return {
    async rpc(functionName: string, args: { p_day?: string; p_workspace_id: string }) {
      calls.push(`rpc:${functionName}:${args.p_workspace_id}${args.p_day ? `:${args.p_day}` : ""}`);
      if (functionName === "clair_search_reception_patient_guardian_lookup") {
        return {
          data: options.lookupRows ?? [
            { patient: patientRows[0], primaryGuardian: guardianRows[0] },
            { patient: patientRows[1], primaryGuardian: options.missingGuardian ? null : guardianRows[1] },
            ...(options.malformedLookup ? [null, {}, { patient: null }] : []),
          ],
          error: null,
        };
      }

      return {
        data: [
          { encounter: firstEncounter, queueEntry: queueEntry(firstEncounter, "consultation", 1), ...(options.embeddedProfiles ? { patient: patientRows[0], primaryGuardian: guardianRows[0] } : {}) },
          { encounter: options.missingGuardian ? { ...secondEncounter, guardianId: null } : secondEncounter, queueEntry: queueEntry(secondEncounter, "consultation", 2), ...(options.embeddedProfiles ? { patient: patientRows[1], primaryGuardian: options.missingGuardian ? null : guardianRows[1] } : {}) },
          { encounter: billingEncounter, queueEntry: queueEntry(billingEncounter, "billing", 3) },
          ...(options.extraQueueRows ?? []),
        ],
        error: null,
      };
    },
    from(tableName: "patients" | "guardians" | "users") {
      return {
        select() {
          let scopedWorkspaceId = "";
          let selectedIds: string[] = [];
          const builder = {
            eq(column: string, value: string) {
              if (column === "workspace_id") scopedWorkspaceId = value;
              return builder;
            },
            in(column: string, values: string[]) {
              if (column === "id") selectedIds = values;
              return builder;
            },
            then(resolve: (value: { data: unknown[]; error: null }) => void) {
              calls.push(`from:${tableName}:${scopedWorkspaceId}:${selectedIds.join(",")}`);
              if (options.directProfileReadFails) {
                resolve({
                  data: [],
                  error: { message: "permission denied" },
                } as unknown as { data: unknown[]; error: null });
                return;
              }

              resolve({
                data:
                  tableName === "patients"
                    ? patientRows.filter((row) => selectedIds.includes(row.id))
                    : tableName === "guardians"
                      ? guardianRows.filter((row) => selectedIds.includes(row.id))
                      : staffRows.filter((row) => selectedIds.includes(row.id)),
                error: null,
              });
            },
          };
          return builder;
        },
      };
    },
  };
}

const patientRows = [
  {
    id: "19421000-0000-4000-8000-000000000001",
    workspace_id: workspaceId,
    patient_no: "P-DEN194-01",
    name: "Kong Synthetic",
    species: "dog",
    sex: "male",
    status: "active",
    created_at: "2026-05-30T00:00:00.000Z",
    updated_at: "2026-05-30T00:00:00.000Z",
  },
  {
    id: "19421000-0000-4000-8000-000000000002",
    workspace_id: workspaceId,
    patient_no: "P-DEN194-02",
    name: "Nabi Synthetic",
    species: "cat",
    sex: "female",
    status: "active",
    created_at: "2026-05-30T00:00:00.000Z",
    updated_at: "2026-05-30T00:00:00.000Z",
  },
];

const guardianRows = [
  {
    id: "19420000-0000-4000-8000-000000000001",
    workspace_id: workspaceId,
    name: "DEN-194 Guardian 01",
    created_at: "2026-05-30T00:00:00.000Z",
    updated_at: "2026-05-30T00:00:00.000Z",
  },
  {
    id: "19420000-0000-4000-8000-000000000002",
    workspace_id: workspaceId,
    name: "DEN-194 Guardian 02",
    created_at: "2026-05-30T00:00:00.000Z",
    updated_at: "2026-05-30T00:00:00.000Z",
  },
];

const staffRows = [
  {
    id: "19410000-0000-4000-8000-000000000001",
    display_name: "청담 원장",
  },
  {
    id: "19410000-0000-4000-8000-000000000002",
    display_name: "김도윤",
  },
];

test("chart queue migration adds a chart-only reader and leaves the reception queue untouched", () => {
  const migration = readFileSync("supabase/migrations/20261129131813_chart_queue_finished_visits.sql", "utf8");
  const statements = migration.replace(/--.*$/gm, "");

  expect(statements).not.toMatch(/clair_list_reception_queue/);
  expect(statements).not.toMatch(/\b(alter|drop)\s+function/i);
  expect(statements).toContain("create function private.clair_list_chart_queue_internal(");
  expect(statements).toContain("create function public.clair_list_chart_queue(");
  expect(statements).toContain("private.clair_current_user_has_workspace_permission(p_workspace_id, 'chart:view')");
  expect(statements).toContain("and q.queue_type = 'consultation'");
  expect(statements).toContain("'chartCompletedAt', e.chart_completed_at");
  expect(statements).toMatch(/revoke all on function private\.clair_list_chart_queue_internal\(text, date, integer\)\s+from public, anon, authenticated;/);
  expect(statements).toMatch(/revoke all on function public\.clair_list_chart_queue\(text, date, integer\)\s+from public, anon;/);
});
