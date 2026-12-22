"use client";

import { TaskInstructionOverallRows } from "@/features/fulfillment/components/task-instruction-review";
import { usePageReadiness } from "@/components/emr/page-loading-boundary";

import { useOrderPrework } from "@/features/fulfillment/use-order-prework";
import { DispensingPreworkContext } from "./components/prework-context";

import { useModuleSidePanel, useModuleSidePanelSearchParams } from "@/components/emr/module-side-panel-context";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckIcon,
  ChevronDownIcon,
  MenuIcon,
} from "@/components/icons";
import {
  CdsActionsRefreshCcwIcon,
} from "@/components/cds-icons/actions-and-controls";
import { EmrEmptyState, EmrContentLoadingState } from "@/components/emr/empty-state";
import { copyWorkspaceSurfaceLink } from "@/components/emr/copy-link-button";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrMainContentHeader } from "@/components/emr/main-content-header";
import { EmrOrderQueueSidePanel } from "@/components/emr/order-queue-side-panel";
import { EmrPatientContextBar } from "@/components/emr/patient-context-bar";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import {
  EmrDocumentAssigneeChip,
  EmrDocumentInfoBar,
  type EmrDocumentInfoItem,
  EmrInstructionHeaderStack,
  EmrInstructionHistoryToggle,
  EmrInstructionTitleBar,
} from "@/components/emr/instruction-header-stack";
import { EmrInstructionFilterTabs } from "@/components/emr/instruction-filter-tabs";
import { EmrOrderGroupSection } from "@/components/emr/order-group-section";
import { EmrTableDensitySelector } from "@/components/emr/table-density-selector";
import {
  getTaskQueueEventKindFromStatus,
  type EmrTaskQueueCardItem,
} from "@/components/emr/task-queue-card";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/clinical/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { OrderWorkTable } from "@/features/dispensing/components/order-work-table";
import {
  type FulfillmentTransitionOptions,
} from "@/features/fulfillment/components/work-lifecycle-action";
import { FulfillmentExecutionActions } from "@/features/fulfillment/components/execution-result-dialog";
import { loadFulfillmentEligibleAssigneesRoute } from "@/features/fulfillment/client-eligible-assignees";
import { InstructionActions, InstructionBody, InstructionDocumentOutputMenu } from "./components/instruction-workspace";
import type { InstructionDocument } from "@/features/fulfillment/instruction-contract";
import { WorkStatusChangeDialog } from "@/features/fulfillment/components/work-status-change-dialog";
import { buildWorkStatusNoticeTarget, markLocalWorkChange, useWorkStatusChangeNotice } from "@/features/fulfillment/work-status-change-notice";
import { useFulfillmentInstruction } from "./use-fulfillment-instruction";
import {
  getOrderSetActionMember,
  getOrderSetDisplayStatus,
  getOrderSetFallbackName,
  groupWorkItemsByOrderSet,
} from "@/features/fulfillment/order-set-bundle";
import { createInstructionView, getInstructionStatusLabel, hasPendingInstructionRerequest, isPendingFulfillmentRerequest, isWaitingInstruction } from "./instruction-view-model";
import { getInstructionRouteGroups } from "./components/instruction-document-table";
import {
  getFulfillmentOrderDisplayName,
  getPatientHistoryStatus,
  PatientHistoryAside,
  usePatientFulfillmentHistory,
  type PatientHistoryEntry,
} from "@/features/fulfillment/patient-history-aside";
import type {
  FulfillmentWorkItem as SharedFulfillmentWorkItem,
  FulfillmentWorkItemAction,
  FulfillmentWorkItemStatus,
} from "@/features/fulfillment/server-fulfillment-work-item-core";
import {
  isLegacySalesDemoWorkspace,
  resolveWorkspacePathname,
} from "@/lib/emr-domain/demo-workspaces";
import {
  formatOperatingShortTime,
  getOperatingDateFromIso,
} from "@/lib/emr-domain/demo-date";
import {
  WorkspaceDocumentToolbar,
  WorkspaceDocumentWidthToggle,
  useWorkspaceDocumentLayout,
} from "@/shell/workspace-document-layout";
import { useLayoutStore } from "@/stores/layout-store";
import { buildWorkspaceSurfaceRoute } from "@/shell/workspace-surface-route";
import { buildOrderChartRoute } from "@/features/chart/order-chart-route";
import {
  getOrderQueueItems,
  getOrderQueueStatuses,
  getSelectedOrderQueueItem,
} from "@/features/order-queue/data";
import { subscribeQueueRealtimeRefresh } from "@/features/work-queue/queue-realtime-refresh";
import { useAuthClient } from "@/features/auth/auth-client";
import {
  getSharedReadActorScope,
  subscribeSharedReadActorScope,
  useSharedReadActorScope,
} from "@/features/auth/shared-read-actor-scope";
import { createSharedVisibleResource } from "@/lib/visible-refresh";
import { usePatientLatestVitalItems } from "@/features/patient-vitals/use-patient-latest-vitals";
import { useContextVitalEditor } from "@/features/patient-vitals/use-context-vital-editor";
import { usePatientContextProfileInteractions } from "@/features/customer/use-patient-context-profile-interactions";
import { useSelectedOperatingDate } from "@/features/work-queue/use-selected-operating-date";
import { getAuthRuntimeMode } from "@/lib/supabase/config";
import { cn } from "@/lib/utils";
import {
  allOrderRows,
  currentTechnician,
  getOrderTableGroupsForQueueItem,
  patient,
  technicianUsers,
  type OrderTableGroup,
} from "@/features/dispensing/data";
import { getMockPatientBundle, mockPatients, mockStaffUsers } from "@/mocks/emr-domain";
import type {
  Order,
  OrderQueueItem,
  ShellComponentProps,
  TechnicianUser,
  WorkspaceSlotAvailabilityProviderProps,
} from "@/types/emr";
import type { UniversalOrderTaskStatus } from "@/types/emr-domain";
import type { EmrTableDensity } from "@/components/emr/table-density";

type OrderGroupFilter = "all" | "oral" | "other";
type FulfillmentQueueType = "dispensing" | "treatment";
type FulfillmentTransitionCommand =
  | FulfillmentWorkItemAction
  | ({ action: FulfillmentWorkItemAction } & FulfillmentTransitionOptions);
type FulfillmentWorkItem = Pick<SharedFulfillmentWorkItem, "instructionFinalized" | "orderSetName" | "orderSetOrderId" | "orderSortOrder" | "pauseReason" | "pauseUntil"> & {
  assignedToDisplayName?: string | null;
  canManage?: boolean;
  assignedToUserId?: string | null;
  completedAt?: string | null;
  startedAt?: string | null;
  createdAt?: string;
  encounterId: string;
  originChartId?: string | null;
  originChartCreatedAt?: string | null;
  guardianName?: string | null;
  id: string;
  orderId: string;
  patientId?: string | null;
  patientName?: string | null;
  priority?: string;
  queueType: FulfillmentQueueType;
  requestedByUserId?: string;
  requesterName?: string | null;
  requestCycle: number;
  rowRevision: number;
  sourceSnapshot?: {
    actualDispenseQuantity?: number;
    actualDispenseUnit?: string;
    billingName?: string;
    calculationOutputs?: Record<string, unknown>;
    displayName?: string;
    dispensingAuthoritySnapshot?: Record<string, unknown>;
    dispensingLineage?: {
      clinicalUseAllowed: boolean;
      serviceReviewOnly?: true;
      dispensingProfileSnapshot: Record<string, unknown>;
      sourceClinicalReviewId: string | null;
      sourceMedicationProductId: string;
      sourceMedicationProductRevision: number;
    };
    guardianName?: string;
    detailInputs?: Record<string, unknown>;
    detailSchemaVersion?: number;
    effectiveDisplayName?: string;
    inHospitalOrderName?: string;
    instruction?: string;
    orderDisplayName?: string;
    patientName?: string;
    requestingVetName?: string;
    quantity?: number;
    salesUnit?: string;
    appliedSalesUnit?: string;
    standardOrderName?: string;
    totalRequiredDispenseQuantity?: number;
  };
  status: FulfillmentWorkItemStatus;
  taskAttemptNo?: number | null;
  taskId?: string | null;
  taskStatus?: UniversalOrderTaskStatus | null;
  updatedAt?: string;
  workspaceId: string;
};

type ReviewedMedicationFacts = {
  dosageForm?: string;
  productName?: string;
  routes: string[];
  species: string[];
  strength?: string;
};
type DispensingQuantityFacts = {
  billingQuantity?: number;
  billingUnit?: string;
  prescribedTotal?: number;
};
type DispensingPrescriptionFacts = {
  days?: number;
  dose?: string;
  frequency?: string;
  medicationGuide?: string;
  servings?: number;
  storage?: string;
  timing?: string;
  totalQuantityUnit?: string;
};
type FulfillmentWorkItemReadSummary = {
  date?: string;
  queueType: FulfillmentQueueType;
  statusCounts: Record<FulfillmentWorkItemStatus, number>;
  totalCount: number;
  workspaceId: string;
};
type DispensingFulfillmentQueueStatus =
  "idle" | "loading" | "ready" | "empty" | "error" | "permission_denied";
type DispensingFulfillmentQueueSnapshot = {
  sourceTotalCount?: number;
  status: DispensingFulfillmentQueueStatus;
  workItems: FulfillmentWorkItem[];
};
type DispensingContentBodyProps = Pick<
  ShellComponentProps,
  "hasRightPanel" | "moduleId" | "workspaceId"
> & {
  allowLegacyFixtureFallback: boolean;
  queueItemCount: number;
  selectedDate: string;
  selectedQueueItem: OrderQueueItem | null;
};

export function DispensingSlotAvailabilityProvider({
  children,
  moduleId,
}: WorkspaceSlotAvailabilityProviderProps) {
  const selectedQueueItemId = useSelectedDispensingQueueItemId(moduleId);

  return children({ hasContentAside: Boolean(selectedQueueItemId) });
}

const liveItemPrefix = "live-fulfillment-";

function useSelectedDispensingQueueItemId(moduleId: string) {
  const searchParams = useSearchParams();
  const selectedQueueItemId = useLayoutStore(
    (state) => state.selectedQueueItemIds[moduleId],
  );
  const queryQueueItemId = searchParams.get("queueItemId");
  const queryWorkItemId = searchParams.get("workItemId");
  return queryQueueItemId ?? (queryWorkItemId ? `${liveItemPrefix}${queryWorkItemId}` : selectedQueueItemId);
}

function getQueueStatusLabel(moduleId: string, item: OrderQueueItem | null) {
  if (!item) return "대기중";

  return (
    getOrderQueueStatuses(moduleId).find(
      (status) => status.id === item.statusId,
    )?.label ?? item.statusId
  );
}

function getWorkspaceIdFromPath() {
  if (typeof window === "undefined") return resolveWorkspacePathname();

  return resolveWorkspacePathname(window.location.pathname);
}

function isLiveAuthRuntime() {
  return getAuthRuntimeMode().authProvider === "supabase";
}

const fulfillmentQueueResources = new Map<
  string,
  ReturnType<typeof createSharedVisibleResource<DispensingFulfillmentQueueSnapshot>>
>();
const emptyFulfillmentQueueSnapshot: DispensingFulfillmentQueueSnapshot = {
  status: "idle",
  workItems: [],
};

function getFulfillmentReadFailureStatus(result: {
  denialReason?: string;
  status?: number;
}): DispensingFulfillmentQueueStatus {
  if (result.status === 401 || result.status === 403 || result.denialReason === "unauthenticated" || result.denialReason === "permission_missing") {
    return "permission_denied";
  }
  return "error";
}

