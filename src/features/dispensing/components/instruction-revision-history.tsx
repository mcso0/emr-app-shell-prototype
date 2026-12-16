"use client";

import { Button } from "@/components/clinical/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { EmrContentHistoryGroup } from "@/components/emr/content-history-list";
import { formatOrderEventTime } from "@/lib/clinical/order-display-format";
import { OrderChangeFieldGrid, OrderChangeReason } from "@/features/fulfillment/components/order-change-fields";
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

const eventLabel = (changeType?: string) => changeType === "re_request" ? "오더 수정 · 재요청" : "오더 수정";

/** 수정 이력: one entry per edit, grouped by date, with the same change fragment as the change alert. */
export function InstructionRevisionHistoryDialog({ open, onClose, orderName, orderType, events, reasons }: {
  open: boolean;
  onClose: () => void;
  orderName?: string;
  orderType: "조제" | "처치";
  events: readonly InstructionRevisionEvent[];
  reasons: ReadonlyMap<string, string>;
}) {
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const groups = sorted.reduce<{ date: string; events: InstructionRevisionEvent[] }[]>((result, event) => {
    const date = dateLabel(event.at);
    const group = result.at(-1);
    if (group?.date === date) group.events.push(event);
    else result.push({ date, events: [event] });
    return result;
  }, []);
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <EmrDialogShell variant="form" className="sm:max-w-[560px]" title="수정 이력" description={orderName}
      secondaryAction={<Button variant="outline" onClick={onClose}>닫기</Button>}>
      {groups.length ? <div className="grid gap-4">
        {groups.map(group => <EmrContentHistoryGroup key={group.date} label={group.date} count={group.events.length}>
          {group.events.map(event => <article key={event.id} data-testid="instruction-revision-event"
            className="grid gap-2 rounded-[var(--emr-content-history-card-radius)] p-[var(--emr-content-history-card-padding)]">
            <header className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3">
              <time dateTime={event.at} className="tabular-nums emr-text-metadata text-[var(--emr-text-tertiary)]">{formatOrderEventTime(event.at)}</time>
              <span className="flex min-w-0 items-center gap-2">
                <Badge variant="secondary" size="sm">{eventLabel(event.changeType)}</Badge>
              </span>
              <span className="truncate emr-text-dense font-medium text-[var(--emr-text-primary)]">{event.actorName}</span>
            </header>
            <div className="pl-[3.75rem]">
              <OrderChangeFieldGrid fields={event.changes} label={`${orderType} 오더 변경 내용`} />
              <OrderChangeReason reason={reasons.get(new Date(event.at).toISOString())} className="mt-2" />
            </div>
          </article>)}
        </EmrContentHistoryGroup>)}
      </div> : <p className="emr-text-dense text-[var(--emr-text-tertiary)]">수정 이력이 없습니다.</p>}
    </EmrDialogShell>
  </Dialog>;
}
