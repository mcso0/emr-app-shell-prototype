"use client";

import { EmrWorkEntryAction } from "@/components/emr/work-entry-action";
import { EmrWorkEntrySection, EmrWorkEntrySummary } from "@/components/emr/work-entry-page";
import { PatientOrderPrework } from "./patient-order-prework";
import { TaskInstructionReview } from "./task-instruction-review";
import type { TaskInstructionReviewController } from "../use-task-instruction-review";
import type { FulfillmentWorkItem } from "../server-fulfillment-work-item-core";
import { getFulfillmentOrderDisplayName } from "../patient-history-aside";

export function ExamOrderPrework({ workItem, review, busy, error, onConfirm, onEntered, onCopyOrderLink, orderSet }: {
  /** Set when the entry starts every order one order set sent to this screen. */
  orderSet?: { name: string; orders: Array<{ id: string; instruction?: unknown; name: string }> };
  workItem: Pick<FulfillmentWorkItem, "id" | "workspaceId" | "encounterId" | "patientId" | "patientName" | "guardianName" | "requesterName" | "queueType" | "rowRevision" | "canManage" | "assignedToUserId" | "assignedToDisplayName" | "taskId" | "taskAttemptNo" | "pauseReason"> & { createdAt?: string; sourceSnapshot?: Record<string, unknown> };
  review: TaskInstructionReviewController;
  busy: boolean;
  error?: string | null;
  onConfirm: () => Promise<boolean | "review_required">;
  onEntered: () => void;
  onCopyOrderLink: () => void;
}) {
  const label = workItem.queueType === "lab" ? "임상검사" : "영상검사";
  const owns = Boolean(workItem.canManage && workItem.assignedToUserId);
  const name = orderSet?.name ?? getFulfillmentOrderDisplayName(workItem.sourceSnapshot) ?? "검사 오더";
  const orders = orderSet?.orders ?? [{ id: workItem.id, instruction: workItem.sourceSnapshot?.instruction, name }];
  return <PatientOrderPrework workItem={workItem} label={label} testId={`${workItem.queueType}-prework`} excludeWorkItemIds={orders.map(order => order.id)}
    actions={<EmrWorkEntryAction scopeKey={`${workItem.workspaceId}:${workItem.id}:${workItem.taskId}`} authorityKey={`${workItem.rowRevision}:${workItem.canManage}:${workItem.assignedToUserId}:${workItem.pauseReason}`}
      size="default"
      menuAction={{ label: "오더 링크 복사", triggerLabel: "오더 메뉴 열기", onSelect: onCopyOrderLink }}
      description={workItem.pauseReason ? "오더 수정이 끝난 뒤 다시 진행해 주세요." : !owns ? `나를 담당자로 지정하고 바로 ${label}를 시작합니다.` : undefined}
      mode={workItem.pauseReason ? "blocked" : owns ? "start" : workItem.canManage && !workItem.assignedToUserId ? "claim" : "blocked"}
      assigneeName={workItem.assignedToDisplayName} busy={busy} error={error} onConfirm={onConfirm} onEntered={onEntered}
      assignment={{ from: workItem.assignedToDisplayName, kind: workItem.queueType === "lab" ? "임상병리" : "영상", items: orders.map(order => order.name), patientName: workItem.patientName }} /> }>
    <TaskInstructionReview controller={review} orderType={workItem.queueType === "lab" ? "임상병리" : "영상"} readOnly={Boolean(workItem.pauseReason)} />
    <EmrWorkEntrySection title="요청 정보"><EmrWorkEntrySummary items={[
      ["요청 일시", workItem.createdAt ? new Date(workItem.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "—"],
      ["요청 수의사", workItem.requesterName ?? "—"], ["요청 항목", orderSet ? `${name} · 세트 ${orders.length}건` : name], ["담당자", workItem.assignedToDisplayName ?? "미지정"], ["시작 상태", "미시작"],
    ]} /></EmrWorkEntrySection>
    <EmrWorkEntrySection title={`요청된 ${label} 오더`}><div className="flex flex-col gap-2">{orders.map(order => <div key={order.id} className="rounded-lg border border-border p-4 text-sm"><p className="font-medium">{order.name}</p>{typeof order.instruction === "string" && order.instruction && <p className="mt-2 whitespace-pre-wrap">{order.instruction}</p>}</div>)}</div></EmrWorkEntrySection>
  </PatientOrderPrework>;
}