async function readDispensingFulfillmentQueue(
  workspaceId: string,
  effectiveDate: string,
  signal: AbortSignal,
  previousSnapshot: DispensingFulfillmentQueueSnapshot,
): Promise<DispensingFulfillmentQueueSnapshot> {
  try {
    const [dispensingResult, treatmentResult] = await Promise.allSettled([
      fetch(
        `/api/workspaces/${workspaceId}/fulfillment/work-items?queueType=dispensing${effectiveDate ? `&date=${encodeURIComponent(effectiveDate)}` : ""}`,
        {
          signal,
          headers: { "x-clair-demo-session-user-id": "user-tech" },
        },
      ),
      fetch(
        `/api/workspaces/${workspaceId}/fulfillment/work-items?queueType=treatment${effectiveDate ? `&date=${encodeURIComponent(effectiveDate)}` : ""}`,
        {
          signal,
          headers: { "x-clair-demo-session-user-id": "user-tech" },
        },
      ),
    ]);
    const dispensingResponse = dispensingResult.status === "fulfilled" ? dispensingResult.value : undefined;
    const treatmentResponse = treatmentResult.status === "fulfilled" ? treatmentResult.value : undefined;
    // HTTP denial must win over network or non-JSON failures from the other queue.
    if ([dispensingResponse, treatmentResponse].some(response => response?.status === 401 || response?.status === 403)) {
      return { sourceTotalCount: 0, status: "permission_denied", workItems: [] };
    }
    if (!dispensingResponse || !treatmentResponse) throw new Error("queue_read_failed");
    const dispensingBody = ((await dispensingResponse.json().catch(() => null)) ?? {}) as {
      denialReason?: string;
      ok?: boolean;
      status?: number;
      summary?: FulfillmentWorkItemReadSummary;
      workItems?: FulfillmentWorkItem[];
    };
    const treatmentBody = ((await treatmentResponse.json().catch(() => null)) ?? {}) as {
      denialReason?: string;
      ok?: boolean;
      status?: number;
      summary?: FulfillmentWorkItemReadSummary;
      workItems?: FulfillmentWorkItem[];
    };
    const denied = [
      { status: dispensingResponse.status, denialReason: dispensingBody.denialReason },
      { status: treatmentResponse.status, denialReason: treatmentBody.denialReason },
    ].some(result => getFulfillmentReadFailureStatus(result) === "permission_denied");
    if (denied) {
      return { sourceTotalCount: 0, status: "permission_denied", workItems: [] };
    }
    if (!dispensingResponse.ok || !dispensingBody.ok || !treatmentResponse.ok || !treatmentBody.ok) {
      return {
        sourceTotalCount: previousSnapshot?.sourceTotalCount,
        status: "error",
        workItems: previousSnapshot?.workItems ?? [],
      };
    }
    const nextItems = [
      ...(Array.isArray(dispensingBody.workItems)
        ? dispensingBody.workItems
        : []),
      ...(Array.isArray(treatmentBody.workItems)
        ? treatmentBody.workItems
        : []),
    ];
    const sourceTotalCount =
      (dispensingBody.summary?.totalCount ??
        (Array.isArray(dispensingBody.workItems)
          ? dispensingBody.workItems.length
          : 0)) +
      (treatmentBody.summary?.totalCount ??
        (Array.isArray(treatmentBody.workItems)
          ? treatmentBody.workItems.length
          : 0));
    return {
      sourceTotalCount,
      status: nextItems.length ? "ready" : "empty",
      workItems: nextItems,
    };
  } catch {
    return {
      sourceTotalCount: previousSnapshot?.sourceTotalCount,
      status: "error",
      workItems: previousSnapshot?.workItems ?? [],
    };
  }
}

function useDispensingFulfillmentQueue(selectedDate?: string) {
  const panelPresentation = useModuleSidePanel();
  const enabled = panelPresentation?.visible !== false;
  const [mutationError, setMutationError] = useState<string | null>(null);
  const workspaceId = getWorkspaceIdFromPath();
  const effectiveDate = selectedDate ?? "";
  const { session } = useAuthClient();
  const actorScope = useSharedReadActorScope(session);
  const cacheKey = actorScope ? JSON.stringify([actorScope, workspaceId, effectiveDate, "dispensing-treatment"]) : "";
  const subscription = useRef<{
    key: string;
    resource: ReturnType<typeof createSharedVisibleResource<DispensingFulfillmentQueueSnapshot>>;
  } | null>(null);
  const [queueState, setQueueState] = useState<{ cacheKey: string; snapshot: DispensingFulfillmentQueueSnapshot }>(() => ({ cacheKey, snapshot: { ...emptyFulfillmentQueueSnapshot, status: "loading" } }));
  const snapshot = cacheKey && queueState.cacheKey === cacheKey ? queueState.snapshot : { ...emptyFulfillmentQueueSnapshot, status: "loading" as const };

  const refresh = useCallback(async () => {
    const active = subscription.current;
    if (active?.key !== cacheKey || active.resource.isDisposed()) return;
    setQueueState(current => ({ cacheKey, snapshot: { ...(current.cacheKey === cacheKey ? current.snapshot : emptyFulfillmentQueueSnapshot), status: "loading" } }));
    // Explicit/post-mutation refresh must not reuse a read started before the change.
    await active.resource.refresh(true);
  }, [cacheKey]);

  useEffect(() => {
    if (!enabled || !actorScope) return;
    let resource = fulfillmentQueueResources.get(cacheKey);
    if (!resource) {
      let previousSnapshot = emptyFulfillmentQueueSnapshot;
      let holdTimer: number | undefined;
      const created = createSharedVisibleResource<DispensingFulfillmentQueueSnapshot>({
        initialValue: { ...emptyFulfillmentQueueSnapshot, status: "loading" },
        load: signal => readDispensingFulfillmentQueue(workspaceId, effectiveDate, signal, previousSnapshot),
        onValue: next => {
          previousSnapshot = next;
          window.clearTimeout(holdTimer);
          holdTimer = undefined;
          if (next.status === "loading") return;
          const holdExpiry = next.workItems.reduce((earliest, item) =>
            item.pauseUntil ? Math.min(earliest, Date.parse(item.pauseUntil)) : earliest, Infinity);
          if (!Number.isFinite(holdExpiry)) return;
          holdTimer = window.setTimeout(() => {
            created.publish({ ...next, status: "loading" });
            void created.refresh(true);
          }, Math.max(5_000, holdExpiry - Date.now() + 250));
        },
        onStart: ({ refresh: reload, publish, dispose }) => {
          // One subscription per resource, not one per panel/content consumer.
          const stopQueue = subscribeQueueRealtimeRefresh({ workspaceId, onQueueChange: () => {
            publish({ ...previousSnapshot, status: "loading" });
            return reload(true);
          } });
          const stopActor = isLiveAuthRuntime() ? subscribeSharedReadActorScope(() => {
            if (getSharedReadActorScope() !== actorScope) dispose();
          }) : undefined;
          return () => { stopQueue?.(); stopActor?.(); };
        },
        onDispose: () => {
          window.clearTimeout(holdTimer);
          if (fulfillmentQueueResources.get(cacheKey) === created) fulfillmentQueueResources.delete(cacheKey);
        },
      });
      resource = created;
      fulfillmentQueueResources.set(cacheKey, resource);
    }
    const active = { key: cacheKey, resource };
    subscription.current = active;
    const unsubscribe = resource.subscribe(next => setQueueState({ cacheKey, snapshot: next }));
    // Preserve initial loading in a background document; visible subscribers share
    // the request already started by the resource. No periodic polling is added.
    void resource.refresh();
    return () => {
      if (subscription.current === active) subscription.current = null;
      unsubscribe();
    };
  }, [actorScope, cacheKey, effectiveDate, enabled, workspaceId]);

  const latestSnapshot = useRef(snapshot);
  useLayoutEffect(() => { latestSnapshot.current = snapshot; });
  /**
   * Shows a saved 지시서 change on its queue cards at once (e.g. 재요청 → 진행중 after
   * 업무 이어가기). The refresh that follows the change stays authoritative.
   */
  const applyInstructionDocument = useCallback((document: InstructionDocument) => {
    const active = subscription.current;
    if (active?.key !== cacheKey || active.resource.isDisposed()) return;
    const items = new Map(document.items.map((item) => [item.taskId, item]));
    const current = latestSnapshot.current;
    let changed = rememberOpenSetTasks(document);
    const workItems = current.workItems.map((workItem) => {
      const next = workItem.taskId ? items.get(workItem.taskId) : undefined;
      if (!next) return workItem;
      const finalized = document.isSet ? document.finalized : workItem.instructionFinalized;
      if (next.status === workItem.status && next.assigneeId === (workItem.assignedToUserId ?? null) && finalized === workItem.instructionFinalized) return workItem;
      changed = true;
      return { ...workItem, status: next.status, assignedToUserId: next.assigneeId, instructionFinalized: finalized };
    });
    if (changed) active.resource.publish({ ...current, workItems });
  }, [cacheKey]);

  const updateStatus = useCallback(
    async (workItemId: string, transitions: FulfillmentTransitionCommand[]) => {
      const active = subscription.current;
      if (active?.key !== cacheKey || active.resource.isDisposed()) return false;
      setMutationError(null);
      let allTransitionsSucceeded = true;
      const workItem = snapshot.workItems.find((item) => item.id === workItemId);
      let expectedRevision = workItem?.rowRevision;
      if (!workItem || !expectedRevision) return false;
      const { queueType } = workItem;
      markLocalWorkChange();

      for (const transition of transitions) {
        if (subscription.current !== active || active.resource.isDisposed()) return false;
        const command =
          typeof transition === "string" ? { action: transition } : transition;
        const response = await fetch(
          `/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}`,
          {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
              "x-clair-demo-session-user-id": "user-tech",
            },
            body: JSON.stringify({
              ...command,
              commandId: crypto.randomUUID(),
              expectedRevision,
              queueType,
            }),
          },
        );
        if (subscription.current !== active || active.resource.isDisposed()) return false;
        if (!response.ok) {
          const failure = await response.json().catch(() => null) as { denialReason?: string } | null;
          if (failure?.denialReason === "treatment_medication_link_required") setMutationError("수행 전에 처치 계획을 수정해 약품 오더를 연결해 주세요.");
          if (failure?.denialReason === "treatment_medication_link_invalid") setMutationError("연결 약품 오더가 취소되었거나 확정되지 않았습니다. 같은 진료의 약품 오더를 확인해 주세요.");
          allTransitionsSucceeded = false;
          break;
        }
        const body = (await response.json()) as {
          workItems?: FulfillmentWorkItem[];
        };
        if (subscription.current !== active || active.resource.isDisposed()) return false;
        expectedRevision =
          body.workItems?.find((item) => item.id === workItemId)?.rowRevision ??
          expectedRevision + 1;
        // Show the returned rows on the cards now; the refresh below reconciles them.
        const returned = new Map((body.workItems ?? []).map((item) => [item.id, item]));
        if (returned.size) {
          const current = latestSnapshot.current;
          active.resource.publish({ ...current, workItems: current.workItems.map((item) => {
            const next = returned.get(item.id);
            return next ? { ...item, status: next.status, assignedToUserId: next.assignedToUserId, rowRevision: next.rowRevision } : item;
          }) });
        }
      }
      await refresh();
      return allTransitionsSucceeded;
    },
    [cacheKey, refresh, snapshot.workItems, workspaceId],
  );

  return {
    applyInstructionDocument,
    refresh,
    sourceTotalCount: snapshot.sourceTotalCount,
    mutationError,
    status: snapshot.status,
    updateStatus,
    workItems: snapshot.workItems,
  };
}

/** A route or link may name any order of a set; it selects the set's one card. */
function findQueueItem(items: OrderQueueItem[], queueItemId: string | null | undefined) {
  return queueItemId
    ? items.find((item) => item.id === queueItemId || item.orderSet?.memberItemIds.includes(queueItemId))
    : undefined;
}

/** Every work item behind a card: one for an individual order, each order for a set. */
function getQueueItemWorkItems(item: OrderQueueItem | null | undefined, workItems: FulfillmentWorkItem[]) {
  const ids = new Set(item?.orderSet?.memberItemIds ?? (item ? [item.id] : []));
  return workItems.filter((workItem) => ids.has(`${liveItemPrefix}${workItem.id}`));
}

/** A set card stands on its first order unless the caller names another order of the same set. */
function findFulfillmentForQueueItem(
  item: OrderQueueItem | null,
  workItems: FulfillmentWorkItem[],
  preferredWorkItemId?: string | null,
) {
  if (!workItems.length) return undefined;
  const queueType =
    item?.orderTypeCategory === "treatment" ? "treatment" : "dispensing";
  const queueItems = workItems.filter(
    (workItem) => workItem.queueType === queueType,
  );
  if (!queueItems.length) return undefined;
  if (!item) return queueItems[0];

  if (item.id.startsWith(liveItemPrefix)) {
    const workItemId = preferredWorkItemId && item.orderSet?.memberItemIds.includes(`${liveItemPrefix}${preferredWorkItemId}`)
      ? preferredWorkItemId
      : item.id.slice(liveItemPrefix.length);
    return queueItems.find((workItem) => workItem.id === workItemId);
  }

  return (
    queueItems.find((workItem) => {
      const displayName = getFulfillmentDisplayName(workItem);
      return displayName && item.orderName.includes(displayName);
    }) ??
    queueItems.find((workItem) => {
      const snapshot = workItem.sourceSnapshot;
      return (
        snapshot?.patientName === item.patientName &&
        snapshot?.guardianName === item.guardianName
      );
    })
  );
}

function getQueueItemEncounterId(
  item: OrderQueueItem | null,
  workItems: FulfillmentWorkItem[],
) {
  if (!item) return undefined;

  return findFulfillmentForQueueItem(item, workItems)?.encounterId;
}

function findQueueItemByEncounterId(
  items: OrderQueueItem[],
  workItems: FulfillmentWorkItem[],
  encounterId: string | null,
) {
  if (!encounterId) return undefined;

  return items.find(
    (item) => getQueueItemEncounterId(item, workItems) === encounterId,
  );
}

function applyFulfillmentToQueueItems(
  items: OrderQueueItem[],
  workItems: FulfillmentWorkItem[],
) {
  const usedWorkItemIds = new Set<string>();

  const mappedItems = items.map((item) => {
    const workItem = workItems
      .filter((candidate) => !usedWorkItemIds.has(candidate.id))
      .find((candidate) => {
        if (item.id === `${liveItemPrefix}${candidate.id}`) return true;
        const displayName = getFulfillmentDisplayName(candidate);
        return Boolean(displayName && item.orderName.includes(displayName));
      });
    if (!workItem) return item;
    usedWorkItemIds.add(workItem.id);

    return {
      ...item,
      assigneeName: getFulfillmentAssigneeName(workItem) ?? item.assigneeName,
      startedAt:
        workItem.startedAt
          ? formatOperatingShortTime(workItem.startedAt)
          : item.startedAt,
      statusId: mapFulfillmentToQueueStatusId(workItem, item.statusId),
    };
  });

  const liveOnlyItems = createLiveQueueItems(
    workItems.filter((workItem) => !usedWorkItemIds.has(workItem.id)),
  );

  return [...mappedItems, ...liveOnlyItems];
}

