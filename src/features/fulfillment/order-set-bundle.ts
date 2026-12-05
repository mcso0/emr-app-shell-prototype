import type { FulfillmentWorkItemStatus } from "./server-fulfillment-work-item-core";

/** The queue fields the bundle rules read. Each work screen keeps its own wider client row type. */
export type OrderSetBundleWorkItem = {
  assignedToUserId?: string | null;
  createdAt?: string;
  destinationModule?: string | null;
  encounterId: string;
  id: string;
  orderSetName?: string | null;
  orderSetOrderId?: string | null;
  orderSortOrder?: number | null;
  pauseReason?: string | null;
  queueType: string;
  sourceSnapshot?: object;
  status: FulfillmentWorkItemStatus;
  taskAttemptNo?: number | null;
};
type BundleWorkItem = OrderSetBundleWorkItem;

/** Work that one order set sent to one work screen. An individual order is a bundle of one. */
export type OrderSetWorkBundle<T extends BundleWorkItem> = {
  /** First member in chart order. Its id names the bundle in routes and selection. */
  anchor: T;
  members: T[];
  setName: string | null;
  setOrderId: string | null;
};

/** The queue read supplies the parent; the frozen child snapshot covers reads that predate it. */
export function getOrderSetOrderId(item: Pick<BundleWorkItem, "orderSetOrderId" | "sourceSnapshot">) {
  if (item.orderSetOrderId) return item.orderSetOrderId;
  const snapshot = item.sourceSnapshot as Record<string, unknown> | undefined;
  const parentOrderId = snapshot?.rowType === "set_child" ? snapshot.parentOrderId : null;
  return typeof parentOrderId === "string" && parentOrderId ? parentOrderId : null;
}

function compareMembers(a: BundleWorkItem, b: BundleWorkItem) {
  return (a.orderSortOrder ?? Number.MAX_SAFE_INTEGER) - (b.orderSortOrder ?? Number.MAX_SAFE_INTEGER)
    || (a.createdAt ?? "").localeCompare(b.createdAt ?? "")
    || a.id.localeCompare(b.id);
}

/** Bundles keep the order in which their first member appears; members follow chart order. */
export function groupWorkItemsByOrderSet<T extends BundleWorkItem>(items: readonly T[]): OrderSetWorkBundle<T>[] {
  const bundles = new Map<string, T[]>();
  for (const item of items) {
    const setOrderId = getOrderSetOrderId(item);
    const key = setOrderId
      ? `${item.encounterId}:${item.destinationModule ?? item.queueType}:${setOrderId}`
      : `item:${item.id}`;
    bundles.set(key, [...(bundles.get(key) ?? []), item]);
  }
  return [...bundles.values()].map((unordered) => {
    const members = [...unordered].sort(compareMembers);
    return {
      anchor: members[0],
      members,
      setName: members.find((member) => member.orderSetName?.trim())?.orderSetName?.trim() ?? null,
      setOrderId: getOrderSetOrderId(members[0]),
    };
  });
}

export function findOrderSetBundle<T extends BundleWorkItem>(bundles: readonly OrderSetWorkBundle<T>[], workItemId: string | undefined) {
  return workItemId ? bundles.find((bundle) => bundle.members.some((member) => member.id === workItemId)) : undefined;
}

// Lower stages still need the next shared action. Held work blocks the whole bundle.
function actionStage(item: BundleWorkItem) {
  if (item.pauseReason) return -1;
  if (item.status === "requested") return item.assignedToUserId ? 1 : 0;
  if (item.status === "paused") return 2;
  if (item.status === "in_progress") return 3;
  return item.status === "completed" ? 4 : 5;
}
const cohortKey = (item: BundleWorkItem) =>
  `${actionStage(item)}:${item.assignedToUserId ?? ""}:${(item.taskAttemptNo ?? 1) > 1}`;

/** The least advanced member decides which shared action the bundle offers next. */
export function getOrderSetActionMember<T extends BundleWorkItem>(members: readonly T[]): T {
  return members.reduce((least, member) => actionStage(member) < actionStage(least) ? member : least);
}

/** Members that take the shared action together: same stage, assignee and request attempt. */
export function getOrderSetActionCohort<T extends BundleWorkItem>(members: readonly T[]): T[] {
  const key = cohortKey(getOrderSetActionMember(members));
  return members.filter((member) => cohortKey(member) === key);
}

/** Queue status of a bundle: in progress once any member starts, completed only when all are. */
export function getOrderSetDisplayStatus(members: readonly BundleWorkItem[]): FulfillmentWorkItemStatus {
  const open = members.filter((member) => member.status !== "cancelled" && member.status !== "returned");
  const pool = open.length ? open : members;
  if (pool.every((member) => member.status === "completed")) return "completed";
  if (pool.some((member) => member.status === "in_progress" || member.status === "completed")) return "in_progress";
  return pool.find((member) => member.status === "paused")?.status ?? pool[0].status;
}

/** "ALT 검사 외 11건" names a bundle whose set name is not readable. */
export function getOrderSetFallbackName(memberNames: readonly string[]) {
  const [first, ...rest] = memberNames;
  return rest.length ? `${first} 외 ${rest.length}건` : first;
}
