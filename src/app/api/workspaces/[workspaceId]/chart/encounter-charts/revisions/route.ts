import { readServerSession } from "@/features/auth/server-session-reader";
import { loadWorkspacePermissionAdapterFromDb } from "@/features/auth/db-workspace-permission-adapter";
import { demoSessionUserIdHeader, resolveRoleUpdateActorIdentity } from "@/features/auth/server-role-update-identity";
import { createSupabaseWorkspacePermissionGateway, type SupabaseWorkspacePermissionClient } from "@/features/auth/supabase-workspace-permission-gateway";
import { createSupabaseChartRevisionsGateway, listChartRevisions, type ChartRevisionsRpcClient } from "@/features/chart/server-encounter-charts";
import { createClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ workspaceId: string }> };

/** Revisions of one chart, newest first (CHART-PR-043 stage 2B). */
export async function GET(request: Request, { params }: Context) {
  const { workspaceId } = await params;
  const identity = resolveRoleUpdateActorIdentity({ serverSession: await readServerSession(),
    demoHeaderUserId: request.headers.get(demoSessionUserIdHeader) });
  if (!identity.ok) return Response.json({ ok: false, denialReason: identity.denialReason }, { status: 401 });
  const searchParams = new URL(request.url).searchParams;
  const client = identity.source === "supabase_session" ? await createClient() : null;
  if (identity.source === "supabase_session" && !client) return Response.json({ ok: false, error: "supabase_client_missing" }, { status: 500 });
  const permissionAdapter = client ? await loadWorkspacePermissionAdapterFromDb({
    gateway: createSupabaseWorkspacePermissionGateway(client as unknown as SupabaseWorkspacePermissionClient),
    workspaceId, sessionUserId: identity.actorUserId,
  }) : undefined;
  const result = await listChartRevisions({ workspaceId, actorUserId: identity.actorUserId, permissionAdapter,
    input: { encounterId: searchParams.get("encounterId") ?? undefined, chartId: searchParams.get("chartId") ?? undefined },
    gateway: client ? createSupabaseChartRevisionsGateway(client as unknown as ChartRevisionsRpcClient) : undefined,
  });
  return Response.json(result, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