function createLiveQueueItem(workItem: FulfillmentWorkItem): OrderQueueItem {
  const isTreatment = workItem.queueType === "treatment";
  const queueStatus = workItem.status === "paused" && !workItem.assignedToUserId
    ? "requested"
    : workItem.status;
  const timestamp =
    workItem.createdAt ?? new Date().toISOString();
  const time = formatOperatingShortTime(timestamp);
  const statusId = mapFulfillmentToQueueStatusId(workItem, "waiting");

  return {
    patientQueue: {
      assignedToUserId: workItem.assignedToUserId,
      patientId: workItem.patientId,
      workspaceId: workItem.workspaceId,
      status: statusId === "reRequested" ? "re_requested" : statusId === "waiting" ? "requested" : queueStatus,
      priority: workItem.priority,
      requestedAt: workItem.createdAt,
      originChartId: workItem.originChartId,
      originChartCreatedAt: workItem.originChartCreatedAt,
    },
    id: `${liveItemPrefix}${workItem.id}`,
    instructionId: `${isTreatment ? "TR" : "RX"}-${workItem.id.slice(0, 8).toUpperCase()}`,
    patientName:
      workItem.patientName ?? workItem.sourceSnapshot?.patientName ?? "환자 미상",
    guardianName:
      workItem.guardianName ??
      workItem.sourceSnapshot?.guardianName ??
      "보호자 미지정",
    receptionType: "외래",
    orderType: isTreatment ? "처치" : "조제",
    orderTypeCategory: workItem.queueType,
    orderName: getFulfillmentDisplayName(workItem) ?? "Live order",
    requesterName: getFulfillmentRequesterName(workItem),
    assigneeName: getFulfillmentAssigneeName(workItem),
    startedAt:
      workItem.startedAt
        ? formatOperatingShortTime(workItem.startedAt)
        : undefined,
    statusId,
    time,
    waitMinutes: queueStatus === "requested" ? 0 : undefined,
  };
}

/**
 * Tasks of sets whose 지시서 was seen with every item done but the task itself still open.
 * Used only for rows whose queue read carries no finalized state (the instruction was never saved).
 */
const openSetTaskIds = new Set<string>();

/** Returns true when the remembered state of these tasks changed. */
function rememberOpenSetTasks(document: InstructionDocument) {
  const open = document.isSet && !document.finalized;
  let changed = false;
  for (const item of document.items) {
    if (open === openSetTaskIds.has(item.taskId)) continue;
    changed = true;
    if (open) openSetTaskIds.add(item.taskId);
    else openSetTaskIds.delete(item.taskId);
  }
  return changed;
}

/** Queue group of a set card: finished only when the set task is, and anything needing attention shows first. */
function getOrderSetQueueStatusId(members: FulfillmentWorkItem[]) {
  const all = members.map((member) => mapFulfillmentToQueueStatusId(member, "waiting"));
  const open = all.filter((statusId) => statusId !== "canceled");
  if (!open.length) return "canceled";
  if (open.every((statusId) => statusId === "completed")) {
    // Every item is done, but 조제 완료 / 처치 완료 was not pressed yet: the card stays in progress like the 지시서.
    return members.some((member) => member.instructionFinalized === false
      || (member.instructionFinalized == null && member.taskId && openSetTaskIds.has(member.taskId))) ? "inProgress" : "completed";
  }
  if (open.includes("reRequested")) return "reRequested";
  if (members.some((member) => member.pauseReason)) return "paused";
  if (open.includes("inProgress") || open.includes("completed")) return "inProgress";
  return open.includes("paused") ? "paused" : "waiting";
}

/** An order set shows as one card. Its 지시서 already lists every order of the set. */
function createLiveQueueItems(workItems: FulfillmentWorkItem[]): OrderQueueItem[] {
  return groupWorkItemsByOrderSet(
    workItems.filter((workItem) => workItem.queueType === "dispensing" || workItem.queueType === "treatment"),
  ).map(({ anchor, members, setName }) => {
    const item = createLiveQueueItem(anchor);
    if (members.length < 2) return item;
    // The first order names the card; the least advanced order carries the state still to act on.
    const actionMember = getOrderSetActionMember(members);
    const memberNames = members.map((member) => getFulfillmentDisplayName(member) ?? "오더명 없음");
    const statusId = getOrderSetQueueStatusId(members);
    const startedAt = members.map((member) => member.startedAt).filter(Boolean).sort()[0];
    return {
      ...item,
      assigneeName: getFulfillmentAssigneeName(actionMember),
      orderName: setName ?? getOrderSetFallbackName(memberNames),
      orderSet: { memberItemIds: members.map((member) => `${liveItemPrefix}${member.id}`), memberNames },
      patientQueue: {
        ...item.patientQueue,
        assignedToUserId: actionMember.assignedToUserId,
        status: statusId === "reRequested" ? "re_requested" : statusId === "waiting" ? "requested"
          : statusId === "inProgress" ? "in_progress" : statusId === "canceled" ? "cancelled" : statusId,
      },
      startedAt: startedAt ? formatOperatingShortTime(startedAt) : undefined,
      statusId,
      waitMinutes: statusId === "waiting" ? 0 : undefined,
    };
  });
}

function getQueueItemsForRuntime(
  workItems: FulfillmentWorkItem[],
  options: { allowFixtureItems?: boolean } = {},
) {
  const allowFixtureItems = options.allowFixtureItems ?? true;
  if (isLiveAuthRuntime() || !allowFixtureItems) {
    return createLiveQueueItems(workItems);
  }

  return applyFulfillmentToQueueItems(
    getOrderQueueItems("dispensing"),
    workItems,
  );
}

function getQueueItemsForWorkspace(
  workspaceId: string,
  workItems: FulfillmentWorkItem[],
) {
  return getQueueItemsForRuntime(workItems, {
    allowFixtureItems: isLegacySalesDemoWorkspace(workspaceId),
  });
}

function getFulfillmentAssigneeName(workItem: { assignedToUserId?: string | null }) {
  if (!workItem.assignedToUserId) return undefined;
  if (
    workItem.assignedToUserId === "user-tech" ||
    workItem.assignedToUserId === "user-tech-hayun"
  )
    return "송하윤";
  return "assignedToDisplayName" in workItem ? workItem.assignedToDisplayName as string | undefined : undefined;
}

function getFulfillmentRequesterName(workItem: FulfillmentWorkItem) {
  return (
    workItem.requesterName ??
    workItem.sourceSnapshot?.requestingVetName ??
    mockStaffUsers.find((user) => user.id === workItem.requestedByUserId)
      ?.name ??
    "요청자 미지정"
  );
}

function mapFulfillmentToQueueStatusId(
  { status, assignedToUserId, requestCycle, taskAttemptNo, pauseReason }: FulfillmentWorkItem,
  fallback: string,
) {
  if (status === "completed") return "completed";
  if (status === "cancelled") return "canceled";
  if (status === "returned") return "reRequested";
  if (pauseReason) return "paused";
  if (isPendingFulfillmentRerequest(status, requestCycle ?? taskAttemptNo ?? 1, assignedToUserId)) return "reRequested";
  if (status === "paused" && !assignedToUserId) return "waiting";
  if (status === "paused") return "paused";
  if (status === "in_progress") return "inProgress";
  if (status === "requested") return "waiting";
  return fallback;
}

function mapFulfillmentToOrderGroupWorkStatus(
  status: FulfillmentWorkItemStatus,
) {
  if (status === "completed") return "완료";
  if (status === "in_progress") return "진행중";
  if (status === "paused") return "일시중지";
  return "요청";
}

function mapFulfillmentToOrderRowWorkStatus(status: FulfillmentWorkItemStatus) {
  if (status === "completed") return "완료";
  return "대기";
}

function getFulfillmentTransitionPath(
  current: FulfillmentWorkItemStatus,
  target: "in_progress" | "completed" | "requested",
): FulfillmentWorkItemAction[] | null {
  if (target === "in_progress") {
    if (current === "requested") return ["start"];
    if (current === "paused") return ["resume"];
    if (current === "in_progress") return [];
    return null;
  }

  if (target === "completed") {
    if (current === "requested")
      return ["start", "complete"];
    if (current === "in_progress") return ["complete"];
    if (current === "paused") return ["resume", "complete"];
    if (current === "completed") return [];
    return null;
  }

  if (current === "requested") return ["unassign"];
  return null;
}

function createLiveOrderTableGroups(
  selectedQueueItem: OrderQueueItem | null,
  workItem?: FulfillmentWorkItem,
): OrderTableGroup[] {
  if (!selectedQueueItem || !workItem) return [];

  const instructionType = getDispensingInstructionType(selectedQueueItem);
  const groupId =
    workItem.queueType === "treatment" ? "live-treatment" : "live-dispensing";
  const groupWorkStatus = mapFulfillmentToOrderGroupWorkStatus(workItem.status);
  const rowWorkStatus = mapFulfillmentToOrderRowWorkStatus(workItem.status);
  const medicationFacts = getReviewedMedicationFacts(workItem);
  const quantityFacts = getDispensingQuantityFacts(workItem);
  const prescriptionFacts = getDispensingPrescriptionFacts(workItem);
  const requestedDate =
    getOperatingDateFromIso(
      workItem.createdAt ?? workItem.updatedAt ?? new Date().toISOString(),
    )?.replaceAll("-", ".") ?? "날짜 미상";

  return [
    {
      id: groupId,
      label: instructionType,
      title: `${instructionType} 오더`,
      workStatus: groupWorkStatus,
      assigneeIds: workItem.assignedToUserId ? [workItem.assignedToUserId] : [],
      rows: [
        {
          id: `live-order-row-${workItem.id}`,
          category: instructionType,
          name:
            getFulfillmentDisplayName(workItem) ?? selectedQueueItem.orderName,
          route:
            workItem.queueType === "dispensing"
              ? (medicationFacts?.routes.join(", ") ?? "-")
              : "-",
          dose: prescriptionFacts?.dose ??
            workItem.sourceSnapshot?.instruction ?? selectedQueueItem.orderName,
          frequency: prescriptionFacts?.frequency ?? "-",
          status: workItem.status === "cancelled" ? "취소" : "요청",
          requestedAt: `${requestedDate} ${selectedQueueItem.time}`,
          doctor: selectedQueueItem.requesterName,
          days: prescriptionFacts?.days !== undefined
            ? String(prescriptionFacts.days)
            : "-",
          doseTiming: prescriptionFacts?.timing ?? "-",
          servings: prescriptionFacts?.servings !== undefined
            ? String(prescriptionFacts.servings)
            : "-",
          amount:
            quantityFacts?.billingQuantity !== undefined
              ? String(quantityFacts.billingQuantity)
              : "-",
          unit:
            prescriptionFacts?.totalQuantityUnit ??
            quantityFacts?.billingUnit ??
            "-",
          quantity:
            quantityFacts?.prescribedTotal !== undefined
              ? String(quantityFacts.prescribedTotal)
              : "-",
          dosageForm: medicationFacts?.dosageForm ?? "-",
          storage: prescriptionFacts?.storage ?? "지시 확인",
          medicationGuide: prescriptionFacts?.medicationGuide ??
            workItem.sourceSnapshot?.instruction ?? "오더 지시 확인",
          assignee: selectedQueueItem.assigneeName ?? "미지정",
          assigneeId: workItem.assignedToUserId ?? undefined,
          assigneeInitial: selectedQueueItem.assigneeName?.slice(0, 1) ?? "-",
          workStatus: rowWorkStatus,
        },
      ],
    },
  ];
}

function getReviewedMedicationFacts(
  workItem?: FulfillmentWorkItem,
): ReviewedMedicationFacts | undefined {
  if (workItem?.queueType !== "dispensing") return undefined;
  const lineage = workItem?.sourceSnapshot?.dispensingLineage;
  if (
    !lineage ||
    (!lineage.clinicalUseAllowed && !lineage.serviceReviewOnly) ||
    (!lineage.sourceClinicalReviewId && !lineage.serviceReviewOnly)
  ) {
    return undefined;
  }
  const snapshot = lineage.dispensingProfileSnapshot;
  const productName = readNonEmptyString(
    snapshot.koreanDraftName,
    snapshot.englishProductName,
  );
  const dosageForm = readNonEmptyString(snapshot.dosageForm);
  const routes = readStringArray(snapshot.routes);
  const species = readStringArray(snapshot.targetSpecies);
  const strength = formatStrengthSnapshot(snapshot.strengthSnapshot);

  return { dosageForm, productName, routes, species, strength };
}

