import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  createWorkspacePermissionAdapterFromDbRows,
  loadWorkspacePermissionAdapterFromDb,
} from "../src/features/auth/db-workspace-permission-adapter-core";
import { resolveWorkspacePermission } from "../src/features/auth/permission-resolver";
import {
  createSupabaseWorkspacePermissionGateway,
  type SupabaseWorkspacePermissionClient,
} from "../src/features/auth/supabase-workspace-permission-gateway-core";

const snapshotRows = {
  users: [{ id: "user-a", status: "active", display_name: "A" }],
  memberships: [{ id: "m-a", workspace_id: "workspace-a", user_id: "user-a", roles: ["vet"], status: "active" }],
  permissionPolicies: [
    { workspace_id: "workspace-a", scope: "role", target_role: "vet", permissions: { allowed: ["chart:update"] } },
  ],
  permissionRoleAssignments: [],
  jobPositionAssignments: [],
};

function snapshotClient(rpc: (...args: unknown[]) => Promise<unknown>, reads: string[]) {
  const rows = Promise.resolve({ data: [] as never[], error: null });
  const builder = { select: () => builder, eq: () => builder, in: () => builder, then: rows.then.bind(rows) };
  return {
    from(table: string) {
      reads.push(table);
      return builder;
    },
    rpc,
  } as unknown as SupabaseWorkspacePermissionClient;
}

test("permission snapshot only falls back when the RPC is missing", async () => {
  const context = { workspaceId: "workspace-a", sessionUserId: "user-a" };
  const load = (rpc: () => Promise<unknown>, reads: string[]) =>
    loadWorkspacePermissionAdapterFromDb({
      ...context,
      gateway: createSupabaseWorkspacePermissionGateway(snapshotClient(rpc, reads)),
    });

  const reads: string[] = [];
  await expect(load(async () => ({ data: null, error: { code: "42501", message: "permission denied" } }), reads))
    .rejects.toThrow("permission denied");
  await expect(load(async () => ({ data: { users: [] }, error: null }), reads))
    .rejects.toThrow("workspace_permission_snapshot_invalid");
  expect(reads).toEqual([]);

  const adapter = await load(async () => ({ data: null, error: { code: "PGRST202", message: "function missing" } }), reads);
  expect(reads).toEqual(["user_memberships", "users", "permission_policies"]);
  expect(resolveWorkspacePermission(adapter, { ...context, requiredPermission: "chart:update" }).allowed).toBe(false);
});

test("permission snapshot is read again on every load and only answers for its own user and workspace", async () => {
  const reads: string[] = [];
  let current: typeof snapshotRows = snapshotRows;
  const calls: unknown[][] = [];
  const gateway = createSupabaseWorkspacePermissionGateway(
    snapshotClient(async (...args) => {
      calls.push(args);
      return { data: current, error: null };
    }, reads),
  );
  const allowed = async (workspaceId: string, sessionUserId: string) =>
    resolveWorkspacePermission(
      await loadWorkspacePermissionAdapterFromDb({ gateway, workspaceId, sessionUserId }),
      { workspaceId, sessionUserId, requiredPermission: "chart:update" },
    ).allowed;

  expect(await allowed("workspace-a", "user-a")).toBe(true);
  expect(await allowed("workspace-a", "user-b")).toBe(false);
  expect(await allowed("workspace-b", "user-a")).toBe(false);
  current = { ...snapshotRows, memberships: [{ ...snapshotRows.memberships[0], status: "suspended" }] };
  expect(await allowed("workspace-a", "user-a")).toBe(false);
  current = { ...snapshotRows, permissionPolicies: [] };
  expect(await allowed("workspace-a", "user-a")).toBe(false);
  expect(calls).toEqual(["workspace-a", "workspace-a", "workspace-b", "workspace-a", "workspace-a"].map((id) => [
    "clair_read_chart_draft_permission_snapshot", { p_workspace_id: id }, { get: true },
  ]));
  expect(reads).toEqual([]);
});

