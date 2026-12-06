"use client";

import { useCallback, useState } from "react";

export type WorkStatusNoticeKind = "cancelled" | "completed";

/** The work a screen has open, as its queue read reports it. */
export type WorkStatusNoticeTarget = {
  /** Work item id, or a stable id of the order set the screen shows as one unit. */
  id: string;
  status: string;
  reason?: string | null;
  changedAt?: string | null;
  orderName: string;
  /** The signed-in user is this work's assignee. */
  assignedToMe: boolean;
};

export type WorkStatusNotice = {
  key: string;
  targetId: string;
  kind: WorkStatusNoticeKind;
  orderName: string;
  reason?: string | null;
  changedAt?: string | null;
};

// A completion this tab sent itself is not news to its user.
const LOCAL_CHANGE_WINDOW_MS = 15_000;
let lastLocalWorkChangeAt = 0;

/** Call right before this tab sends a fulfillment status change of its own. */
export function markLocalWorkChange() {
  lastLocalWorkChangeAt = Date.now();
}

function changedRecentlyInThisTab() {
  return Date.now() - lastLocalWorkChangeAt < LOCAL_CHANGE_WINDOW_MS;
}

// One capped list per browser. Each entry stands for a user, a work item and one change
// of it. Only a one-way digest is stored, so the user and work ids stay out of storage.
const ACK_STORAGE_KEY = "clair.work-status-notice.v2";
const ACK_LIMIT = 200;

function fnv1a(text: string, seed: number) {
  let hash = seed;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function digest(key: string) {
  return fnv1a(key, 2166136261) + fnv1a(key, 0x9747b28c);
}

function readAcknowledged(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(ACK_STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function isAcknowledged(key: string) {
  return readAcknowledged().includes(digest(key));
}

function acknowledge(key: string) {
  try {
    const entry = digest(key);
    const next = [...readAcknowledged().filter((stored) => stored !== entry), entry].slice(-ACK_LIMIT);
    window.localStorage.setItem(ACK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // A notice that cannot be remembered is shown again; that is only a repeat.
  }
}

/**
 * Tells the user of an open work screen that its work was cancelled or completed
 * outside this tab. A cancellation is shown to the assignee when they open the work,
 * and to anyone who has it open when it happens. A completion is shown only when it
 * happens while the work is open, because the queue read does not say who completed it.
 * A confirmed notice is remembered in this browser and not shown again.
 */
export function useWorkStatusChangeNotice(
  workspaceId: string,
  actor: string | null,
  target: WorkStatusNoticeTarget | undefined,
) {
  const [observed, setObserved] = useState<{ id: string; status: string } | null>(null);
  const [notice, setNotice] = useState<WorkStatusNotice | null>(null);
  const id = target?.id;
  const status = target?.status;

  // Each newly read status of the open work is judged once, while rendering it.
  if (target && id && status && actor && (observed?.id !== id || observed.status !== status)) {
    const previous = observed?.id === id ? observed.status : undefined;
    setObserved({ id, status });
    const kind: WorkStatusNoticeKind | null =
      status === "cancelled" ? "cancelled" : status === "completed" ? "completed" : null;
    const live = previous !== undefined && previous !== status;
    const show = kind === "cancelled"
      ? live || (previous === undefined && target.assignedToMe)
      : kind === "completed" && live && !changedRecentlyInThisTab();
    const key = JSON.stringify([workspaceId, actor, id, kind, target.changedAt ?? ""]);
    if (kind && show && !isAcknowledged(key)) {
      setNotice({ key, targetId: id, kind, orderName: target.orderName, reason: target.reason, changedAt: target.changedAt });
    }
  }

  const close = useCallback(() => {
    setNotice((current) => {
      if (current) acknowledge(current.key);
      return null;
    });
  }, []);

  // A notice belongs to the work it was raised for.
  const visible = notice?.targetId === id ? notice : null;
  return { notice: visible, close };
}

type NoticeMember = {
  status: string;
  reason?: string | null;
  cancelledAt?: string | null;
  completedAt?: string | null;
};

/** One notice target for a work item, or for an order set worked as one unit. */
export function buildWorkStatusNoticeTarget({ id, status, orderName, members, assignee }: {
  id: string;
  status: string;
  orderName: string;
  members: readonly NoticeMember[];
  assignee?: { assignedToUserId?: string | null; canManage?: boolean } | null;
}): WorkStatusNoticeTarget {
  const cancelled = members.filter((member) => member.status === "cancelled");
  const changedAt = (status === "cancelled"
    ? cancelled.map((member) => member.cancelledAt)
    : status === "completed" ? members.map((member) => member.completedAt) : [])
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;
  return {
    id,
    status,
    orderName,
    reason: cancelled.find((member) => member.reason?.trim())?.reason ?? null,
    changedAt,
    // canManage is also true for unassigned work, so the assignee must be set.
    assignedToMe: Boolean(assignee?.assignedToUserId && assignee.canManage),
  };
}