function getDispensingQuantityFacts(
  workItem?: FulfillmentWorkItem,
): DispensingQuantityFacts | undefined {
  if (workItem?.queueType !== "dispensing") return undefined;
  const snapshot = workItem.sourceSnapshot;
  const detailInputs = snapshot?.detailInputs;
  const calculationOutputs = snapshot?.calculationOutputs;
  const dispensingAuthority = snapshot?.dispensingAuthoritySnapshot;
  const prescribedTotal = readNonNegativeNumber(detailInputs?.totalQuantity);
  const confirmedDispenseQuantity = readNonNegativeNumber(
    snapshot?.actualDispenseQuantity,
    calculationOutputs?.actualDispenseQuantity,
    calculationOutputs?.plannedPracticalTotalQuantity,
    snapshot?.totalRequiredDispenseQuantity,
    calculationOutputs?.totalRequiredDispenseQuantity,
  );
  const billingQuantity = readNonNegativeNumber(
    dispensingAuthority?.priceBasis === "per_product_unit"
      ? confirmedDispenseQuantity
      : undefined,
    snapshot?.quantity,
  );
  const billingUnit = readNonEmptyString(
    dispensingAuthority?.billingUnit,
    snapshot?.actualDispenseUnit,
    calculationOutputs?.actualDispenseUnit,
    calculationOutputs?.dispenseUnit,
    snapshot?.salesUnit,
    snapshot?.appliedSalesUnit,
  );

  if (
    prescribedTotal === undefined &&
    billingQuantity === undefined &&
    !billingUnit
  ) {
    return undefined;
  }

  return { billingQuantity, billingUnit, prescribedTotal };
}

function getDispensingPrescriptionFacts(
  workItem?: FulfillmentWorkItem,
): DispensingPrescriptionFacts | undefined {
  if (workItem?.queueType !== "dispensing") return undefined;
  const detailInputs = workItem.sourceSnapshot?.detailInputs;
  if (!detailInputs) return undefined;
  const doseAmount = readNonNegativeNumber(detailInputs.dose);
  const doseUnit = readNonEmptyString(detailInputs.doseUnit);
  const days = readNonNegativeNumber(detailInputs.durationDays);
  const frequencyCode = readNonEmptyString(detailInputs.frequency);
  const timingCode = readNonEmptyString(detailInputs.medicationInstruction);
  const storageCode = readNonEmptyString(detailInputs.storageMethod);
  const totalQuantityUnit = readNonEmptyString(detailInputs.totalQuantityUnit);
  const frequencyLabels: Record<string, string> = {
    once: "1회",
    sid: "하루 1회",
    bid: "하루 2회",
    tid: "하루 3회",
    qid: "하루 4회",
    prn: "필요 시",
    custom: "직접 지시",
  };
  const frequencyCounts: Record<string, number> = {
    once: 1,
    sid: 1,
    bid: 2,
    tid: 3,
    qid: 4,
  };
  const timingLabels: Record<string, string> = {
    before_meal: "식전",
    after_meal: "식후",
    with_meal: "식사와 함께",
    any_time: "시간 무관",
  };
  const storageLabels: Record<string, string> = {
    room_temp: "실온",
    room_temp_light_protected: "실온·차광",
    refrigerated: "냉장",
    refrigerated_light_protected: "냉장·차광",
  };
  return {
    days,
    dose:
      doseAmount !== undefined && doseUnit
        ? `${doseAmount} ${doseUnit}`
        : undefined,
    frequency: frequencyCode
      ? (frequencyLabels[frequencyCode] ?? frequencyCode)
      : undefined,
    medicationGuide: readNonEmptyString(detailInputs.guardianNote),
    servings: frequencyCode ? frequencyCounts[frequencyCode] : undefined,
    storage: storageCode
      ? (storageLabels[storageCode] ?? storageCode)
      : undefined,
    timing: timingCode ? (timingLabels[timingCode] ?? timingCode) : undefined,
    totalQuantityUnit,
  };
}

function readNonEmptyString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === "string" && Boolean(item.trim()),
      )
    : [];
}

function readNonNegativeNumber(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      return value;
    }
  }
  return undefined;
}

function getFulfillmentDisplayName(workItem?: FulfillmentWorkItem) {
  return getFulfillmentOrderDisplayName(workItem?.sourceSnapshot);
}

function formatStrengthSnapshot(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const strengths = value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    const numeratorValue = row.numeratorValue;
    const numeratorUnit = readNonEmptyString(row.numeratorUnit);
    if (typeof numeratorValue !== "number" || !numeratorUnit) return [];
    const denominatorValue = row.denominatorValue;
    const denominatorUnit = readNonEmptyString(row.denominatorUnit);
    return [
      `${numeratorValue} ${numeratorUnit}${
        denominatorUnit
          ? `/${typeof denominatorValue === "number" ? denominatorValue : 1} ${denominatorUnit}`
          : ""
      }`,
    ];
  });
  return strengths.length ? strengths.join(" · ") : undefined;
}

function getDispensingTaskCardTypeLabel(item: OrderQueueItem) {
  if (item.orderTypeCategory === "treatment") return "처치";
  if (item.orderTypeCategory === "dispensing") return "조제";

  return "기타";
}

function getDispensingTaskCardItem(item: OrderQueueItem): EmrTaskQueueCardItem {
  return {
    actionAriaLabel: `${item.patientName} ${item.orderName} 더보기`,
    actionTestId: `order-queue-item-action-${item.id}`,
    assigneeName: item.assigneeName,
    eventActorName: item.requesterName,
    // This line retains the original request time and requester.
    eventKind: item.patientQueue?.status === "re_requested" ? "request" : getTaskQueueEventKindFromStatus(item.statusId),
    eventTime: item.time,
    guardianName: item.guardianName,
    patientName: item.patientName,
    receptionType: item.receptionType,
    // One card for a whole order set: it shows the set name and lists every order on hover.
    secondLineBadgeLabel: item.orderSet
      ? `${getDispensingTaskCardTypeLabel(item)} 세트`
      : getDispensingTaskCardTypeLabel(item),
    secondLineText: item.orderName,
    secondLineTooltipLines: item.orderSet?.memberNames,
    testId: `order-queue-item-${item.id}`,
  };
}

export function DispensingSidePanel({
  onNavigateWorkspaceSurface,
  workspaceId,
}: ShellComponentProps) {
  const panelPresentation = useModuleSidePanel();
  const passivePanel = Boolean(panelPresentation && (!panelPresentation.isCurrentModule || !panelPresentation.visible));
  const searchParams = useModuleSidePanelSearchParams();
  const queryEncounterId = searchParams.get("encounterId");
  const queryWorkItemId = searchParams.get("workItemId");
  const queryQueueItemId = searchParams.get("queueItemId");
  const { selectedQueueItemIds, setModulePanelOpen, setSelectedQueueItem } =
    useLayoutStore();
  const { selectDate, selectedDate, todayDate } =
    useSelectedOperatingDate(workspaceId, searchParams.get("date"));
  const fulfillmentQueue = useDispensingFulfillmentQueue(selectedDate);
  const items = useMemo(
    () => getQueueItemsForWorkspace(workspaceId, fulfillmentQueue.workItems),
    [fulfillmentQueue.workItems, workspaceId],
  );
  const statuses = getOrderQueueStatuses("dispensing");
  useEffect(() => {
    if (passivePanel) return;
    const queryQueueItem =
      findQueueItem(items, queryQueueItemId) ??
      (queryWorkItemId ? findQueueItem(items, `${liveItemPrefix}${queryWorkItemId}`) : undefined) ??
      findQueueItemByEncounterId(items, fulfillmentQueue.workItems, queryEncounterId);

    if (queryQueueItem) {
      setSelectedQueueItem("dispensing", queryQueueItem.id);
      return;
    }

    if (queryEncounterId || queryWorkItemId || queryQueueItemId) {
      setSelectedQueueItem("dispensing", "");
      return;
    }
    if (!selectedQueueItemIds.dispensing) return;
    if (findQueueItem(items, selectedQueueItemIds.dispensing)) return;
    setSelectedQueueItem("dispensing", "");
  }, [passivePanel, fulfillmentQueue.workItems,
    items,
    queryEncounterId,
    queryWorkItemId,
    queryQueueItemId,
    selectedQueueItemIds.dispensing,
    setSelectedQueueItem,
  ]);

  function handleSelectQueueItem(itemId: string) {
    const item = items.find((candidate) => candidate.id === itemId) ?? null;
    const workItem = findFulfillmentForQueueItem(
      item,
      fulfillmentQueue.workItems,
    );

    if (onNavigateWorkspaceSurface) {
      onNavigateWorkspaceSurface(
        buildWorkspaceSurfaceRoute({
          moduleId: "dispensing",
          params: {
            date: selectedDate,
            encounterId: workItem?.encounterId,
            workItemId: workItem?.id,
            queueItemId: itemId,
          },
          removeParams: ["imagingStudyId", "invoiceId", "labResultId", "focusWorkItemId"],
          search: searchParams,
          workspaceId,
        }),
        "dispensing",
      );
      return;
    }

    setSelectedQueueItem("dispensing", itemId);
  }
  function handleSelectDate(date: string) {
    const href = buildWorkspaceSurfaceRoute({
        moduleId: "dispensing",
        params: { date },
        removeParams: [
          "encounterId",
          "imagingStudyId",
          "invoiceId",
          "labResultId",
          "patientId",
          "workItemId",
          "queueItemId",
          "focusWorkItemId",
        ],
        search: searchParams,
        workspaceId,
      });
    if (!panelPresentation || panelPresentation.isCurrentModule) {
      selectDate(date);
      setSelectedQueueItem("dispensing", "");
      setSelectedQueueItem("treatment", "");
    }
    if (panelPresentation) panelPresentation.onDateChange(href);
    else onNavigateWorkspaceSurface?.(href, "dispensing");
  }

  return (
    <EmrOrderQueueSidePanel
      emptyObjectLabel="조제/처치 업무"
      getTaskCardItem={getDispensingTaskCardItem}
      patientGrouping={{ workspaceId, readable: fulfillmentQueue.status !== "permission_denied" }}
      items={items}
      loading={fulfillmentQueue.status === "loading"}
      readStatus={fulfillmentQueue.status === "error" || fulfillmentQueue.status === "permission_denied" ? fulfillmentQueue.status : undefined}
      onRetry={() => { void fulfillmentQueue.refresh(); }}
      loadingTitle="조제/처치 업무를 불러오는 중입니다"
      listLabel="조제/처치 업무"
      statuses={statuses}
      sourceTotalCount={fulfillmentQueue.sourceTotalCount}
      title="조제/처치"
      selectedDate={selectedDate}
      selectedItemId={findQueueItem(items, queryQueueItemId ?? selectedQueueItemIds.dispensing)?.id ?? queryQueueItemId ?? selectedQueueItemIds.dispensing}
      todayDate={todayDate}
      typeFilterPlacement="list-header"
      onCollapse={() => setModulePanelOpen(false)}
      onDateChange={handleSelectDate}
      onSelectItem={handleSelectQueueItem}
    />
  );
}

export function DispensingHeader({
  moduleId,
  workspaceId,
}: ShellComponentProps) {
  const searchParams = useSearchParams();
  const selectedQueueItemId = useSelectedDispensingQueueItemId(moduleId);
  const { selectedDate } = useSelectedOperatingDate(workspaceId, searchParams.get("date"));
  const fulfillmentQueue = useDispensingFulfillmentQueue(selectedDate);
  usePageReadiness(fulfillmentQueue.status === "loading", `${workspaceId}:${selectedDate}:${selectedQueueItemId}`);
  const allowLegacyFixtureFallback = !isLiveAuthRuntime() && isLegacySalesDemoWorkspace(workspaceId);
  const items = useMemo(
    () => getQueueItemsForWorkspace(workspaceId, fulfillmentQueue.workItems),
    [fulfillmentQueue.workItems, workspaceId],
  );
  const selectedQueueItem =
    findQueueItem(items, selectedQueueItemId) ??
    (allowLegacyFixtureFallback
      ? getSelectedOrderQueueItem(moduleId, selectedQueueItemId)
      : null);
  const selectedWorkItem = findFulfillmentForQueueItem(
    selectedQueueItem,
    fulfillmentQueue.workItems,
  );
  const selectedEncounterId = selectedWorkItem?.encounterId;
  const localPatient = allowLegacyFixtureFallback
    ? mockPatients.find((item) => item.workspaceId === workspaceId && (
        selectedWorkItem?.patientId
          ? item.id === selectedWorkItem.patientId
          : !selectedWorkItem && item.name === selectedQueueItem?.patientName
      ))
    : undefined;
  const localProfile = localPatient ? getMockPatientBundle(localPatient.id) : undefined;
  const localEncounter = localProfile?.encounters.find((item) => item.id === (selectedEncounterId ?? searchParams.get("encounterId")));
  const profileInteractions = usePatientContextProfileInteractions({
    allowLocalProfiles: allowLegacyFixtureFallback,
    encounter: localEncounter,
    encounterId: selectedEncounterId,
    guardian: localProfile?.primaryGuardian,
    includeMemoSummaries: true,
    patient: localPatient,
    patientId: selectedWorkItem?.patientId,
    workspaceId,
  });
  const latestVitals = usePatientLatestVitalItems({
    encounterId: selectedEncounterId,
    fallbackItems: allowLegacyFixtureFallback
      ? [
          {
            label: "체중",
            value: selectedQueueItem?.patientWeight ?? patient.weight,
          },
          {
            label: "체온",
            value: selectedQueueItem?.patientTemperature ?? patient.temperature,
          },
          {
            label: "호흡",
            value: selectedQueueItem?.patientRespiration ?? patient.respiration,
          },
          {
            label: "혈압",
            value:
              selectedQueueItem?.patientBloodPressure ?? patient.bloodPressure,
          },
        ]
      : undefined,
    workspaceId,
  });
  const { vitalAction, vitalDialog } = useContextVitalEditor({
    encounterId: selectedEncounterId,
    encounterIsActive: Boolean(
      selectedWorkItem &&
        selectedWorkItem.status !== "completed" &&
        selectedWorkItem.status !== "cancelled",
    ),
    latestVitals,
    workspaceId,
  });

  if (!selectedQueueItem) {
    return <EmrMainContentHeader aria-hidden="true" heightMode="fixed" />;
  }

  return (
    <>
    <EmrMainContentHeader heightMode="fixed">
      <EmrPatientContextBar
        key={selectedEncounterId ?? selectedQueueItem.id}
        guardianInteraction={profileInteractions.guardianInteraction}
        guardianItems={profileInteractions.guardianItems}
        patientInteraction={profileInteractions.patientInteraction}
        patientItems={profileInteractions.patientItems}
        vitalAction={vitalAction}
        vitalItems={latestVitals.items}
        memoActions={profileInteractions.memoActions}
      />
    </EmrMainContentHeader>
    {vitalDialog}
    </>
  );
}