test("permission adapter starts independent reads together after membership lookup", async () => {
  const started: string[] = [];
  let releaseReads = () => {};
  const readGate = new Promise<void>((resolve) => {
    releaseReads = resolve;
  });

  const waitForRelease = async (name: string) => {
    started.push(name);
    await readGate;
  };

  const loadPromise = loadWorkspacePermissionAdapterFromDb({
    gateway: {
      async listMemberships() {
        return [
          {
            id: "membership-front-desk",
            workspace_id: "clair-demo",
            user_id: "user-front-desk",
            roles: ["front_desk"],
            status: "active",
          },
        ];
      },
      async listUsers() {
        await waitForRelease("users");
        return [{ id: "user-front-desk", status: "active" }];
      },
      async listPermissionPolicies() {
        await waitForRelease("policies");
        return [];
      },
      async listPermissionRoleAssignments() {
        await waitForRelease("permission-roles");
        return [];
      },
      async listJobPositionAssignments() {
        await waitForRelease("job-positions");
        return [];
      },
    },
    workspaceId: "clair-demo",
    sessionUserId: "user-front-desk",
  });

  await new Promise((resolve) => setTimeout(resolve, 0));
  const readsStartedBeforeRelease = started.toSorted();
  releaseReads();
  await loadPromise;

  expect(readsStartedBeforeRelease).toEqual([
    "job-positions",
    "permission-roles",
    "policies",
    "users",
  ]);
});

test("DB-backed permission adapter maps membership and role policy rows into resolver input", async () => {
  const adapter = createWorkspacePermissionAdapterFromDbRows({
    now: "2026-05-18T00:00:00.000Z",
    users: [
      {
        id: "user-live",
        status: "active",
        display_name: "Live Admin",
      },
    ],
    memberships: [
      {
        id: "membership-live",
        workspace_id: "workspace-a",
        user_id: "user-live",
        roles: ["vet", "front_desk", "legacy_role"],
        status: "active",
      },
    ],
    permissionPolicies: [
      {
        workspace_id: "workspace-a",
        scope: "role",
        target_role: "vet",
        permissions: { allowed: ["chart:update"] },
      },
      {
        workspace_id: "workspace-a",
        scope: "role",
        target_role: "front_desk",
        permissions: { allowed: ["billing:issue"] },
      },
    ],
  });

  expect(adapter.memberships[0].roles).toEqual(["vet", "front_desk"]);

  const result = resolveWorkspacePermission(adapter, {
    sessionUserId: "user-live",
    workspaceId: "workspace-a",
    requiredPermission: "billing:issue",
  });

  expect(result.allowed).toBe(true);
  expect(result.assignedRoles).toEqual(["vet", "front_desk"]);
  expect(result.effectivePermissionIds).toEqual(["billing:issue", "chart:update"]);
});

test("DB-backed permission adapter prefers permission-role assignments over legacy roles", async () => {
  const adapter = createWorkspacePermissionAdapterFromDbRows({
    now: "2026-07-02T00:00:00.000Z",
    users: [
      {
        id: "user-custom",
        status: "active",
        display_name: "Custom Member",
      },
    ],
    memberships: [
      {
        id: "membership-custom",
        workspace_id: "workspace-a",
        user_id: "user-custom",
        roles: ["vet"],
        status: "active",
      },
    ],
    permissionRoleAssignments: [
      {
        workspace_id: "workspace-a",
        membership_id: "membership-custom",
        permission_role_id: "role-readonly",
        role_key: "chart_readonly",
        label: "차트 열람",
        role_type: "custom",
        permissions: { allowed: ["chart:view"] },
      },
    ],
    jobPositionAssignments: [
      {
        workspace_id: "workspace-a",
        membership_id: "membership-custom",
        job_position_id: "position-veterinarian",
        position_key: "veterinarian",
        label: "수의사",
      },
    ],
  });

  expect(adapter.memberships[0].permissionRole).toMatchObject({
    key: "chart_readonly",
    label: "차트 열람",
    roleType: "custom",
  });
  expect(adapter.memberships[0].jobPosition).toMatchObject({
    key: "veterinarian",
    label: "수의사",
  });

  const denied = resolveWorkspacePermission(adapter, {
    sessionUserId: "user-custom",
    workspaceId: "workspace-a",
    requiredPermission: "chart:update",
  });

  expect(denied.allowed).toBe(false);
  expect(denied.denialReason).toBe("permission_missing");
  expect(denied.effectivePermissionIds).toEqual(["chart:view"]);
});

