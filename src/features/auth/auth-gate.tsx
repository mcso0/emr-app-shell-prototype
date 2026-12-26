"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/clinical/skeleton";
import { useAuthClient } from "@/features/auth/auth-client";
import { isSupabaseSessionChecking } from "@/features/auth/supabase-session-store";
import { useSharedReadActorScope } from "@/features/auth/shared-read-actor-scope";
import { useWorkspaceEntrySplash } from "@/features/auth/workspace-entry-splash-provider";
import {
  readSessionWorkspacesState,
  resolveSessionWorkspaceAccess,
} from "@/features/auth/workspace-session";
import {
  hasActiveWorkspaceServerAccess,
  isWorkspaceAccessAllowedFor,
  shouldVerifyWorkspaceAccessOnServer,
  type WorkspaceAccessSnapshot,
  type WorkspaceAuthProvider,
} from "@/features/auth/workspace-access-contract";

// URL state changes shortly after a successful check reuse its answer.
const workspaceAccessReuseMs = 30_000;

type AuthGateProps = {
  children: React.ReactNode;
  workspaceId?: string;
};

function buildLoginHref(
  pathname: string,
  search: string,
  reason: "session_required" | "unauthorized"
) {
  const next = `${pathname}${search ? `?${search}` : ""}`;
  const params = new URLSearchParams({ next, reason });

  return `/login?${params.toString()}`;
}

export function AuthGate({ children, workspaceId }: AuthGateProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const { hydrated, session, hydrate } = useAuthClient();
  // Resolve the read actor while access is checked. Screens key on it, so a late
  // actor would mount them, and send their first requests, twice.
  useSharedReadActorScope(session);
  const { completeWorkspaceEntrySplash } = useWorkspaceEntrySplash();
  const [workspaceAccess, setWorkspaceAccess] =
    useState<WorkspaceAccessSnapshot & { sessionId: string | null }>({
      workspaceId: workspaceId ?? null,
      sessionId: null,
      status: "checking",
    });
  const lastServerCheckRef = useRef<{ key: string; at: number } | null>(null);
  const currentWorkspaceId = workspaceId ?? null;

  useEffect(() => {
    hydrate({ recheck: true });
  }, [hydrate]);

  useEffect(() => {
    // The check above may have just started; its answer runs this effect again.
    if (!hydrated || session || isSupabaseSessionChecking()) return;

    completeWorkspaceEntrySplash();
    router.replace(buildLoginHref(pathname, search, "session_required"));
  }, [completeWorkspaceEntrySplash, hydrated, pathname, router, search, session]);

  useEffect(() => {
    let ignore = false;

    async function verifyWorkspaceAccess() {
      if (!hydrated || !session) {
        lastServerCheckRef.current = null;
        return;
      }

      const sessionId = session.id;

      if (!workspaceId) {
        setWorkspaceAccess({ workspaceId: currentWorkspaceId, sessionId, status: "allowed" });
        return;
      }

      const sessionState = readSessionWorkspacesState(window.sessionStorage, window.localStorage);
      const sessionAccess = resolveSessionWorkspaceAccess(sessionState, workspaceId, session.id);
      const authProvider: WorkspaceAuthProvider =
        "provider" in session && session.provider === "supabase" ? "supabase" : "mock";

      if (!shouldVerifyWorkspaceAccessOnServer(authProvider, sessionAccess)) {
        if (!ignore && sessionAccess === "active") {
          setWorkspaceAccess({ workspaceId: currentWorkspaceId, sessionId, status: "allowed" });
          return;
        }

        if (!ignore) {
          setWorkspaceAccess({ workspaceId: currentWorkspaceId, sessionId, status: "denied" });
          completeWorkspaceEntrySplash();
          router.replace(buildLoginHref(pathname, search, "unauthorized"));
        }
        return;
      }

      const checkKey = JSON.stringify([sessionId, workspaceId, pathname]);
      const lastCheck = lastServerCheckRef.current;
      if (lastCheck?.key === checkKey && Date.now() - lastCheck.at < workspaceAccessReuseMs) return;
      lastServerCheckRef.current = null;

      try {
        const response = await fetch("/api/workspaces");

        if (!response.ok) {
          throw new Error("workspace-list-unavailable");
        }

        const result = (await response.json()) as {
          ok?: boolean;
          workspaces?: Array<{ id?: unknown; status?: unknown }>;
        };
        const allowed = hasActiveWorkspaceServerAccess(response.ok, result, workspaceId);

        if (ignore) return;

        if (allowed) {
          lastServerCheckRef.current = { key: checkKey, at: Date.now() };
          setWorkspaceAccess({ workspaceId: currentWorkspaceId, sessionId, status: "allowed" });
          return;
        }
      } catch {
        // Fall through to denial. Unknown workspace access should not open a tenant route.
      }

      if (!ignore) {
        setWorkspaceAccess({ workspaceId: currentWorkspaceId, sessionId, status: "denied" });
        completeWorkspaceEntrySplash();
        router.replace(buildLoginHref(pathname, search, "unauthorized"));
      }
    }

    void verifyWorkspaceAccess();

    return () => {
      ignore = true;
    };
  }, [
    completeWorkspaceEntrySplash,
    hydrated,
    pathname,
    router,
    search,
    session,
    currentWorkspaceId,
    workspaceId,
  ]);

  if (
    !hydrated ||
    !session ||
    // Access granted to one user never opens the workspace for the next.
    workspaceAccess.sessionId !== session.id ||
    !isWorkspaceAccessAllowedFor(workspaceAccess, currentWorkspaceId)
  ) {
    return <AuthGateShellSkeleton />;
  }

  return <>{children}</>;
}

function AuthGateShellSkeleton() {
  return (
    <main
      aria-busy="true"
      className="min-h-svh bg-[var(--emr-surface-app)] p-3 text-foreground"
      data-testid="auth-gate-shell-skeleton"
    >
      <span className="sr-only">세션과 워크스페이스 접근 권한을 확인하는 중입니다.</span>
      <div className="grid min-h-[calc(100svh-24px)] grid-rows-[56px_minmax(0,1fr)] overflow-hidden rounded-lg border border-[var(--emr-border-strong)] bg-[var(--emr-surface-workspace)] shadow-xs">
        <header className="flex items-center justify-between border-b bg-card px-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-[var(--clair-radius-md)]" />
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-[var(--clair-radius-md)]" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        </header>
        <div className="grid min-h-0 grid-cols-[64px_minmax(0,1fr)]">
          <aside className="flex flex-col items-center gap-3 border-r bg-card px-2 py-4">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="size-9 rounded-[var(--clair-radius-md)]" />
            ))}
          </aside>
          <section className="grid min-h-0 grid-cols-[280px_minmax(0,1fr)] max-md:grid-cols-1">
            <div className="min-h-0 border-r bg-[var(--emr-surface-content-panel)] p-4 max-md:hidden">
              <Skeleton className="mb-5 h-6 w-36" />
              <div className="space-y-2">
                {Array.from({ length: 8 }, (_, index) => (
                  <Skeleton key={index} className="h-9 w-full rounded-[var(--clair-radius-md)]" />
                ))}
              </div>
            </div>
            <div className="min-h-0 p-5">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-7 w-44" />
                  <Skeleton className="h-4 w-64 max-w-[60vw]" />
                </div>
                <Skeleton className="h-9 w-28 rounded-[var(--clair-radius-md)]" />
              </div>
              <div className="grid gap-3">
                {Array.from({ length: 7 }, (_, index) => (
                  <Skeleton key={index} className="h-12 w-full rounded-[var(--clair-radius-md)]" />
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