function getDispensingInstructionType(
  selectedQueueItem: OrderQueueItem | null,
) {
  return selectedQueueItem?.orderTypeCategory === "treatment" ? "처치" : "조제";
}

// Same "YYYY.MM.DD HH:MM" form as the instruction 요청 일시.
function formatInstructionInfoDateTime(dateTime: string) {
  const date = getOperatingDateFromIso(dateTime)?.replaceAll("-", ".");
  const time = formatOperatingShortTime(dateTime);
  return date && time !== "-" ? `${date} ${time}` : "미시작";
}

export function DispensingContentAside({
  moduleId,
  onNavigateWorkspaceSurface,
  workspaceId,
}: ShellComponentProps) {
  const searchParams = useSearchParams();
  const selectedQueueItemId = useSelectedDispensingQueueItemId(moduleId);
  const setContentAsideOpen = useLayoutStore((state) => state.setContentAsideOpen);
  const setSelectedQueueItem = useLayoutStore((state) => state.setSelectedQueueItem);
  const { selectedDate } = useSelectedOperatingDate(workspaceId, searchParams.get("date"));
  const fulfillmentQueue = useDispensingFulfillmentQueue(selectedDate);
  const allowLegacyFixtureFallback = isLegacySalesDemoWorkspace(workspaceId);
  const items = useMemo(
    () => getQueueItemsForWorkspace(workspaceId, fulfillmentQueue.workItems),
    [fulfillmentQueue.workItems, workspaceId],
  );
  const selectedQueueItem =
    findQueueItem(items, selectedQueueItemId) ??
    (allowLegacyFixtureFallback
      ? getSelectedOrderQueueItem(moduleId, selectedQueueItemId)
      : null);
  const selectedWorkItem = findFulfillmentForQueueItem(
    selectedQueueItem,
    fulfillmentQueue.workItems,
  );
  const history = usePatientFulfillmentHistory(
    workspaceId,
    selectedWorkItem?.patientId ?? undefined,
    ["dispensing", "treatment"],
  );
  // An open set card marks every one of its orders in the patient's history.
  const selectedWorkItemIds = new Set(
    getQueueItemWorkItems(selectedQueueItem, fulfillmentQueue.workItems).map((item) => item.id),
  );

  if (!selectedQueueItem) return null;

  const historyItems = history.workItems.filter(
    (item): item is typeof item & { queueType: FulfillmentQueueType } =>
      item.queueType === "dispensing" || item.queueType === "treatment",
  );
  const byTask = new Map<string, typeof historyItems>();
  for (const item of historyItems) {
    const key = item.taskId
      ? `${item.queueType}:${item.taskId}:${item.taskAttemptNo ?? item.requestCycle}:${item.status}:${item.assignedToUserId ?? ""}`
      : item.id;
    byTask.set(key, [...(byTask.get(key) ?? []), item]);
  }
  const entries: PatientHistoryEntry[] = allowLegacyFixtureFallback && !selectedWorkItem
    ? /^\d{2}:\d{2}$/.test(selectedQueueItem.time)
      ? [{
          id: selectedQueueItem.id,
          category: selectedQueueItem.orderTypeCategory === "treatment" ? "treatment" : "dispensing",
          title: selectedQueueItem.orderName,
          timestamp: `${selectedDate}T${selectedQueueItem.time}:00+09:00`,
          status: getQueueStatusLabel(moduleId, selectedQueueItem),
          assignee: selectedQueueItem.assigneeName,
        }]
      : []
    : [...byTask.values()].map((taskItems) => {
        const first = taskItems[0];
        const orderNames = taskItems.map((item) => getFulfillmentDisplayName(item) ?? "오더명 없음");
        const date = getOperatingDateFromIso(first.createdAt) ?? selectedDate;
        const targetModule = first.queueType === "treatment" ? "treatment" : "dispensing";
        return {
          id: first.id,
          category: first.queueType,
          title: orderNames[0],
          orderNames,
          timestamp: first.createdAt,
          status: getPatientHistoryStatus(first.status),
          assignee: first.assignedToUserId
            ? history.assigneeNames[first.assignedToUserId] ?? getFulfillmentAssigneeName(first) ?? "확인 불가"
            : undefined,
          selected: taskItems.some((item) => selectedWorkItemIds.has(item.id)),
          onSelect: () => {
            if (onNavigateWorkspaceSurface) {
              onNavigateWorkspaceSurface(
                buildWorkspaceSurfaceRoute({
                  moduleId: targetModule,
                  params: { date, encounterId: first.encounterId, workItemId: first.id },
                  removeParams: ["imagingStudyId", "invoiceId", "labResultId", "focusWorkItemId"],
                  search: searchParams,
                  workspaceId,
                }),
                targetModule,
              );
            } else if (date === selectedDate) {
              setSelectedQueueItem(targetModule, `${liveItemPrefix}${first.id}`);
            }
          },
        };
      });

  return <PatientHistoryAside
    id="dispensing-content-aside"
    label="조제/처치 이력"
    entries={entries}
    key={`${workspaceId}:${selectedWorkItem?.patientId ?? selectedQueueItem.id}`}
    kind="fulfillment"
    showCategories
    refreshing={history.refreshing}
    readError={history.readError}
    onRetry={history.refresh}
    status={allowLegacyFixtureFallback && !selectedWorkItem ? "ready" : history.status}
    onCollapse={() => setContentAsideOpen(false)}
  />;
}

function cloneOrderTableGroups(queueItemId?: string): OrderTableGroup[] {
  return getOrderTableGroupsForQueueItem(queueItemId).map((group) => ({
    ...group,
    assigneeIds: [...group.assigneeIds],
    rows: group.rows.map((row) => ({
      ...row,
      diffs: row.diffs ? { ...row.diffs } : undefined,
    })),
  }));
}

function isEditableOrder(row: Order) {
  return (
    row.status !== "완료" && row.status !== "취소" && row.workStatus !== "완료"
  );
}

function findTechnician(technicianId: string) {
  return (
    technicianUsers.find((technician) => technician.id === technicianId) ??
    currentTechnician
  );
}

function assignOrder(row: Order, technician: TechnicianUser): Order {
  return {
    ...row,
    assigneeId: technician.id,
    assignee: technician.name,
    assigneeInitial: technician.initial,
  };
}

function clearOrderAssignee(row: Order): Order {
  return {
    ...row,
    assigneeId: undefined,
    assignee: "미지정",
    assigneeInitial: "미",
  };
}

function getRequestedStatus(row: Order) {
  return row.warningMessage || row.diffs ? "재요청" : "요청";
}

function getGroupAssigneeIds(rows: Order[]) {
  return Array.from(
    new Set(
      rows
        .map((row) => row.assigneeId)
        .filter((assigneeId): assigneeId is string => Boolean(assigneeId)),
    ),
  );
}

function getAssigneeSummary(assigneeIds: string[]) {
  if (!assigneeIds.length) return "미지정";

  return assigneeIds
    .map((assigneeId) => findTechnician(assigneeId).name)
    .join(" · ");
}

function completeOrders(rows: Order[], rowIds: string[]) {
  const selected = new Set(rowIds);

  return rows.map((row) =>
    selected.has(row.id)
      ? {
          ...row,
          status: "완료" as const,
          workStatus: "완료" as const,
          warningMessage: undefined,
          diffs: undefined,
        }
      : row,
  );
}

function startOrderGroup(group: OrderTableGroup) {
  const rows = group.rows.map((row) => {
    if (!isEditableOrder(row)) return row;

    const assignedRow = row.assigneeId
      ? row
      : assignOrder(row, currentTechnician);

    return {
      ...assignedRow,
      status: "조제중" as const,
      workStatus: "대기" as const,
    };
  });

  return {
    ...group,
    workStatus: "진행중" as const,
    assigneeIds: getGroupAssigneeIds(rows),
    rows,
  };
}

function cancelOrderGroupAssignment(group: OrderTableGroup) {
  const rows = group.rows.map((row) => {
    if (!isEditableOrder(row)) return row;

    return clearOrderAssignee({
      ...row,
      status: getRequestedStatus(row),
      workStatus: "대기" as const,
    });
  });

  return {
    ...group,
    workStatus: "요청" as const,
    assigneeIds: [],
    rows,
  };
}

function completeOrderGroup(group: OrderTableGroup) {
  const rows = group.rows.map((row) =>
    row.status === "취소"
      ? row
      : {
          ...row,
          status: "완료" as const,
          workStatus: "완료" as const,
          warningMessage: undefined,
          diffs: undefined,
        },
  );

  return {
    ...group,
    workStatus: "완료" as const,
    assigneeIds: getGroupAssigneeIds(rows),
    rows,
  };
}

function completeInstructionGroup(group: OrderTableGroup) {
  const rows = group.rows.map((row) => ({
    ...row,
    status: "완료" as const,
    workStatus: "완료" as const,
    warningMessage: undefined,
    diffs: undefined,
  }));

  return {
    ...group,
    workStatus: "완료" as const,
    assigneeIds: getGroupAssigneeIds(rows),
    rows,
  };
}

function assignOrderInGroup(
  group: OrderTableGroup,
  rowId: string,
  technicianId: string,
) {
  const technician = findTechnician(technicianId);
  const rows = group.rows.map((row) =>
    row.id === rowId && isEditableOrder(row)
      ? assignOrder(row, technician)
      : row,
  );

  return {
    ...group,
    assigneeIds: getGroupAssigneeIds(rows),
    rows,
  };
}

function GroupStatusAction({
  group,
  statusLabel,
  completeLabel,
  size = "xs",
  onStart,
  onComplete,
  onCancelAssignment,
}: {
  group: OrderTableGroup;
  statusLabel: string;
  completeLabel: string;
  size?: "xs" | "sm";
  onStart: () => void;
  onComplete: () => void;
  onCancelAssignment: () => void;
}) {
  if (group.workStatus === "완료") {
    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        disabled
        className="border-[var(--emr-status-success-border)] bg-card text-[var(--emr-status-success-text)]"
      >
        <CheckIcon data-icon="inline-start" />
        {completeLabel}
      </Button>
    );
  }

  if (group.workStatus === "진행중") {
    return (
      <ButtonGroup aria-label={`${group.title} 상태 액션`}>
        <Button
          type="button"
          variant="outline"
          size={size}
          className="border-r-transparent border-[var(--emr-status-info-border)] bg-[var(--emr-status-info-bg)] text-[var(--emr-status-info-text)]"
        >
          {statusLabel}
        </Button>
        <ButtonGroupSeparator className="border-[var(--emr-status-info-border)]" />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={`${group.title} 상태 액션 열기`}
                variant="outline"
                size={size === "xs" ? "icon-xs" : size === "sm" ? "icon-sm" : "icon"}
                className="border-l-transparent border-[var(--emr-status-info-border)] bg-[var(--emr-status-info-bg)] text-[var(--emr-status-info-text)]"
              />
            }
          >
            <ChevronDownIcon className={size === "sm" ? "size-3" : undefined} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem
              className="h-8 cursor-pointer"
              onClick={onComplete}
            >
              <CheckIcon className="size-3" />
              완료
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="h-8 cursor-pointer"
              onClick={onCancelAssignment}
            >
              담당취소
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>
    );
  }

  return (
    <Button type="button" size={size} onClick={onStart}>
      담당하기
      <ChevronDownIcon data-icon="inline-end" />
    </Button>
  );
}

