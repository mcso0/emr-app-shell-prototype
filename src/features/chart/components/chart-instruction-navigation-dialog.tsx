"use client";

import { useEffect, useRef, useState } from "react";
import { EmrConfirmDialogContent } from "@/components/emr/confirm-dialog-content";
import { Dialog } from "@/components/ui/dialog";
import type { FulfillmentWorkItem } from "@/features/fulfillment/server-fulfillment-work-item";
import { getOperatingDateFromIso } from "@/lib/emr-domain/demo-date";

export type ChartWorkScreenQueueType = "dispensing" | "treatment" | "lab" | "imaging";

/** Chart queue types that have a work screen to move to. `external_lab` is worked on the lab screen. */
export function getChartWorkScreenQueueType(queueType: string): ChartWorkScreenQueueType | undefined {
  if (queueType === "external_lab") return "lab";
  return queueType === "dispensing" || queueType === "treatment" || queueType === "lab" || queueType === "imaging"
    ? queueType : undefined;
}

const workScreenCopy: Record<ChartWorkScreenQueueType, { destination: string; title: string; confirm: string; noun: string }> = {
  dispensing: { destination: "조제/처치 화면", title: "조제 지시서로 이동하시겠습니까?", confirm: "지시서로 이동", noun: "지시서" },
  treatment: { destination: "조제/처치 화면", title: "처치 지시서로 이동하시겠습니까?", confirm: "지시서로 이동", noun: "지시서" },
  lab: { destination: "임상병리검사 화면", title: "임상병리검사 화면으로 이동하시겠습니까?", confirm: "검사 화면으로 이동", noun: "검사" },
  imaging: { destination: "영상검사 화면", title: "영상검사 화면으로 이동하시겠습니까?", confirm: "검사 화면으로 이동", noun: "검사" },
};

export function getChartWorkScreenDestinationLabel(queueType: ChartWorkScreenQueueType) {
  return workScreenCopy[queueType].destination;
}

export type ChartInstructionTarget = {
  orderId: string;
  orderName: string;
  queueType: ChartWorkScreenQueueType;
  taskId: string;
  workItemId: string;
};

export function ChartInstructionNavigationDialog({
  actorHeaders,
  encounterId,
  onClose,
  onNavigate,
  onReturnFocus,
  open,
  target,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  onClose: () => void;
  onNavigate: (workItemId: string, date: string, queueType: ChartWorkScreenQueueType) => void;
  onReturnFocus: () => HTMLElement | null;
  open: boolean;
  target: ChartInstructionTarget;
  workspaceId: string;
}) {
  const requestRef = useRef<AbortController>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const copy = workScreenCopy[target.queueType];
  useEffect(() => () => requestRef.current?.abort(), []);

  function close() {
    requestRef.current?.abort();
    setPending(false);
    setError("");
    onClose();
  }

  async function confirm() {
    if (requestRef.current) return;
    const request = new AbortController();
    requestRef.current = request;
    setPending(true);
    setError("");
    try {
      const query = new URLSearchParams({
        encounterId,
        queueType: target.queueType,
        workItemId: target.workItemId,
      });
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/fulfillment/work-items?${query}`, {
        cache: "no-store",
        headers: actorHeaders,
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        setError(`이 ${copy.noun}를 볼 권한이 없습니다.`);
        return;
      }
      if (!response.ok) throw new Error("instruction_target_read_failed");
      const result: { ok: boolean; workItems?: FulfillmentWorkItem[] } = await response.json();
      if (request.signal.aborted) return;
      const item = result.ok ? result.workItems?.find(item =>
        item.id === target.workItemId &&
        item.taskId === target.taskId &&
        item.orderId === target.orderId &&
        item.encounterId === encounterId &&
        item.workspaceId === workspaceId &&
        item.queueType === target.queueType,
      ) : undefined;
      // Use the same date precedence as the worklist's server-side filter.
      const date = getOperatingDateFromIso(item?.dueAt ?? undefined) ?? getOperatingDateFromIso(item?.createdAt);
      if (!item || !date) {
        setError(`연결된 ${copy.noun}를 찾을 수 없습니다. 차트를 새로고침한 뒤 다시 시도해 주세요.`);
        return;
      }
      onClose();
      onNavigate(item.id, date, target.queueType);
    } catch {
      if (!request.signal.aborted) setError(`${copy.noun}를 확인하지 못했습니다. 다시 시도해 주세요.`);
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen) close(); }}>
      <EmrConfirmDialogContent
        title={copy.title}
        description={
          <>
            <span className="block break-words">{target.orderName}</span>
            {error && <span className="mt-2 block text-destructive" role="alert">{error}</span>}
          </>
        }
        cancelLabel="취소"
        confirmLabel={pending ? "확인 중" : copy.confirm}
        confirmPending={pending}
        confirmDisabled={pending}
        onCancel={close}
        onConfirm={() => void confirm()}
        finalFocus={onReturnFocus}
      />
    </Dialog>
  );
}
