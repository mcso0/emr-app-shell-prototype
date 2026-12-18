"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/clinical/button";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { TaskOrderChangeAlert, TaskOverallInstructionRows, describeOrderChanges, formatOrderChangesMeta, overallInstructionLabel, type TaskOrderChange } from "./task-instruction-callout";
import { OrderChangeReason, OrderChangeSummary } from "./order-change-fields";
import { instructionReviewTargetId, type OrderRerequestChange, type EffectiveInstructions, type InstructionOrderLabel, type TaskInstructionReview as Review } from "../task-instruction-review-contract";
import { parseClinicalEditEntry } from "../order-change-summary";
import type { TaskInstructionReviewController } from "../use-task-instruction-review";
import { formatOrderEventMeta, formatOrderEventTime } from "@/lib/clinical/order-display-format";

export function InstructionContent({ document }: { document: EffectiveInstructions | null }) {
  const entries = document?.entries.filter(item => item.kind !== "clinical_edit") ?? [];
  if (!document) return <p className="emr-text-dense text-[var(--emr-text-tertiary)]">기록 없음</p>;
  return entries.length ? <div className="space-y-3">{entries.map(item => <section key={`${item.scope}:${item.kind ?? item.legacy}:${item.orderId ?? ""}`}>
    <h4 className="emr-text-metadata font-medium text-[var(--emr-text-secondary)]">{overallInstructionLabel(item)}</h4>
    <p className="mt-1 whitespace-pre-wrap break-words emr-text-dense">{item.deleted ? "지시 삭제됨" : item.instruction}</p>
    {item.createdAt && <p className="mt-1 emr-text-metadata text-[var(--emr-text-tertiary)]">{formatOrderEventMeta(item.actorName, item.createdAt)}</p>}
  </section>)}</div> : <p className="emr-text-dense text-[var(--emr-text-tertiary)]">작성된 지시 없음</p>;
}

/** Order change of one review: the dispensing revision when matched, otherwise the server's change note. */
function reviewOrderChange(item: Review, orderChanges?: ReadonlyMap<string, OrderRerequestChange | null>): TaskOrderChange | null {
  const id = instructionReviewTargetId(item);
  const structured = orderChanges?.get(id);
  if (structured) return { id, orderName: structured.orderName, fields: structured.fields, reason: structured.reason,
    actorName: structured.entry.actorName, createdAt: structured.entry.createdAt };
  const entry = item.current?.entries.find(entry => entry.kind === "clinical_edit" && !entry.deleted);
  if (!entry) return null;
  const parsed = parseClinicalEditEntry(entry);
  if (!parsed.fields.length && !parsed.note) return null;
  return { id, fields: parsed.fields, reason: parsed.reason, note: parsed.note, actorName: entry.actorName, createdAt: entry.createdAt };
}

/** One changed order in the change dialog: name and new quantity first, then the rest, and the reason if any. */
function OrderChangeContent({ change }: { change: TaskOrderChange }) {
  return <div className="grid gap-1">
    <OrderChangeSummary name={change.orderName} fields={change.fields} note={change.note} />
    <OrderChangeReason reason={change.reason} layout="line" />
  </div>;
}

const uniqueByVersion = (items: readonly Review[]) => items.filter((item, index) =>
  items.findIndex(other => other.current?.chartId === item.current?.chartId && other.current?.versionKey === item.current?.versionKey) === index);

/**
 * Shared by real task callers and synthetic interaction stories.
 *
 * Order changes show as a gray inline alert. Its "수정된 오더 보기", and confirming
 * the change dialog, call `onShowOrderChanges` with the changed task (or order) ids
 * so the screen can open and highlight those rows. It returns false when the screen
 * has no such row; the alert then opens the change dialog instead.
 * Overall instructions are document content: with `overallPlacement="external"` the
 * caller shows them under the info bar with {@link TaskOverallInstructionRows};
 * otherwise they render here.
 */