function DispensingFulfillmentQueueNotice({
  onRetry,
  status,
}: {
  onRetry: () => void;
  status: DispensingFulfillmentQueueStatus;
}) {
  if (status === "ready" || status === "idle" || status === "empty" || status === "loading") return null;

  if (status === "permission_denied") {
    return (
      <EmrInlineAlert
        severity="error"
        title="조제/처치 업무 큐 권한이 없습니다."
        testId="dispensing-fulfillment-state"
      >
        현재 사용자 권한으로 fulfillment work item을 조회할 수 없습니다.
      </EmrInlineAlert>
    );
  }

  if (status === "error") {
    return (
      <EmrInlineAlert
        severity="warning"
        title="조제/처치 업무 큐를 불러오지 못했습니다."
        action={
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="bg-card"
            data-testid="dispensing-fulfillment-retry-button"
            onClick={onRetry}
          >
            다시 시도
          </Button>
        }
        testId="dispensing-fulfillment-state"
      >
        기존 지시서 fallback은 유지하지만, 실제 업무 큐 상태는 다시 확인해야
        합니다.
      </EmrInlineAlert>
    );
  }

  return null;
}

export function DispensingContent({
  onNavigateWorkspaceSurface,
  hasRightPanel,
  moduleId,
  workspaceId,
}: ShellComponentProps) {
  const searchParams = useSearchParams();
  const selectedQueueItemId = useSelectedDispensingQueueItemId(moduleId);
  const focusWorkItemId = searchParams.get("focusWorkItemId");
  const { selectedDate } = useSelectedOperatingDate(workspaceId, searchParams.get("date"));
  const fulfillmentQueue = useDispensingFulfillmentQueue(selectedDate);
  const allowLegacyFixtureFallback = !focusWorkItemId && isLegacySalesDemoWorkspace(workspaceId);
  const currentWorkspaceQueueItems = useMemo(
    () => getQueueItemsForRuntime(fulfillmentQueue.workItems, { allowFixtureItems: allowLegacyFixtureFallback }),
    [allowLegacyFixtureFallback, fulfillmentQueue.workItems],
  );
  const selectedQueueItem = useMemo(() => {
    return (
      findQueueItem(currentWorkspaceQueueItems, selectedQueueItemId) ??
      (allowLegacyFixtureFallback
        ? getSelectedOrderQueueItem(moduleId, selectedQueueItemId)
        : null)
    );
  }, [
    allowLegacyFixtureFallback,
    currentWorkspaceQueueItems,
    moduleId,
    selectedQueueItemId,
  ]);

  usePageReadiness(fulfillmentQueue.status === "loading", `${workspaceId}:${selectedDate}:${selectedQueueItemId}`);
  const focusedWorkItemDatePending = useFocusedWorkItemDate(workspaceId, focusWorkItemId, selectedDate, fulfillmentQueue);
  usePageReadiness(focusedWorkItemDatePending, `${workspaceId}:focus:${focusWorkItemId}`);

  return (
    <DispensingContentBody
      fulfillmentQueue={fulfillmentQueue}
      onOpenChart={onNavigateWorkspaceSurface ? (encounterId, chartId, focusOrderId) => chartId
        ? onNavigateWorkspaceSurface(
          buildOrderChartRoute({ chartId, date: selectedDate, encounterId, focusOrderId, workspaceId }),
          "treatment",
          { tab: "new" },
        )
        : onNavigateWorkspaceSurface(
          buildWorkspaceSurfaceRoute({ moduleId: "treatment", params: { encounterId }, workspaceId }),
          "treatment",
        ) : undefined}
      key={selectedQueueItem?.id ?? "default"}
      hasRightPanel={hasRightPanel}
      moduleId={moduleId}
      workspaceId={workspaceId}
      selectedDate={selectedDate}
      focusWorkItemId={focusWorkItemId}
      allowLegacyFixtureFallback={allowLegacyFixtureFallback}
      queueItemCount={currentWorkspaceQueueItems.length}
      selectedQueueItem={selectedQueueItem}
    />
  );
}

/**
 * A chart shortcut names the worklist day it expects. When the item is filed under
 * another day (e.g. its due date), read that one item and move to its day.
 */
function useFocusedWorkItemDate(
  workspaceId: string,
  focusWorkItemId: string | null,
  selectedDate: string,
  queue: Pick<ReturnType<typeof useDispensingFulfillmentQueue>, "status" | "workItems">,
) {
  const missing = Boolean(focusWorkItemId && (queue.status === "ready" || queue.status === "empty") &&
    !queue.workItems.some((item) => item.id === focusWorkItemId));
  const lookupKey = missing ? `${focusWorkItemId}:${selectedDate}` : "";
  const [settledLookupKey, setSettledLookupKey] = useState("");
  useEffect(() => {
    if (!missing || !focusWorkItemId) return;
    const abort = new AbortController();
    void (async () => {
      try {
        // This screen serves both queues, and a read names one.
        const reads = await Promise.all((["dispensing", "treatment"] as const).map(async (queueType) => {
          const response = await fetch(
            `/api/workspaces/${encodeURIComponent(workspaceId)}/fulfillment/work-items?queueType=${queueType}&workItemId=${encodeURIComponent(focusWorkItemId)}`,
            { cache: "no-store", signal: abort.signal, headers: { "x-clair-demo-session-user-id": "user-tech" } },
          );
          if (!response.ok) return [];
          const body: { ok: boolean; workItems?: SharedFulfillmentWorkItem[] } = await response.json();
          return body.ok ? body.workItems ?? [] : [];
        }));
        const item = reads.flat().find((candidate) => candidate.id === focusWorkItemId);
        // Same day rule as the worklist's server-side date filter.
        const date = item && (getOperatingDateFromIso(item.dueAt ?? undefined) ?? getOperatingDateFromIso(item.createdAt));
        if (abort.signal.aborted || !date || date === selectedDate) return;
        const url = new URL(window.location.href);
        url.searchParams.set("date", date);
        // A null state lets the router see the new date.
        window.history.replaceState(null, "", `${url.pathname}${url.search}`);
      } catch {
        // The "not found" state stays, with its retry.
      } finally {
        if (!abort.signal.aborted) setSettledLookupKey(`${focusWorkItemId}:${selectedDate}`);
      }
    })();
    return () => abort.abort();
  }, [focusWorkItemId, missing, selectedDate, workspaceId]);
  /** True while the item's own day is being looked up. */
  return Boolean(lookupKey) && settledLookupKey !== lookupKey;
}

