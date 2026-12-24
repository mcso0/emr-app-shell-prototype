"use client";

import { Button } from "@/components/clinical/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { ClockIcon } from "@/components/icons";
import { formatOrderEventTime, formatOrderHistoryTime } from "@/lib/clinical/order-display-format";
import { OrderChangeFieldGrid } from "@/features/fulfillment/components/order-change-fields";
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

/** Changes of one edit, grouped under the order item they belong to. */
function groupByItem(changes: readonly InstructionRevisionEvent["changes"][number][]) {
  return changes.reduce<{ name?: string; changes: InstructionRevisionEvent["changes"][number][] }[]>((groups, change) => {
    const group = groups.find(candidate => candidate.name === change.itemName);
    if (group) group.changes.push(change);
    else groups.push({ name: change.itemName, changes: [change] });
    return groups;
  }, []);
}

/**
 * 수정 이력: a timeline with one entry per edit, newest first. Each entry says
 * when and who, then the item it changed and only the changed fields. The time
 * carries its date, so entries of several days need no date headings.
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
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const renderEvent = (event: InstructionRevisionEvent, index: number) => {
    const items = groupByItem(event.changes);
    const last = index === sorted.length - 1;
    // The set's common instruction is edited on this document; everything else is an order the vet requested again.
    const action = event.changes.every(change => !change.itemName) ? "수정" : "요청";
    return <li key={event.id} data-testid="instruction-revision-event" className={cn("flex min-w-0 gap-2", !last && "pb-3")}>
      <div className="relative flex w-4 shrink-0 justify-center pt-3" aria-hidden="true">
        {!last && <span className="absolute -bottom-6 top-8 w-px bg-[var(--emr-content-history-timeline-line)]" />}
        <ClockIcon className={cn("size-4", index === 0 ? "text-[var(--emr-text-primary)]" : "text-[var(--emr-content-history-group-title-icon)]")} />
      </div>
      <article className="grid min-w-0 flex-1 gap-3 rounded-[var(--emr-content-history-card-radius)] p-3 transition-colors hover:bg-[var(--emr-state-hover)]">
        <p className="emr-text-metadata leading-4 tabular-nums text-[var(--emr-text-tertiary)]">
          <time dateTime={event.at}>{formatOrderHistoryTime(event.at)}</time> · {event.actorName} {action}
        </p>
        {items.map((group, groupIndex) => <section key={group.name ?? ""} className="grid gap-2" data-testid="instruction-revision-item">
          {group.name && <h3 className="break-words emr-text-panel-title font-semibold text-[var(--emr-text-primary)]">{group.name}</h3>}
          <OrderChangeFieldGrid variant="history" fields={group.changes} label={`${orderType} 오더 변경 내용`}
            reason={groupIndex === items.length - 1 ? reasons.get(new Date(event.at).toISOString()) : undefined} />
        </section>)}
      </article>
    </li>;
  };
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <EmrDialogShell variant="form" description={orderName}
      title={<span className="inline-flex items-center gap-2">수정 이력
        {sorted.length > 0 && <Badge aria-hidden="true" size="count" variant="secondary" className="tabular-nums">{sorted.length}</Badge>}
      </span>}
      secondaryAction={<Button variant="outline" onClick={onClose}>닫기</Button>}>
      {sorted.length ? <ol>{sorted.map(renderEvent)}</ol>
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
