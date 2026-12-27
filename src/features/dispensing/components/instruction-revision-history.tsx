"use client";

import { Button } from "@/components/clinical/button";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { EmrStatusGroupTitle } from "@/components/emr/status-group-title";
import { ClockIcon } from "@/components/icons";
import { formatOrderEventTime, formatOrderHistoryTime } from "@/lib/clinical/order-display-format";
import { OrderChangeTable } from "@/features/fulfillment/components/order-change-fields";
import { InstructionContent } from "@/features/fulfillment/components/task-instruction-review";
import { splitOrderChangeReason } from "@/features/fulfillment/order-change-summary";
import { cn } from "@/lib/utils";
import type { TaskInstructionReview } from "@/features/fulfillment/task-instruction-review-contract";
import type { InstructionHistoryChange } from "../instruction-view-model";

export type InstructionRevisionEvent = {
  id: string;
  at: string;
  actorName: string;
  changeType?: string;
  changes: readonly InstructionHistoryChange[];
};

/**
 * Reasons of confirmed order edits, keyed by edit time. The order revision and
 * its review note are written in one transaction and share that timestamp.
 */
export function collectOrderChangeReasons(reviews: readonly TaskInstructionReview[]) {
  const reasons = new Map<string, string>();
  for (const review of reviews) {
    const documents = [review.current, review.previous, ...review.snapshots.map(snapshot => snapshot.document)];
    for (const document of documents) for (const entry of document?.entries ?? []) {
      if (entry.kind !== "clinical_edit" || !entry.createdAt) continue;
      const { reason } = splitOrderChangeReason(entry.instruction);
      if (reason) reasons.set(new Date(entry.createdAt).toISOString(), reason);
    }
  }
  return reasons;
}

type Snapshot = TaskInstructionReview["snapshots"][number];

/**
 * The overall instructions in force when the orders were requested or completed,
 * once per version. They moved here from the change dialog, which only shows what changed.
 */