function DispensingContentBody({
  onOpenChart,
  allowLegacyFixtureFallback,
  hasRightPanel,
  fulfillmentQueue,
  moduleId,
  workspaceId,
  selectedDate,
  focusWorkItemId,
  queueItemCount,
  selectedQueueItem,
}: DispensingContentBodyProps & {
  focusWorkItemId?: string | null;
  onOpenChart?: (encounterId: string, chartId?: string, focusOrderId?: string) => void;
  fulfillmentQueue: ReturnType<typeof useDispensingFulfillmentQueue>;
}) {
  const documentLayout = useWorkspaceDocumentLayout();
  const {
    contentAsideOpen,
    rightPanelOpen,
    setContentAsideOpen,
    setRightPanelOpen,
  } = useLayoutStore();
  const selectedQueueItemId = selectedQueueItem?.id;
  const selectedFulfillmentWorkItem = useMemo(
    () =>
      selectedQueueItem ? findFulfillmentForQueueItem(
        selectedQueueItem,
        fulfillmentQueue.workItems,
        focusWorkItemId,
      ) : undefined,
    [focusWorkItemId, fulfillmentQueue.workItems, selectedQueueItem],
  );
  // The 지시서 covers the whole set, so a change to any of its orders reloads it.
  const instructionRevisionKey = useMemo(
    () => selectedFulfillmentWorkItem && selectedQueueItem?.orderSet
      ? getQueueItemWorkItems(selectedQueueItem, fulfillmentQueue.workItems)
          .map((item) => `${item.id}:${item.rowRevision}:${item.pauseReason ?? ""}`).sort().join(",")
      : selectedFulfillmentWorkItem
        ? `${selectedFulfillmentWorkItem.rowRevision}:${selectedFulfillmentWorkItem.pauseReason ?? ""}`
        : undefined,
    [fulfillmentQueue.workItems, selectedFulfillmentWorkItem, selectedQueueItem],
  );
  const instruction = useFulfillmentInstruction(
    !allowLegacyFixtureFallback ? selectedFulfillmentWorkItem?.workspaceId : undefined,
    !allowLegacyFixtureFallback ? selectedFulfillmentWorkItem?.id : undefined,
    instructionRevisionKey,
    fulfillmentQueue.applyInstructionDocument,
  );
  // A loaded 지시서 tells the queue whether its set task is still open (see openSetTaskIds).
  const applyInstructionDocument = fulfillmentQueue.applyInstructionDocument;
  useEffect(() => {
    if (instruction.document) applyInstructionDocument(instruction.document);
  }, [applyInstructionDocument, instruction.document]);
  const { session: actorSession } = useAuthClient();
  const actor = useSharedReadActorScope(actorSession);
  // A set card is one unit: cancelled only once every order is cancelled.
  const setWorkItems = useMemo(
    () => selectedQueueItem?.orderSet ? getQueueItemWorkItems(selectedQueueItem, fulfillmentQueue.workItems) : [],
    [fulfillmentQueue.workItems, selectedQueueItem],
  );
  const statusMembers = setWorkItems.length > 1 ? setWorkItems : selectedFulfillmentWorkItem ? [selectedFulfillmentWorkItem] : [];
  const statusNotice = useWorkStatusChangeNotice(workspaceId, actor, !allowLegacyFixtureFallback && selectedFulfillmentWorkItem
    ? buildWorkStatusNoticeTarget({
        id: setWorkItems.length > 1 ? `set:${setWorkItems.map((member) => member.id).join(",")}` : selectedFulfillmentWorkItem.id,
        status: setWorkItems.length > 1 ? getOrderSetDisplayStatus(setWorkItems) : selectedFulfillmentWorkItem.status,
        orderName: instruction.document?.name ?? (setWorkItems.length > 1 ? selectedQueueItem?.orderName : getFulfillmentDisplayName(selectedFulfillmentWorkItem)) ?? "오더",
        members: statusMembers,
        assignee: setWorkItems.length > 1 ? getOrderSetActionMember(setWorkItems) : selectedFulfillmentWorkItem,
      })
    : undefined);
  const focusedItemId = selectedFulfillmentWorkItem?.id === focusWorkItemId
    ? focusWorkItemId ?? undefined
    : undefined;
  const [preworkCompletionRoot, setPreworkCompletionRoot] = useState<string | null>(null);
  const instructionScope = instruction.document ? `${instruction.document.rootTaskId}:${instruction.document.queueType}` : null;
  const firstStartedAt = instruction.document?.firstStartedAt;
  const keepStartedRerequestOpen = firstStartedAt && instruction.document?.mainAssigneeId
    && hasPendingInstructionRerequest(instruction.document);
  const preworkEligible = !allowLegacyFixtureFallback && instruction.document && selectedFulfillmentWorkItem
    && !instruction.document.finalized && !instruction.document.pauseReason && !selectedFulfillmentWorkItem.pauseReason
    && instruction.document.items.length > 0
    && (preworkCompletionRoot === instructionScope
      || (isWaitingInstruction(instruction.document) && !keepStartedRerequestOpen));
  const entry = useOrderPrework({
    preserveLayoutWhilePending: true,
    scopeKey: `${workspaceId}:${selectedFulfillmentWorkItem?.id ?? ""}:${instructionScope ?? ""}`,
    requested: Boolean(preworkEligible),
    ownsWork: Boolean(instruction.document?.canStart),
    pending: !allowLegacyFixtureFallback && Boolean(selectedFulfillmentWorkItem) && instruction.loading,
  });
  const prework = preworkEligible && (entry.show || preworkCompletionRoot === instructionScope);
  // Re-reads after 담당하기/업무 시작 refresh the open 지시서 in place; only the first read waits.
  usePageReadiness(instruction.initialLoading, `${workspaceId}:${selectedFulfillmentWorkItem?.id}:${entry.show ? "entry" : "instruction"}`);
  // Any order of an open set can still wait for its medication order.
  const medicationLinkPendingItem = (selectedQueueItem?.orderSet
    ? getQueueItemWorkItems(selectedQueueItem, fulfillmentQueue.workItems)
    : selectedFulfillmentWorkItem ? [selectedFulfillmentWorkItem] : []
  ).find((item) => item.queueType === "treatment"
    && item.sourceSnapshot?.detailSchemaVersion === 3
    && item.sourceSnapshot.detailInputs?.administrationPolicy === "separate_medication_order"
    && !item.sourceSnapshot.detailInputs.linkedMedicationOrderId
    && item.status === "requested");
  const initialTableGroups = useMemo(() =>
    selectedFulfillmentWorkItem
      ? createLiveOrderTableGroups(
          selectedQueueItem,
          selectedFulfillmentWorkItem,
        )
      : allowLegacyFixtureFallback
        ? cloneOrderTableGroups(selectedQueueItemId)
        : createLiveOrderTableGroups(
            selectedQueueItem,
            selectedFulfillmentWorkItem,
          ),
    [
      allowLegacyFixtureFallback,
      selectedFulfillmentWorkItem,
      selectedQueueItem,
      selectedQueueItemId,
    ],
  );
  const tableGroupsSource = selectedFulfillmentWorkItem
    ? `${selectedFulfillmentWorkItem.id}:${selectedFulfillmentWorkItem.rowRevision}`
    : `fixture:${selectedQueueItemId ?? "none"}`;
  const [tableGroupsState, setTableGroupsState] = useState<{
    groups: OrderTableGroup[];
    source: string;
  }>(() => ({ groups: initialTableGroups, source: tableGroupsSource }));
  const tableGroups =
    tableGroupsState.source === tableGroupsSource
      ? tableGroupsState.groups
      : initialTableGroups;
  const setTableGroups = useCallback(
    (updater: SetStateAction<OrderTableGroup[]>) => {
      setTableGroupsState((current) => {
        const currentGroups =
          current.source === tableGroupsSource
            ? current.groups
            : initialTableGroups;
        const groups =
          typeof updater === "function" ? updater(currentGroups) : updater;

        return { groups, source: tableGroupsSource };
      });
    },
    [initialTableGroups, tableGroupsSource],
  );
  const selectedQueueStatusLabel = getQueueStatusLabel(
    moduleId,
    selectedQueueItem,
  );
  const [orderGroupFilter, setOrderGroupFilter] =
    useState<OrderGroupFilter>("all");
  const [collapsedOrderGroupIds, setCollapsedOrderGroupIds] = useState<
    Set<string>
  >(() => new Set());
  const [tableDensity, setTableDensity] = useState<EmrTableDensity>("compact");
  const [mutationState, setMutationState] = useState<
    "idle" | "saving" | "error"
  >("idle");
  const primaryGroup = tableGroups[0];
  const totalOrderCount = tableGroups.reduce(
    (total, group) => total + group.rows.length,
    0,
  );
  // #9: the instruction document is split into 경구제/기타 by route, not by legacy table groups.
  const instructionDocument = selectedFulfillmentWorkItem && !allowLegacyFixtureFallback ? instruction.document : null;
  const instructionRouteGroups = useMemo(
    () => instructionDocument ? getInstructionRouteGroups(createInstructionView(instructionDocument).orders) : null,
    [instructionDocument],
  );
  const countInstructionItems = (tab?: "oral" | "other") => (instructionRouteGroups ?? [])
    .filter((group) => !tab || group.tab === tab)
    .reduce((total, group) => total + group.orders.reduce((sum, order) => sum + order.items.length, 0), 0);
  const allOrderCount = instructionRouteGroups ? countInstructionItems() : totalOrderCount;
  const regularOrderCount = instructionRouteGroups
    ? countInstructionItems("oral")
    : tableGroups.find((group) => group.id === "oral")?.rows.length ?? 0;
  const otherOrderCount = instructionRouteGroups
    ? countInstructionItems("other")
    : tableGroups.find((group) => group.id === "other")?.rows.length ?? 0;
  // A tab that lost its items (e.g. after a re-request) falls back to 전체.
  const effectiveOrderGroupFilter: OrderGroupFilter =
    (orderGroupFilter === "oral" && regularOrderCount === 0) || (orderGroupFilter === "other" && otherOrderCount === 0)
      ? "all"
      : orderGroupFilter;
  const visibleTableGroups =
    orderGroupFilter === "all"
      ? tableGroups
      : tableGroups.filter((group) => group.id === orderGroupFilter);
  const orderGroupFilterItems = [
    {
      value: "all" as const,
      label: "전체",
      count: allOrderCount > 0 ? allOrderCount : undefined,
      disabled: allOrderCount === 0,
    },
    {
      value: "oral" as const,
      label: "경구제",
      count: regularOrderCount > 0 ? regularOrderCount : undefined,
      disabled: regularOrderCount === 0,
    },
    {
      value: "other" as const,
      label: "기타",
      count: otherOrderCount > 0 ? otherOrderCount : undefined,
      disabled: otherOrderCount === 0,
    },
  ];

  const instructionType = getDispensingInstructionType(selectedQueueItem);
  const statusLabel = instructionType === "처치" ? "처치중" : "조제중";
  const completeLabel = instructionType === "처치" ? "처치완료" : "조제완료";
  const historyLabel = `${instructionType} 이력`;
  const primaryAssigneeSummary = primaryGroup
    ? getAssigneeSummary(primaryGroup.assigneeIds)
    : "미지정";
  const primaryStartStatus =
    primaryGroup?.workStatus === "진행중"
      ? statusLabel
      : primaryGroup?.workStatus === "완료"
        ? completeLabel
        : "대기중";
  const instructionRequestedAt =
    primaryGroup?.rows[0]?.requestedAt ?? "2026.04.14 10:30";
  const usesInstructionWorkspace = Boolean(selectedFulfillmentWorkItem && !allowLegacyFixtureFallback);
  const instructionRequester = selectedQueueItem?.requesterName ?? "이수지";
  const instructionAssignee = instruction.document
    ? instruction.document.mainAssigneeName ?? "미지정"
    : selectedQueueItem?.assigneeName ?? primaryAssigneeSummary;
  const instructionStartStatus = selectedFulfillmentWorkItem?.pauseReason ? "일시중지" : instruction.document
    ? getInstructionStatusLabel(instruction.document)
    : selectedQueueItem
      ? selectedQueueStatusLabel
      : primaryStartStatus;
  const instructionStatusBadge = (
    <EmrStatusBadge label={instructionStartStatus} marker={instructionStartStatus === "일시중지" ? "icon" : "none"} testId="instruction-status-label" />
  );
  // Start time sits next to 요청 일시 in the info bar, in the same date+time form; status sits next to the title.
  const instructionStartedAtLabel = firstStartedAt
    ? formatInstructionInfoDateTime(firstStartedAt)
    : selectedQueueItem?.startedAt && selectedQueueItem.startedAt !== "미시작"
      ? `${instructionRequestedAt.slice(0, 10)} ${selectedQueueItem.startedAt}`
      : "미시작";
  const instructionInfoItems: EmrDocumentInfoItem[] = [
    { label: "요청 일시", value: instructionRequestedAt },
    { label: `${instructionType} 시작 일시`, value: instructionStartedAtLabel },
    { label: "요청 수의사", value: instructionRequester },
    ...(!usesInstructionWorkspace ? [{ label: `${instructionType} 담당`, value: instructionAssignee }] : []),
  ];
  const updateGroup = (
    groupId: string,
    updater: (group: OrderTableGroup) => OrderTableGroup,
  ) => {
    setTableGroups((current) =>
      current.map((group) => (group.id === groupId ? updater(group) : group)),
    );
  };

  if (fulfillmentQueue.status === "loading" && !selectedQueueItem) {
    return <EmrContentLoadingState testId="dispensing-content-loading-state" title="조제/처치 업무를 불러오는 중입니다" />;
  }

  if (!selectedQueueItem && (fulfillmentQueue.status === "error" || fulfillmentQueue.status === "permission_denied")) {
    return <div className="flex h-full min-h-0 flex-col px-4 py-3"><DispensingFulfillmentQueueNotice status={fulfillmentQueue.status} onRetry={fulfillmentQueue.refresh} /></div>;
  }

  const instructionTargetMissing = focusedItemId && instruction.document &&
    !instruction.document.items.some(item => item.id === focusedItemId);
  if ((!selectedQueueItem && focusWorkItemId) || instructionTargetMissing) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center px-4">
        <EmrEmptyState
          kind="no-scope-result"
          priority="supporting"
          surface="content"
          title="연결된 조제·처치 오더를 찾을 수 없습니다"
          description={instructionTargetMissing ? "차트에서 지시서를 다시 열어 주세요." : undefined}
          primaryAction={instructionTargetMissing ? undefined :
            <Button variant="outline" onClick={() => void fulfillmentQueue.refresh()}>다시 조회</Button>}
        />
      </div>
    );
  }

  if (!selectedQueueItem) {
    const sourceQueueItemCount =
      fulfillmentQueue.sourceTotalCount ?? queueItemCount;
    const hasQueueItems = sourceQueueItemCount > 0;

    return (
      <div className="flex h-full min-h-0 flex-col bg-[var(--emr-surface-workspace)] px-4 py-3">
        <DispensingFulfillmentQueueNotice
          status={fulfillmentQueue.status}
          onRetry={fulfillmentQueue.refresh}
        />
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <EmrEmptyState
            kind={hasQueueItems ? "no-scope-result" : "upstream-pending"}
            priority="supporting"
            size="xl"
            surface="content"
            description={
              hasQueueItems
                ? "대기열에서 조제/처치 업무를 선택하면 상세가 표시됩니다."
                : "오늘 표시할 조제/처치 업무가 없습니다."
            }
            primaryAction={
              hasQueueItems ? undefined : (
                <Button
                  size="default"
                  variant="outline"
                  className="rounded-full border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] shadow-[var(--clair-shadow-xs)]"
                  disabled={fulfillmentQueue.status === "loading"}
                  onClick={() => void fulfillmentQueue.refresh()}
                >
                  <CdsActionsRefreshCcwIcon
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  새로고침
                </Button>
              )
            }
            testId="dispensing-content-empty-state"
            title={
              hasQueueItems
                ? "조제/처치 대기열에서 항목을 선택해 주세요"
                : "조제/처치 업무가 없습니다"
            }
          />
        </div>
      </div>
    );
  }
  const completeGroupRows = (groupId: string, rowIds: string[]) => {
    setTableGroups((current) =>
      current.map((group) => {
        if (group.id !== groupId) return group;

        const rows = completeOrders(group.rows, rowIds);
        const activeRows = rows.filter((row) => row.status !== "취소");
        const allActiveRowsCompleted = activeRows.every(
          (row) => row.workStatus === "완료",
        );

        return {
          ...group,
          workStatus: allActiveRowsCompleted ? "완료" : group.workStatus,
          assigneeIds: getGroupAssigneeIds(rows),
          rows,
        };
      }),
    );
  };
  const assignGroupOrder = (
    groupId: string,
    rowId: string,
    technicianId: string,
  ) => {
    updateGroup(groupId, (group) =>
      assignOrderInGroup(group, rowId, technicianId),
    );
  };
  const updateSelectedFulfillmentStatus = async (
    target: "in_progress" | "completed" | "requested",
  ) => {
    if (!selectedFulfillmentWorkItem) return true;
    const transitionPath = getFulfillmentTransitionPath(
      selectedFulfillmentWorkItem.status,
      target,
    );
    if (!transitionPath) return false;
    if (!transitionPath.length) return true;

    setMutationState("saving");
    const updated = await fulfillmentQueue.updateStatus(
      selectedFulfillmentWorkItem.id,
      transitionPath,
    );
    if (!updated) {
      setMutationState("error");
      return false;
    }

    setMutationState("idle");
    return true;
  };
  const transitionSelectedFulfillment = async (
    action: FulfillmentWorkItemAction,
    options?: FulfillmentTransitionOptions,
  ) => {
    if (!selectedFulfillmentWorkItem) return false;
    setMutationState("saving");
    const updated = await fulfillmentQueue.updateStatus(
      selectedFulfillmentWorkItem.id,
      [{ action, ...options }],
    );
    setMutationState(updated ? "idle" : "error");
    return updated;
  };
  const loadSelectedEligibleAssignees = () =>
    selectedFulfillmentWorkItem
      ? loadFulfillmentEligibleAssigneesRoute({
          workItemId: selectedFulfillmentWorkItem.id,
          workspaceId: selectedFulfillmentWorkItem.workspaceId,
        })
      : Promise.resolve([]);
  const startGroup = async (groupId: string) => {
    if (selectedFulfillmentWorkItem) {
      const updated = await updateSelectedFulfillmentStatus("in_progress");
      if (!updated) return;
    }
    updateGroup(groupId, startOrderGroup);
  };
  const completeGroup = async (groupId: string) => {
    if (selectedFulfillmentWorkItem) {
      const updated = await updateSelectedFulfillmentStatus("completed");
      if (!updated) return;
    }
    updateGroup(groupId, completeOrderGroup);
  };
  const completeInstruction = async () => {
    if (selectedFulfillmentWorkItem) {
      const updated = await updateSelectedFulfillmentStatus("completed");
      if (!updated) return;
    }
    setTableGroups((current) => current.map(completeInstructionGroup));
  };
  const cancelGroupAssignment = async (groupId: string) => {
    if (selectedFulfillmentWorkItem) {
      const updated = await updateSelectedFulfillmentStatus("requested");
      if (!updated) return;
    }
    updateGroup(groupId, cancelOrderGroupAssignment);
  };
  const toggleOrderGroup = (groupId: string) => {
    setCollapsedOrderGroupIds((current) => {
      const next = new Set(current);

      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }

      return next;
    });
  };

  const sourceChartId = selectedFulfillmentWorkItem?.originChartId;
  const sourceEncounterId = selectedFulfillmentWorkItem?.encounterId;
  const titleBar = (
    <EmrInstructionTitleBar
            className={documentLayout ? "min-h-9 flex-wrap gap-2" : "px-4"}
            actionsClassName={usesInstructionWorkspace ? "max-w-full flex-wrap justify-end" : undefined}
            title={`${instructionType} 지시서`}
            icon={
              <EmrInstructionHistoryToggle
                ariaLabelPrefix={historyLabel}
                controls={documentLayout?.historyControlsId ?? "dispensing-content-aside"}
                expanded={documentLayout?.historyVisible ?? contentAsideOpen}
                tooltipLabel={historyLabel}
                onClick={documentLayout?.toggleHistory ?? (() => setContentAsideOpen(!contentAsideOpen))}
              />
            }
            badge={
              <>
              {instructionStatusBadge}
              <InstructionDocumentOutputMenu
                workspaceId={workspaceId}
                controller={instruction}
                onChanged={fulfillmentQueue.refresh}
                onOpenChart={onOpenChart && sourceEncounterId && sourceChartId
                  ? () => onOpenChart(sourceEncounterId, sourceChartId,
                    selectedFulfillmentWorkItem?.orderSetOrderId ?? selectedFulfillmentWorkItem?.orderId)
                  : undefined}
                onCopyLink={() => void copyWorkspaceSurfaceLink({
                  date: selectedDate,
                  moduleId: "dispensing",
                  params: {
                    encounterId: sourceEncounterId,
                    workItemId: selectedFulfillmentWorkItem?.id,
                    queueItemId: selectedQueueItem.id,
                  },
                  workspaceId,
                })}
              />
              </>
            }
            actions={
              <>
                {usesInstructionWorkspace ? (
                  <EmrDocumentAssigneeChip name={instructionAssignee} />
                ) : null}
                <WorkspaceDocumentWidthToggle />
                {hasRightPanel && instructionType === "처치" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="bg-card"
                    aria-label={
                      rightPanelOpen ? "우측 패널 접기" : "우측 패널 펼치기"
                    }
                    onClick={() => setRightPanelOpen(!rightPanelOpen)}
                  >
                    {rightPanelOpen ? "우측 패널 접기" : "우측 패널 펼치기"}
                  </Button>
                ) : null}
                {!prework && selectedFulfillmentWorkItem ? (
                  usesInstructionWorkspace ? (
                    <div className="flex flex-wrap items-center justify-end gap-2 empty:hidden before:h-4 before:w-px before:shrink-0 before:bg-border">
                      <InstructionActions inDocumentToolbar workspaceId={workspaceId} controller={instruction} onChanged={fulfillmentQueue.refresh} />
                    </div>
                  ) : (
                  <FulfillmentExecutionActions
                    workspaceId={selectedFulfillmentWorkItem.workspaceId}
                    workItemId={selectedFulfillmentWorkItem.id}
                    onSaved={fulfillmentQueue.refresh}
                    activityLabel={instructionType}
                    assignedToUserId={
                      selectedFulfillmentWorkItem.assignedToUserId
                    }
                    assignedToDisplayName={selectedFulfillmentWorkItem.assignedToDisplayName}
                    canManage={selectedFulfillmentWorkItem.canManage}
                    busy={mutationState === "saving"}
                    completeLabel={completeLabel}
                    loadEligibleAssignees={loadSelectedEligibleAssignees}
                    onTransition={transitionSelectedFulfillment}
                    size="sm"
                    startPhase={
                      selectedFulfillmentWorkItem.queueType === "treatment"
                        ? "treatment"
                        : "dispensing"
                    }
                    status={selectedFulfillmentWorkItem.status}
                  />
                  )
                ) : !prework && primaryGroup ? (
                  <GroupStatusAction
                    group={primaryGroup}
                    statusLabel={statusLabel}
                    completeLabel={completeLabel}
                    size="sm"
                    onStart={() => startGroup(primaryGroup.id)}
                    onComplete={completeInstruction}
                    onCancelAssignment={() =>
                      cancelGroupAssignment(primaryGroup.id)
                    }
                  />
                ) : null}
              </>
            }
          />
  );

  if (prework && selectedFulfillmentWorkItem) return (
    <div data-slot="dispensing-content" className="flex h-full min-h-0 flex-col bg-[var(--emr-surface-panel)]">
      <DispensingPreworkContext key={selectedFulfillmentWorkItem.id} controller={instruction} workItem={selectedFulfillmentWorkItem} focusedItemId={focusedItemId}
        onChanged={fulfillmentQueue.refresh} onEntered={entry.enter}
        onCompletionOpenChange={(open) => setPreworkCompletionRoot(open ? instructionScope : null)} />
    </div>
  );

  return (
    <div data-slot="dispensing-content" className="flex h-full min-h-0 flex-col bg-[var(--emr-surface-workspace)] pb-2">
      <WorkStatusChangeDialog notice={statusNotice.notice} onClose={statusNotice.close}
        orderType={selectedFulfillmentWorkItem?.queueType === "treatment" ? "처치" : "조제"} />
      {documentLayout ? <WorkspaceDocumentToolbar>{titleBar}</WorkspaceDocumentToolbar> : null}
      <EmrInstructionHeaderStack
        chartAligned={!documentLayout}
        titleBar={documentLayout ? null : titleBar}
        orderInfo={
          <div className="grid gap-2">
            <EmrDocumentInfoBar items={instructionInfoItems} />
            {selectedFulfillmentWorkItem && !allowLegacyFixtureFallback && instruction.instructionReview
              ? <TaskInstructionOverallRows controller={instruction.instructionReview} />
              : null}
          </div>
        }
        filters={
          <EmrInstructionFilterTabs
            aria-label="오더 그룹 필터"
            value={effectiveOrderGroupFilter}
            items={orderGroupFilterItems}
            onValueChange={setOrderGroupFilter}
          />
        }
      />

      <div className={cn("mt-3 grid gap-2 empty:hidden", !documentLayout && "px-4")}>
        {medicationLinkPendingItem ? <EmrInlineAlert severity="warning" title="수행 전 약품 오더 연결이 필요합니다."
          action={onOpenChart ? <Button size="sm" variant="outline" onClick={() => onOpenChart(medicationLinkPendingItem.encounterId)}>차트에서 약품 오더 연결</Button> : undefined}>
          차트에서 ‘{getFulfillmentDisplayName(medicationLinkPendingItem) ?? "처치"}’의 오더 정정을 열어 같은 진료의 약품 오더를 연결해 주세요. 약품 오더가 없다면 먼저 추가하고 확정해 주세요.
        </EmrInlineAlert> : null}
        <DispensingFulfillmentQueueNotice
          status={fulfillmentQueue.status}
          onRetry={fulfillmentQueue.refresh}
        />
        {mutationState === "error" ? (
          <EmrInlineAlert
            severity="warning"
            title={fulfillmentQueue.mutationError ?? "업무 상태를 저장하지 못했습니다."}
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="bg-card"
                onClick={fulfillmentQueue.refresh}
              >
                다시 조회
              </Button>
            }
            testId="dispensing-fulfillment-mutation-state"
          >
            화면 상태를 임의로 완료 처리하지 않고 서버 readback을 유지했습니다.
          </EmrInlineAlert>
        ) : null}
        {mutationState === "saving" ? (
          <EmrInlineAlert
            severity="info"
            title="업무 상태를 저장하는 중입니다."
            testId="dispensing-fulfillment-mutation-state"
          >
            서버에서 fulfillment work item 상태를 갱신하고 있습니다.
          </EmrInlineAlert>
        ) : null}
      </div>

      {selectedFulfillmentWorkItem && !allowLegacyFixtureFallback && instruction.loading && !instruction.document ? (
        <div className="min-h-0 flex-1"><EmrContentLoadingState testId="instruction-document-loading" title="조제/처치 업무를 불러오는 중입니다" /></div>
      ) : (
      <ScrollArea
        data-slot="instruction-result-scroll-area"
        className="min-h-0 flex-1"
      >
        <div
          data-slot="instruction-result-scroll-content"
          className={cn("flex flex-col gap-4 pb-10 pt-4", !documentLayout && "px-4")}
        >
          {selectedFulfillmentWorkItem && !allowLegacyFixtureFallback ? <InstructionBody key={selectedFulfillmentWorkItem.id} controller={instruction} workspaceId={selectedFulfillmentWorkItem.workspaceId} onChanged={fulfillmentQueue.refresh} focusedItemId={focusedItemId} routeFilter={effectiveOrderGroupFilter} onRouteFilterChange={setOrderGroupFilter} /> : visibleTableGroups.map((group, section) => {
            const completedCount = group.rows.filter(
              (row) => row.workStatus === "완료",
            ).length;
            const collapsed = collapsedOrderGroupIds.has(group.id);

            return (
              <EmrOrderGroupSection
                key={group.id}
                collapsed={collapsed}
                label={group.label}
                title={group.title}
                meta={
                  <span className="emr-text-metadata font-medium text-muted-foreground">
                    {completedCount}/{group.rows.length} 완료
                  </span>
                }
                actions={
                  <>
                    <Button variant="outline" size="xs" className="bg-card" disabled aria-label="수정이력조회 (준비 중)" title="수정이력조회 준비 중">
                      수정이력조회<span className="hidden sm:inline"> (준비 중)</span>
                      <MenuIcon data-icon="inline-end" />
                    </Button>
                    <div className="h-[18px] w-px bg-[var(--emr-border-subtle)]" />
                    <Button variant="outline" size="xs" className="bg-card" disabled aria-label="필터 1 (준비 중)" title="필터 준비 중">
                      필터 1<span className="hidden sm:inline"> (준비 중)</span>
                    </Button>
                    <EmrTableDensitySelector
                      value={tableDensity}
                      onValueChange={setTableDensity}
                    />
                    <Button
                      variant="outline"
                      size="xs"
                      className="max-w-24 bg-card"
                    >
                      <span className="truncate">
                        {getAssigneeSummary(group.assigneeIds)}
                      </span>
                    </Button>
                    {!selectedFulfillmentWorkItem ? (
                      <GroupStatusAction
                        group={group}
                        statusLabel={statusLabel}
                        completeLabel={completeLabel}
                        onStart={() => startGroup(group.id)}
                        onComplete={() => completeGroup(group.id)}
                        onCancelAssignment={() =>
                          cancelGroupAssignment(group.id)
                        }
                      />
                    ) : null}
                  </>
                }
                onToggle={() => toggleOrderGroup(group.id)}
              >
                <OrderWorkTable
                  completionDisabled={Boolean(selectedFulfillmentWorkItem)}
                  assignmentDisabled={Boolean(selectedFulfillmentWorkItem)}
                  density={tableDensity}
                  onDensityChange={setTableDensity}
                  rows={group.rows}
                  sectionId={`section-${section}`}
                  showDensitySelector={false}
                  technicians={technicianUsers}
                  onCompleteRows={(rowIds) =>
                    completeGroupRows(group.id, rowIds)
                  }
                  onAssignOrder={(rowId, technicianId) =>
                    assignGroupOrder(group.id, rowId, technicianId)
                  }
                />
              </EmrOrderGroupSection>
            );
          })}
          {!selectedFulfillmentWorkItem && !visibleTableGroups.length ? (
            <div className="rounded-lg border border-[var(--emr-border-subtle)] bg-card p-8 text-center emr-text-dense font-medium text-muted-foreground">
              표시할 오더 그룹이 없습니다.
            </div>
          ) : null}
        </div>
      </ScrollArea>
      )}
    </div>
  );
}

