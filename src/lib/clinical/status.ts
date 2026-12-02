export const workStatuses = [
  "requested",
  "waiting",
  "in_progress",
  "paused",
  "re_requested",
  "completed",
  "cancelled",
] as const;

export type WorkStatus = (typeof workStatuses)[number];

/** Semantic tone. Each tone is one fixed set of ground, border and text tokens. */
export type StatusTone = "neutral" | "info" | "hold" | "warning" | "success" | "danger";

export type WorkStatusMeta = {
  /** Korean label shown to staff. Use the workflow term as it is. */
  label: string;
  tone: StatusTone;
  /** One sentence for tooltips, legends and documentation. */
  description: string;
  /** Terminal states accept no further performer action. */
  terminal: boolean;
};

export const workStatusMeta: Record<WorkStatus, WorkStatusMeta> = {
  requested: {
    label: "요청",
    tone: "neutral",
    description: "의뢰한 쪽에서 본 상태입니다. 요청을 보냈고 아직 시작되지 않았습니다.",
    terminal: false,
  },
  waiting: {
    label: "대기중",
    tone: "neutral",
    description: "수행하는 쪽 대기열에서 본 같은 일입니다. 시작을 기다립니다.",
    terminal: false,
  },
  in_progress: {
    label: "진행중",
    tone: "info",
    description: "담당자가 일을 시작했습니다.",
    terminal: false,
  },
  paused: {
    label: "일시중지",
    tone: "hold",
    description: "담당자가 일을 멈췄습니다. 입력한 내용은 그대로 둡니다.",
    terminal: false,
  },
  re_requested: {
    label: "재요청",
    tone: "warning",
    description: "의뢰한 쪽이 내용을 고쳐 다시 보냈습니다. 담당자는 바뀐 내용을 확인한 뒤 시작합니다.",
    terminal: false,
  },
  completed: {
    label: "완료",
    tone: "success",
    description: "일이 끝났습니다.",
    terminal: true,
  },
  cancelled: {
    label: "취소",
    tone: "danger",
    description: "의뢰한 쪽이 요청을 취소했습니다.",
    terminal: true,
  },
};

/** Who may trigger a move. The requester orders the work. The performer carries it out. */
export type WorkActor = "requester" | "performer";

export const workActions = ["start", "pause", "resume", "complete", "reRequest", "cancel"] as const;

export type WorkAction = (typeof workActions)[number];

export type WorkTransition = {
  /** Korean button label. */
  label: string;
  from: readonly WorkStatus[];
  to: WorkStatus;
  actor: WorkActor;
  /** Ask for a written reason before the move. */
  requiresReason?: boolean;
  /** Ask for confirmation before the move. Use for moves that end or discard work. */
  requiresConfirmation?: boolean;
  /** The performer must confirm the changed request before this move. */
  requiresAcknowledgement?: readonly WorkStatus[];
};

export const workTransitions: Record<WorkAction, WorkTransition> = {
  start: {
    label: "시작",
    from: ["requested", "waiting", "re_requested"],
    to: "in_progress",
    actor: "performer",
    requiresAcknowledgement: ["re_requested"],
  },
  pause: {
    label: "일시중지",
    from: ["in_progress"],
    to: "paused",
    actor: "performer",
  },
  resume: {
    label: "재개",
    from: ["paused"],
    to: "in_progress",
    actor: "performer",
  },
  complete: {
    label: "완료",
    from: ["in_progress"],
    to: "completed",
    actor: "performer",
  },
  reRequest: {
    label: "재요청",
    from: ["in_progress", "paused", "completed"],
    to: "re_requested",
    actor: "requester",
    requiresReason: true,
  },
  cancel: {
    label: "요청 취소",
    from: ["requested", "waiting", "in_progress", "paused", "re_requested"],
    to: "cancelled",
    actor: "requester",
    requiresReason: true,
    requiresConfirmation: true,
  },
};

/** Actions available from a status, optionally limited to one actor. */
export function getAvailableActions(status: WorkStatus, actor?: WorkActor): WorkAction[] {
  return workActions.filter((action) => {
    const transition = workTransitions[action];
    return transition.from.includes(status) && (!actor || transition.actor === actor);
  });
}

export function canApplyAction(status: WorkStatus, action: WorkAction): boolean {
  return workTransitions[action].from.includes(status);
}

/** Returns the next status, or the same status when the move is not allowed. */
export function applyAction(status: WorkStatus, action: WorkAction): WorkStatus {
  return canApplyAction(status, action) ? workTransitions[action].to : status;
}

/**
 * Queue group order: what needs attention first comes first.
 * "requested" and "waiting" are one group, because they are one state seen from two sides.
 */
export const queueGroupOrder = [
  "re_requested",
  "in_progress",
  "paused",
  "waiting",
  "completed",
  "cancelled",
] as const satisfies readonly WorkStatus[];

export type QueueGroup = (typeof queueGroupOrder)[number];

export function getQueueGroup(status: WorkStatus): QueueGroup {
  return status === "requested" ? "waiting" : status;
}

export type QueueGroupResult<T> = { status: QueueGroup; label: string; items: T[] };

/** Groups items in queue order. Empty groups are left out. */
export function groupByQueueStatus<T>(
  items: readonly T[],
  getStatus: (item: T) => WorkStatus,
): QueueGroupResult<T>[] {
  return queueGroupOrder
    .map((status) => ({
      status,
      label: workStatusMeta[status].label,
      items: items.filter((item) => getQueueGroup(getStatus(item)) === status),
    }))
    .filter((group) => group.items.length > 0);
}