export function collectInstructionSnapshots(reviews: readonly TaskInstructionReview[], taskIds?: readonly string[]) {
  const seen = new Set<string>();
  return reviews
    .filter(review => !taskIds || (review.taskId && taskIds.includes(review.taskId)))
    .flatMap(review => review.snapshots)
    .filter(snapshot => snapshot.document.entries.some(entry => entry.kind !== "clinical_edit"))
    .filter(snapshot => {
      const key = `${snapshot.phase}:${snapshot.attemptNo ?? ""}:${snapshot.legacy ? "legacy" : ""}:${snapshot.document.versionKey}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}

type RevisedOrder = {
  key: string;
  name?: string;
  productName?: string;
  actorName: string;
  changes: InstructionHistoryChange[];
  reason?: string;
};

/** Newest first: a day, the times it was edited at, and the orders edited at each time. */
function groupByTime(events: readonly InstructionRevisionEvent[], reasons: ReadonlyMap<string, string>) {
  const days: { day: string; times: { at: string; time: string; orders: RevisedOrder[] }[] }[] = [];
  for (const event of [...events].sort((a, b) => b.at.localeCompare(a.at))) {
    const { day, time } = formatOrderHistoryTime(event.at);
    if (days.at(-1)?.day !== day) days.push({ day, times: [] });
    const { times } = days.at(-1)!;
    if (times.at(-1)?.time !== time) times.push({ at: event.at, time, orders: [] });
    const { orders } = times.at(-1)!;
    const edited = new Map<string | undefined, RevisedOrder>();
    for (const change of event.changes) {
      const order = edited.get(change.itemName);
      if (order) order.changes.push(change);
      else edited.set(change.itemName, {
        key: `${event.id}:${change.itemName ?? ""}`, name: change.itemName, productName: change.productName,
        actorName: event.actorName, changes: [change], reason: reasons.get(new Date(event.at).toISOString()),
      });
    }
    orders.push(...edited.values());
  }
  return days;
}

/**
 * 수정 이력, newest first. Each day is named once, each time says how many orders
 * were edited then, and every order has its requester and a table of what changed.
 */
export function InstructionRevisionHistoryDialog({ open, onClose, orderName, orderType, events, reasons, snapshots = [] }: {
  open: boolean;
  onClose: () => void;
  orderName?: string;
  orderType: "조제" | "처치";
  events: readonly InstructionRevisionEvent[];
  reasons: ReadonlyMap<string, string>;
  /** Request-time instruction records, behind "요청 당시 지시서 보기". */
  snapshots?: readonly Snapshot[];
}) {
  const days = groupByTime(events, reasons);
  const timeCount = days.reduce((total, day) => total + day.times.length, 0);
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <EmrDialogShell variant="form" description={orderName}
      title={<EmrStatusGroupTitle label="수정 이력" labelClassName="font-semibold" countVariant="badge"
        count={timeCount > 0 ? <span aria-hidden="true">{timeCount}</span> : null} />}
      secondaryAction={<Button variant="outline" onClick={onClose}>닫기</Button>}>
      {days.length ? days.map((day, dayIndex) => <section key={day.day} data-testid="instruction-revision-day"
        className={cn(dayIndex > 0 && "mt-6 border-t border-[var(--emr-border-default)] pt-5")}>
        <h3 className="emr-text-dense font-medium text-[var(--emr-text-tertiary)]">{day.day}</h3>
        <ol className="mt-1 grid gap-4">{day.times.map((entry, index) => {
          // The set's common instruction is edited on this document; everything else is an order the vet requested again.
          const requested = entry.orders.some(order => order.name);
          return <li key={entry.at} data-testid="instruction-revision-event" className="relative min-w-0 pl-5">
            {index < day.times.length - 1 && <span aria-hidden="true" className="absolute -bottom-6 left-2 top-8 w-px bg-[var(--emr-content-history-timeline-line)]" />}
            <ClockIcon aria-hidden="true" className={cn("absolute left-0 top-[11px] size-4",
              dayIndex === 0 && index === 0 ? "text-[var(--emr-text-secondary)]" : "text-[var(--emr-text-tertiary)]")} />
            <EmrStatusGroupTitle className="px-2 pt-2.5 emr-text-dense tabular-nums text-[var(--emr-text-tertiary)]" countVariant="badge"
              label={<><time dateTime={entry.at}>{entry.time}</time> {requested ? "수정 요청" : "수정"}</>}
              count={<><span aria-hidden="true">{entry.orders.length}</span><span className="sr-only">오더 {entry.orders.length}건</span></>} />
            <div className="ml-2 mt-2 grid gap-4">{entry.orders.map((order, orderIndex) => <section key={order.key} data-testid="instruction-revision-item"
              className={cn("min-w-0", orderIndex > 0 && "border-t border-dashed border-[var(--emr-border-default)] pt-4")}>
              <div className="flex items-baseline gap-2 pb-2">
                <h4 className="min-w-0 break-words emr-text-panel-title font-semibold text-[var(--emr-text-primary)]">
                  {order.name ?? "세트 공통 지시"}
                  {order.productName && <> <span className="emr-text-dense font-normal text-[var(--emr-text-tertiary)]">· {order.productName}</span></>}
                </h4>
                <p className="ml-auto shrink-0 emr-text-dense text-[var(--emr-text-tertiary)]">
                  {order.name ? "요청자" : "수정자"} <span className="font-medium text-[var(--emr-text-secondary)]">{order.actorName}</span>
                </p>
              </div>
              <OrderChangeTable fields={order.changes} label={`${orderType} 오더 변경 내용`} reason={order.reason} />
            </section>)}</div>
          </li>;
        })}</ol>
      </section>)
        : <p className="emr-text-dense text-[var(--emr-text-tertiary)]">수정 이력이 없습니다.</p>}
      {snapshots.length > 0 && <details className="mt-4 emr-text-dense" data-testid="instruction-request-snapshots">
        <summary className="cursor-pointer font-medium">{snapshots.some(snapshot => snapshot.phase === "completed") ? "요청·완료 당시 지시서 보기" : "요청 당시 지시서 보기"}</summary>
        <div className="mt-3 space-y-4">{snapshots.map((snapshot, index) => <section className="rounded-lg border p-3" key={index}>
          <h4 className="mb-3 font-medium">{snapshot.legacy ? "이전 경구제 기록 · " : ""}{snapshot.attemptNo ? `${snapshot.attemptNo}회차 · ` : ""}{snapshot.phase === "requested" ? "요청 당시" : "완료 당시"} · {formatOrderEventTime(snapshot.capturedAt)}</h4>
          <InstructionContent document={snapshot.document} />
        </section>)}</div>
      </details>}
    </EmrDialogShell>
  </Dialog>;
}