function DispensingDrawerField({
  children,
  inputId,
  label,
}: {
  children: ReactNode;
  inputId: string;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label
        htmlFor={inputId}
        className="emr-text-metadata leading-4 text-muted-foreground"
      >
        {label}
      </Label>
      {children}
    </div>
  );
}

export function DispensingDrawer() {
  const activeDrawer = useLayoutStore((state) => state.activeDrawer);
  const order =
    allOrderRows.find((row) => row.id === activeDrawer?.id) ?? allOrderRows[0];
  const drawerFields = [
    ["구분", order.category],
    ["상태", order.status],
    ["경로", order.route],
    ["빈도", order.frequency],
    ["요청 일시", order.requestedAt],
    ["요청 수의사", order.doctor],
  ];

  return (
    <div className="flex h-[calc(100%-48px)] flex-col gap-4 overflow-y-auto p-4">
      <div className="rounded-md border bg-background p-3">
        <div className="emr-text-metadata text-muted-foreground">오더명</div>
        <div className="mt-1 text-base font-semibold">{order.name}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {drawerFields.map(([label, value], index) => {
          const inputId = `dispensing-drawer-${order.id}-field-${index}`;

          return (
            <DispensingDrawerField key={label} inputId={inputId} label={label}>
              <Input
                id={inputId}
                value={value}
                readOnly
                className="h-8 bg-card text-foreground"
              />
            </DispensingDrawerField>
          );
        })}
      </div>
      <DispensingDrawerField
        inputId={`dispensing-drawer-${order.id}-dose`}
        label="용량"
      >
        <DoseInput
          key={order.id}
          id={`dispensing-drawer-${order.id}-dose`}
          initialDose={order.dose}
        />
      </DispensingDrawerField>
      <div className="mt-auto flex justify-end gap-2 border-t pt-4">
        <Button variant="outline" size="default">
          변경 이력
        </Button>
        <Button size="default">수정 저장</Button>
      </div>
    </div>
  );
}

function DoseInput({ id, initialDose }: { id: string; initialDose: string }) {
  const [doseValue, setDoseValue] = useState(initialDose);

  return (
    <Input
      id={id}
      value={doseValue}
      onChange={(event) => setDoseValue(event.target.value)}
      className="h-8 bg-card text-foreground"
    />
  );
}