export function TaskInstructionReview({ controller, renderInstructions, orderChanges, orderType = "조제", readOnly = false, overallPlacement = "inline", onShowOrderChanges }: {
  controller: TaskInstructionReviewController;
  renderInstructions?: (documents: EffectiveInstructions[]) => ReactNode;
  orderChanges?: ReadonlyMap<string, OrderRerequestChange | null>;
  orderType?: InstructionOrderLabel;
  readOnly?: boolean;
  overallPlacement?: "inline" | "external";
  onShowOrderChanges?: (targetIds: readonly string[]) => boolean;
}) {
  const visible = controller.reviews.filter(item => item.current?.entries.length);
  const unique = uniqueByVersion(visible);
  const selected = uniqueByVersion(controller.selected);
  // The alert counts the changes this user has not confirmed yet, as the change dialog does;
  // once confirmed with "업무 이어가기" they stay in the row and the revision history only.
  const pending = unique.filter(item => item.requiresAcknowledgement);
  const alertChanges = pending.map(item => reviewOrderChange(item, orderChanges)).filter((change): change is TaskOrderChange => Boolean(change));
  const dismissKey = pending.filter(item => reviewOrderChange(item, orderChanges)).map(item => item.current!.versionKey).sort().join(":");
  const changedItems = selected.filter(item => reviewOrderChange(item, orderChanges));
  // Changes already confirmed with "업무 이어가기" are not shown again next to a new one.
  const newItems = changedItems.filter(item => item.requiresAcknowledgement);
  const shownChanges = newItems.length ? newItems : changedItems;
  const hasChanges = changedItems.length > 0;
  const reviewItems = hasChanges ? shownChanges : selected;
  const dialogChanges = shownChanges.map(item => reviewOrderChange(item, orderChanges)!);
  const hasPartialWork = selected.some(item => item.current?.partialWork?.length);
  const confirmLabel = hasPartialWork ? "변경·남은 작업 범위 확인" : hasChanges ? "변경 확인" : "지시 확인";
  const changeOrderType = controller.restartOrder ?? orderType;
  const wording = hasChanges ? describeOrderChanges(dialogChanges, changeOrderType) : null;
  const title = wording?.title ?? (controller.restartOrder ? `${controller.restartOrder} 오더 변경 확인` : "총괄 지시사항 확인");
  const changesMeta = wording ? [formatOrderChangesMeta(dialogChanges), wording.verb].filter(Boolean).join(" ") : "";
  const confirm = async () => {
    const changedIds = dialogChanges.map(change => change.id);
    // Confirming a change goes on to the changed rows, as "수정된 오더 보기" does, as soon as
    // the dialog closes and before the work itself starts.
    await controller.acknowledge(changedIds.length ? () => onShowOrderChanges?.(changedIds) : undefined);
  };

  return <>
    {controller.error && !controller.open && <div role="alert" className="flex items-center justify-between gap-3 emr-text-dense"><p>{controller.error}</p><Button size="sm" variant="outline" onClick={() => void controller.refresh()}>다시 확인</Button></div>}
    {renderInstructions ? renderInstructions(unique.map(item => item.current!)) : <>
      {overallPlacement === "inline" && <TaskOverallInstructionRows reviews={unique} workspaceId={controller.workspaceId} onReview={controller.show} />}
      <TaskOrderChangeAlert key={dismissKey} changes={alertChanges} orderType={orderType} dismissKey={`${controller.workspaceId ?? ""}:${dismissKey}`}
        onShow={ids => { if (!onShowOrderChanges?.(ids)) controller.show(); }} />
    </>}
    <Dialog open={controller.open} onOpenChange={open => { if (!open) controller.close(); }}>
      <EmrDialogShell title={title}
        variant={hasChanges ? "form" : "wide-form"} showCloseButton={!controller.busy}
        secondaryAction={<Button variant="outline" disabled={controller.busy} onClick={controller.close}>닫기</Button>}
        primaryAction={!readOnly && (controller.restartOrder || selected.some(item => item.requiresAcknowledgement)) && (
          <Button pending={controller.busy} disabled={controller.busy || controller.loadingRestart || !selected.length}
            onClick={() => void confirm()}>
            {controller.continuing ? "진행 중" : controller.busy ? "확인 중" : controller.continuationLabel ?? confirmLabel}
          </Button>
        )}>
        {controller.loadingRestart && <p className="emr-text-dense text-[var(--emr-text-tertiary)]" role="status">변경 내용을 불러오는 중입니다.</p>}
        {changesMeta && !controller.loadingRestart && <p className="mb-3 emr-text-metadata text-[var(--emr-text-tertiary)]">{wording?.breakdown && `${wording.breakdown} · `}{changesMeta}</p>}
        <div aria-label={hasChanges ? `${changeOrderType} 오더 변경 내용` : undefined} role={hasChanges ? "list" : undefined}
          className={hasChanges
            ? "divide-y divide-[var(--emr-border-default)] [&>section]:py-2.5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0"
            : "divide-y divide-[var(--emr-border-default)] [&>section]:py-5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0"}>{(controller.loadingRestart ? [] : reviewItems).map(item => {
          const targetId = instructionReviewTargetId(item);
          const change = reviewOrderChange(item, orderChanges);
          // A change shows only what changed; the request-time records live in the revision history.
          const snapshots = change ? [] : item.snapshots;
          return <section key={targetId} role={change ? "listitem" : undefined}>
            {change ? <OrderChangeContent change={change} />
              : <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-lg border p-3"><h3 className="mb-3 emr-text-dense font-medium">이전 확인·요청 당시</h3><InstructionContent document={item.previous} /></div>
                <div className="rounded-lg border p-3"><h3 className="mb-3 emr-text-dense font-medium">최신 지시</h3><InstructionContent document={item.current} /></div></div>}
            {!!item.current?.partialWork?.length && <section className="mt-3 rounded-lg border p-3 emr-text-dense"><h4 className="mb-2 font-medium">이미 수행한 내용</h4>{item.current.partialWork.map((note, index) => <p className="mb-2 whitespace-pre-wrap" key={index}>{note.attemptNo}회차 · {note.actorName}: {note.note}</p>)}<p className="text-[var(--emr-text-tertiary)]">남은 작업 범위를 확인해 주세요. 이전 수행량을 자동으로 차감하지 않습니다.</p></section>}
            {snapshots.length > 0 && <details className="mt-3 emr-text-dense"><summary className="cursor-pointer">요청·완료 당시 기록</summary><div className="mt-3 space-y-4">{snapshots.map((snapshot, index) => <section className="rounded-lg border p-3" key={index}><h4 className="mb-3 font-medium">{snapshot.legacy ? "이전 경구제 기록 · " : ""}{snapshot.attemptNo ? `${snapshot.attemptNo}회차 · ` : ""}{snapshot.phase === "requested" ? "요청 당시" : "완료 당시"} · {formatOrderEventTime(snapshot.capturedAt)}</h4><InstructionContent document={snapshot.document} /></section>)}</div></details>}
          </section>;
        })}</div>
        {controller.error && <div role="alert" className="mt-4 emr-text-dense"><p>{controller.error}</p><Button size="sm" variant="outline" disabled={controller.busy} onClick={() => void controller.refresh()}>최신 내용 조회</Button></div>}
      </EmrDialogShell>
    </Dialog>
  </>;
}

/** Overall instruction lines for the area under a document info bar. */
export function TaskInstructionOverallRows({ controller }: { controller: TaskInstructionReviewController }) {
  return <TaskOverallInstructionRows reviews={uniqueByVersion(controller.reviews)} workspaceId={controller.workspaceId} onReview={controller.show} />;
}
