"use client";

import { Button } from "@/components/clinical/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { EmrContentHistoryGroup } from "@/components/emr/content-history-list";
import { formatOrderEventTime } from "@/lib/clinical/order-display-format";
import { OrderChangeFieldGrid, OrderChangeReason } from "@/features/fulfillment/components/order-change-fields";
import { InstructionContent } from "@/features/fulfillment/components/task-instruction-review";
import { splitOrderChangeReason } from "@/features/fulfillment/order-change-summary";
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

const seoulDate = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const dateLabel = (value: string) => seoulDate.format(new Date(value)).replace(/\s/g, "").replace(/\.$/, "");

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
 * 수정 이력: one entry per edit with the item it changed and only the changed
 * fields. Dates head the entries only when the edits span more than one day.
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
  const groups = sorted.reduce<{ date: string; events: InstructionRevisionEvent[] }[]>((result, event) => {
    const date = dateLabel(event.at);
    const group = result.at(-1);
    if (group?.date === date) group.events.push(event);
    else result.push({ date, events: [event] });
    return result;
  }, []);
  const renderEvent = (event: InstructionRevisionEvent) => <article key={event.id} data-testid="instruction-revision-event"
    className="grid gap-2 rounded-[var(--emr-content-history-card-radius)] p-[var(--emr-content-history-card-padding)]">
    <header className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3">
      <time dateTime={event.at} className="tabular-nums emr-text-metadata text-[var(--emr-text-tertiary)]">{formatOrderEventTime(event.at)}</time>
      <span className="flex min-w-0 items-center gap-2">
        <Badge variant="secondary" size="sm">수정</Badge>
      </span>
      <span className="truncate emr-text-dense font-medium text-[var(--emr-text-primary)]">{event.actorName}</span>
    </header>
    <div className="grid gap-2 pl-[3.75rem]">
      {groupByItem(event.changes).map(group => <section key={group.name ?? ""} className="grid gap-1" data-testid="instruction-revision-item">
        {group.name && <h3 className="break-words emr-text-dense font-semibold text-[var(--emr-text-primary)]">{group.name}</h3>}
        <OrderChangeFieldGrid fields={group.changes} label={`${orderType} 오더 변경 내용`} />
      </section>)}
      <OrderChangeReason reason={reasons.get(new Date(event.at).toISOString())} />
    </div>
  </article>;
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <EmrDialogShell variant="form" className="sm:max-w-[560px]" title="수정 이력" description={orderName}
      secondaryAction={<Button variant="outline" onClick={onClose}>닫기</Button>}>
      {groups.length > 1 ? <div className="grid gap-4">
        {groups.map(group => <EmrContentHistoryGroup key={group.date} label={group.date} count={group.events.length}>
          {group.events.map(renderEvent)}
        </EmrContentHistoryGroup>)}
      </div> : groups.length ? <div className="grid gap-1">{sorted.map(renderEvent)}</div>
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