test("DB-backed permission loader uses a narrow gateway and keeps server-only boundaries", async () => {
  const calls: string[] = [];
  const adapter = await loadWorkspacePermissionAdapterFromDb({
    now: "2026-05-18T00:00:00.000Z",
    workspaceId: "workspace-a",
    sessionUserId: "user-live",
    gateway: {
      async listMemberships(workspaceId, userId) {
        calls.push(`memberships:${workspaceId}:${userId}`);
        return [
          {
            id: "membership-live",
            workspace_id: workspaceId,
            user_id: userId,
            roles: ["hospital_admin"],
            status: "active",
          },
        ];
      },
      async listUsers(userIds) {
        calls.push(`users:${userIds.join(",")}`);
        return [{ id: "user-live", status: "active", display_name: "Live Admin" }];
      },
      async listPermissionPolicies(workspaceId) {
        calls.push(`policies:${workspaceId}`);
        return [];
      },
      async listPermissionRoleAssignments(workspaceId, membershipIds) {
        calls.push(`permissionRoles:${workspaceId}:${membershipIds.join(",")}`);
        return [
          {
            workspace_id: workspaceId,
            membership_id: "membership-live",
            permission_role_id: "role-owner",
            role_key: "owner",
            label: "소유자",
            role_type: "owner",
            permissions: { allowed: ["*"] },
          },
        ];
      },
      async listJobPositionAssignments(workspaceId, membershipIds) {
        calls.push(`jobPositions:${workspaceId}:${membershipIds.join(",")}`);
        return [
          {
            workspace_id: workspaceId,
            membership_id: "membership-live",
            job_position_id: "position-director",
            position_key: "hospital_director",
            label: "병원장",
          },
        ];
      },
    },
  });

  expect(calls).toEqual([
    "memberships:workspace-a:user-live",
    "users:user-live",
    "policies:workspace-a",
    "permissionRoles:workspace-a:membership-live",
    "jobPositions:workspace-a:membership-live",
  ]);
  expect(adapter.memberships[0]).toMatchObject({
    workspaceId: "workspace-a",
    userId: "user-live",
    roles: ["hospital_admin"],
    permissionRole: { key: "owner", label: "소유자", roleType: "owner" },
    jobPosition: { key: "hospital_director", label: "병원장" },
  });

  const source = readFileSync(
    "src/features/auth/db-workspace-permission-adapter.ts",
    "utf8"
  );
  const supabaseGatewaySource = readFileSync(
    "src/features/auth/supabase-workspace-permission-gateway.ts",
    "utf8"
  );
  expect(source).toContain('import "server-only"');
  expect(supabaseGatewaySource).toContain('import "server-only"');
  expect(source).not.toMatch(/sessionStorage|localStorage|window\\./);
  expect(supabaseGatewaySource).not.toMatch(/sessionStorage|localStorage|window\\./);
});

test("Supabase workspace permission gateway reads scoped membership, users, policies, and assignments", async () => {
  const calls: string[] = [];
  const client = {
    from(table:
      | "user_memberships"
      | "users"
      | "permission_policies"
      | "workspace_membership_permission_role_assignments"
      | "workspace_membership_job_position_assignments"
    ) {
      const filters: string[] = [];
      const builder = {
        select(columns: string) {
          calls.push(`${table}:select:${columns}`);
          return builder;
        },
        eq(column: string, value: string) {
          filters.push(`${column}=${value}`);
          calls.push(`${table}:eq:${column}=${value}`);
          return builder;
        },
        in(column: string, values: string[]) {
          filters.push(`${column}=${values.join(",")}`);
          calls.push(`${table}:in:${column}=${values.join(",")}`);
          return builder;
        },
        then(resolve: (value: { data: unknown[]; error: null }) => unknown) {
          if (table === "user_memberships") {
            return Promise.resolve(
              resolve({
                data: [
                  {
                    id: "membership-live",
                    workspace_id: "clair-demo",
                    user_id: "user-live",
                    roles: ["hospital_admin"],
                    status: "active",
                  },
                ],
                error: null,
              })
            );
          }

          if (table === "users") {
            return Promise.resolve(
              resolve({
                data: [{ id: "user-live", status: "active", display_name: "Live Admin" }],
                error: null,
              })
            );
          }

          if (table === "workspace_membership_permission_role_assignments") {
            return Promise.resolve(
              resolve({
                data: [
                  {
                    workspace_id: "clair-demo",
                    membership_id: "membership-live",
                    permission_role_id: "role-owner",
                    workspace_permission_roles: {
                      role_key: "owner",
                      label: "소유자",
                      role_type: "owner",
                      permissions: { allowed: ["*"] },
                    },
                  },
                ],
                error: null,
              })
            );
          }

          if (table === "workspace_membership_job_position_assignments") {
            return Promise.resolve(
              resolve({
                data: [
                  {
                    workspace_id: "clair-demo",
                    membership_id: "membership-live",
                    job_position_id: "position-director",
                    workspace_job_positions: {
                      position_key: "hospital_director",
                      label: "병원장",
                    },
                  },
                ],
                error: null,
              })
            );
          }

          return Promise.resolve(
            resolve({
              data: [
                {
                  workspace_id: "clair-demo",
                  scope: "role",
                  target_role: "hospital_admin",
                  permissions: { allowed: ["*"] },
                },
              ],
              error: null,
            })
          );
        },
      };

      return builder;
    },
  };
  const gateway = createSupabaseWorkspacePermissionGateway(
    client as unknown as SupabaseWorkspacePermissionClient
  );

  await expect(gateway.listMemberships("clair-demo", "user-live")).resolves.toHaveLength(1);
  await expect(gateway.listUsers(["user-live"])).resolves.toHaveLength(1);
  await expect(gateway.listPermissionPolicies("clair-demo")).resolves.toHaveLength(1);
  await expect(gateway.listPermissionRoleAssignments("clair-demo", ["membership-live"])).resolves.toEqual([
    expect.objectContaining({
      membership_id: "membership-live",
      role_key: "owner",
      label: "소유자",
      role_type: "owner",
    }),
  ]);
  await expect(gateway.listJobPositionAssignments("clair-demo", ["membership-live"])).resolves.toEqual([
    expect.objectContaining({
      membership_id: "membership-live",
      position_key: "hospital_director",
      label: "병원장",
    }),
  ]);

  expect(calls).toContain("user_memberships:eq:workspace_id=clair-demo");
  expect(calls).toContain("user_memberships:eq:user_id=user-live");
  expect(calls).toContain("users:in:id=user-live");
  expect(calls).toContain("permission_policies:eq:workspace_id=clair-demo");
  expect(calls).toContain(
    "workspace_membership_permission_role_assignments:in:membership_id=membership-live"
  );
  expect(calls).toContain(
    "workspace_membership_job_position_assignments:in:membership_id=membership-live"
  );
});

