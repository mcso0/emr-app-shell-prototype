import type {
  ReceptionPatientGuardianLookupItem,
  ReceptionPatientGuardianLookupResponse,
} from "@/features/reception/patient-guardian-lookup";

export type CustomerProfilesLoadResult =
  | { status: "ready"; items: ReceptionPatientGuardianLookupItem[] }
  | { status: "denied" | "error" };

/**
 * Reads every active patient of the workspace. A list that stops partway looks complete to the
 * user, so any failed page fails the whole read instead of returning the pages before it.
 */
export async function loadCustomerProfiles({
  actorId,
  isCancelled = () => false,
  workspaceId,
}: {
  actorId?: string;
  isCancelled?: () => boolean;
  workspaceId: string;
}): Promise<CustomerProfilesLoadResult> {
  const items: ReceptionPatientGuardianLookupItem[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  try {
    do {
      const searchParams = new URLSearchParams({ scope: "all" });
      if (cursor) searchParams.set("cursor", cursor);

      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/reception/patient-guardian-lookup?${searchParams.toString()}`,
        {
          cache: "no-store",
          headers: actorId ? { "x-clair-demo-session-user-id": actorId } : undefined,
        },
      );
      const result = (await response.json()) as ReceptionPatientGuardianLookupResponse;

      if (!response.ok || !result.ok) {
        return {
          status: response.status === 401 || response.status === 403 ? "denied" : "error",
        };
      }

      items.push(...result.patients);
      cursor = result.nextCursor;
      if (cursor) {
        if (seenCursors.has(cursor)) return { status: "error" };
        seenCursors.add(cursor);
      }
    } while (cursor && !isCancelled());
  } catch {
    return { status: "error" };
  }

  return { status: "ready", items };
}
