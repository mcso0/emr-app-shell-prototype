"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuthClient } from "@/features/auth/auth-client";

export type DocumentWidthMode = "narrow" | "wide";

const changeEvent = "clair:document-width-changed";
// Choices kept for this visit when storage is unavailable, or before the session is known.
const transientChoices = new Map<string, DocumentWidthMode>();

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changeEvent, notify);
  };
}

const isWidthMode = (value: unknown): value is DocumentWidthMode => value === "narrow" || value === "wide";

/**
 * 좁게/넓게 보기 for one work screen, remembered per user and workspace on this browser.
 * A screen the user never switched opens at its own default. A screen without a default
 * opens wide and keeps the choice only for this visit.
 */
export function useDocumentWidthPreference(
  workspaceId: string | undefined,
  moduleId: string,
  screenDefault: DocumentWidthMode | undefined,
  /**
   * A panel inside a signed-in screen passes `readSession: false`. The session is already known there,
   * and reading it again restarts the screen's own readers each time the panel mounts.
   */
  { readSession = true }: { readSession?: boolean } = {},
) {
  const defaultMode = screenDefault ?? "wide";
  const { session, hydrate } = useAuthClient();
  useEffect(() => { if (workspaceId && readSession) hydrate(); }, [hydrate, readSession, workspaceId]);
  const actorId = session?.role === "supabase" ? session.userId : session?.id;
  const visitKey = `visit:${JSON.stringify([workspaceId ?? "", moduleId])}`;
  const key = screenDefault && workspaceId && actorId
    ? `clair.document-width.v1:${JSON.stringify([actorId, workspaceId, moduleId])}`
    : null;
  const read = useCallback((): DocumentWidthMode => {
    if (!key) return transientChoices.get(visitKey) ?? defaultMode;
    if (transientChoices.has(key)) return transientChoices.get(key)!;
    try {
      const stored = window.localStorage.getItem(key);
      if (isWidthMode(stored)) return stored;
    } catch { /* Storage may be unavailable; switching still works in this visit. */ }
    return defaultMode;
  }, [defaultMode, key, visitKey]);
  const mode = useSyncExternalStore(subscribe, read, () => defaultMode);
  const setMode = useCallback((next: DocumentWidthMode) => {
    if (!key) {
      transientChoices.set(visitKey, next);
    } else {
      try {
        window.localStorage.setItem(key, next);
        transientChoices.delete(key);
      } catch { transientChoices.set(key, next); }
    }
    window.dispatchEvent(new Event(changeEvent));
  }, [key, visitKey]);
  return [mode, setMode] as const;
}