test("Supabase workspace permission gateway treats missing additive assignment schema as empty", async () => {
  const client = createSupabaseErrorClient({
    workspace_membership_permission_role_assignments: {
      code: "PGRST205",
      message:
        "Could not find the table 'public.workspace_membership_permission_role_assignments' in the schema cache",
    },
    workspace_membership_job_position_assignments: {
      code: "PGRST200",
      message:
        "Could not find a relationship between 'workspace_membership_job_position_assignments' and 'workspace_job_positions' in the schema cache",
      details: "Searched for a foreign key relationship in the schema cache",
    },
  });
  const gateway = createSupabaseWorkspacePermissionGateway(client);

  await expect(
    gateway.listPermissionRoleAssignments("clair-demo", ["membership-live"])
  ).resolves.toEqual([]);
  await expect(
    gateway.listJobPositionAssignments("clair-demo", ["membership-live"])
  ).resolves.toEqual([]);
});

test("Supabase workspace permission gateway keeps generic additive assignment errors fail-closed", async () => {
  const client = createSupabaseErrorClient({
    workspace_membership_permission_role_assignments: {
      code: "57014",
      message: "canceling statement due to statement timeout",
    },
    workspace_membership_job_position_assignments: {
      message: "permission denied for table workspace_membership_job_position_assignments",
    },
  });
  const gateway = createSupabaseWorkspacePermissionGateway(client);

  await expect(
    gateway.listPermissionRoleAssignments("clair-demo", ["membership-live"])
  ).rejects.toThrow("canceling statement due to statement timeout");
  await expect(
    gateway.listJobPositionAssignments("clair-demo", ["membership-live"])
  ).rejects.toThrow("permission denied for table workspace_membership_job_position_assignments");
});

type GatewayTable =
  | "user_memberships"
  | "users"
  | "permission_policies"
  | "workspace_membership_permission_role_assignments"
  | "workspace_membership_job_position_assignments";

type GatewaySupabaseError = {
  readonly code?: string;
  readonly message?: string;
  readonly details?: string;
  readonly hint?: string;
};

function createSupabaseErrorClient(
  errors: Partial<Record<GatewayTable, GatewaySupabaseError>>
): SupabaseWorkspacePermissionClient {
  const client = {
    from(table: GatewayTable) {
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        in() {
          return builder;
        },
        then<TResult1 = { data: never[] | null; error: GatewaySupabaseError | null }, TResult2 = never>(
          onfulfilled?:
            | ((value: { data: never[] | null; error: GatewaySupabaseError | null }) => TResult1 | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ): PromiseLike<TResult1 | TResult2> {
          const error = errors[table] ?? {
            message: `unexpected table read: ${table}`,
          };
          return Promise.resolve({ data: null, error }).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  return client;
}
