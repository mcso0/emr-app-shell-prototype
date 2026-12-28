"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { CdsFilesClockIcon } from "@/components/cds-icons/files-and-layout";
import { CdsMedicalClipboardCheckIcon, CdsMedicalNotebookTextIcon } from "@/components/cds-icons/medical-and-domain";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { EmrDataTable } from "@/components/emr/emr-data-table";
import { EmrTableCellText, EmrTableEmptyValue } from "@/components/emr/table-primitives";
import { EmrWorkEntrySection as Section, EmrWorkEntrySummary } from "@/components/emr/work-entry-page";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/clinical/button";
import { Separator } from "@/components/clinical/separator";
import { instructionScopeLabels } from "@/features/chart/overall-instructions-contract";
import { PatientOrderPrework, type PatientOrderPreworkItem } from "@/features/fulfillment/components/patient-order-prework";
import { TaskInstructionReview } from "@/features/fulfillment/components/task-instruction-review";
import type { InstructionDocument } from "@/features/fulfillment/instruction-contract";
import type { EffectiveInstructions } from "@/features/fulfillment/task-instruction-review-contract";
import { createInstructionView, getOrderRerequestChanges, hasPendingInstructionRerequest } from "../instruction-view-model";
import type { FulfillmentInstructionController } from "../use-fulfillment-instruction";
import {
  InstructionNoteRow,
  InstructionRowDisclosure,
  InstructionRowNote,
  createInstructionValueColumns,
  fitColumnSizing,
  getInstructionFieldLabels,
  getInstructionRowProps,
  instructionFrequencyColumn,
  instructionGroupDividerClassName,
  useElementWidth,
  useInstructionRowFocus,
  useMeasuredColumnWidths,
  type InstructionValueContext,
} from "./instruction-document-table";
import { InstructionActions } from "./instruction-workspace";
import { cn } from "@/lib/utils";

const requestTimeFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const summaryIconClass = "size-3.5 shrink-0 text-[var(--emr-text-tertiary)]";

function RequestTime({ value }: { value?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const requestedAt = Date.parse(value ?? "");
  if (!Number.isFinite(requestedAt)) return "—";
  const minutes = Math.floor((now - requestedAt) / 60_000);
  const elapsed = minutes >= 1440 ? Math.floor(minutes / 1440) + "일 경과"
    : minutes >= 60 ? Math.floor(minutes / 60) + "시간 경과"
    : minutes > 0 ? minutes + "분 경과"
    : minutes === 0 ? "방금" : null;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <CdsFilesClockIcon className={summaryIconClass} aria-hidden="true" />
      <span>
        <time dateTime={value} className="tabular-nums">{requestTimeFormat.format(requestedAt)}</time>
        {elapsed && <span className="ml-1 text-xs text-muted-foreground">{elapsed}</span>}
      </span>
    </span>
  );
}

function StaffValue({ name }: { name: string | null | undefined }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Avatar className="size-5" roundness="roundrect" aria-hidden="true">
        <AvatarFallback className="text-[10px]">{name ? name.slice(0, 1) : "—"}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 break-words">{name ?? "미지정"}</span>
    </span>
  );
}

// Before the work is claimed the table shows the current values; the change notice lists what changed.
const noChangedFields: InstructionValueContext["changedFields"] = () => [];

type PreworkItem = ReturnType<typeof createInstructionView>["orders"][number]["items"][number];

function PreworkOrderTable({ document, focusedItemId, items, label }: {
  document: InstructionDocument;
  focusedItemId?: string;
  items: PreworkItem[];
  label: string;
}) {
  const tableId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const availableWidth = useElementWidth(rootRef);
  const measuredWidths = useMeasuredColumnWidths(rootRef, items);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const dispensing = document.queueType === "dispensing";
  const showItemAssignee = document.isSet && document.items.some(item => item.assigneeId !== document.mainAssigneeId);
  const assigneeById = new Map(document.items.map(item => [item.id, item.assigneeName]));
  useInstructionRowFocus(rootRef, focusedItemId);
  const noteOf = (item: PreworkItem) => item.note.replace(/^오더별 지시: /, "");
  const textColumn = (id: string, header: string, size: number, value: (item: PreworkItem) => string): ColumnDef<PreworkItem, unknown> => ({
    id, size, minSize: Math.min(size, 64), enableResizing: false, header,
    meta: { label: header, resize: "none" },
    cell: ({ row }) => {
      const text = value(row.original);
      return !text || text === "—" ? <EmrTableEmptyValue /> : <EmrTableCellText tooltipOnOverflow={dispensing} mode={dispensing ? "one-line" : "always-multiline"}>{text}</EmrTableCellText>;
    },
  });
  const columns: ColumnDef<PreworkItem, unknown>[] = [
    {
      id: "disclosure", size: 28, minSize: 28, maxSize: 28, enableResizing: false,
      header: () => <span className="sr-only">지시</span>,
      meta: { label: "지시 펼침", resize: "none", align: "center", cellPadding: "none" },
      cell: ({ row }) => {
        const item = row.original;
        if (!noteOf(item)) return null;
        const expanded = !hidden.has(item.id);
        return (
          <InstructionRowDisclosure
            name={item.name}
            expanded={expanded}
            controls={tableId + "-" + item.id}
            onToggle={() => setHidden(current => {
              const next = new Set(current);
              if (!next.delete(item.id)) next.add(item.id);
              return next;
            })}
          />
        );
      },
    },
    {
      id: "name", size: dispensing ? 240 : 320, minSize: 160, enableResizing: false, header: "항목",
      meta: { label: "항목", resize: "none", textMode: "always-multiline", rowHeader: true },
      cell: ({ row }) => (
        <span className={cn("flex min-w-0 flex-col", row.original.productName && "py-1.5")}>
          <span className="min-w-0 whitespace-normal font-semibold text-[var(--emr-text-primary)] [overflow-wrap:anywhere]" data-instruction-item-name="">{row.original.name}</span>
          {row.original.productName && (
            <EmrTableCellText tooltipOnOverflow mode="one-line" className="text-[var(--emr-text-tertiary)]">{row.original.productName}</EmrTableCellText>
          )}
        </span>
      ),
    },
    // 처치 orders have no quantities or course: their plan is text, so only 빈도 is shared with the instruction.
    ...(dispensing ? createInstructionValueColumns({ kind: "조제", widths: measuredWidths }) : [
      instructionFrequencyColumn(measuredWidths.frequency),
      textColumn("plan", "처치 계획", 320, item => item.planSummary || "—"),
    ]),
    ...(showItemAssignee ? [textColumn("assignee", "항목 담당", 96, item => assigneeById.get(item.id) ?? "미지정")] : []),
  ];
  const columnSizing = fitColumnSizing(
    columns.map(column => ({ id: column.id!, size: column.size!, minSize: column.minSize! })),
    Math.max(0, availableWidth - 16),
    {},
    "name",
  );
  // TanStack Table owns the prework grid controller.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    columns,
    data: items,
    enableSorting: false,
    enableColumnResizing: false,
    state: { columnSizing },
    meta: { fieldLabels: getInstructionFieldLabels(dispensing ? "조제" : "처치"), changedFields: noChangedFields } satisfies InstructionValueContext,
    getCoreRowModel: getCoreRowModel(),
    getRowId: item => item.id,
  });

  return (
    <div
      ref={rootRef}
      className={cn(
        "min-w-0 [&_[data-slot=table-head][data-column-id=disclosure]_[data-emr-table-content]]:sr-only",
        dispensing && instructionGroupDividerClassName,
      )}
      role="region"
      aria-label={"요청된 " + label + " 오더"}
      data-instruction-table="prework"
    >
      <EmrDataTable
        aria-label={"요청된 " + label + " 오더"}
        className="table-fixed"
        containerClassName="rounded-lg bg-[var(--emr-surface-muted)] px-2 pb-2 pt-1 [scrollbar-gutter:auto]!"
        growLastColumn={false}
        table={table}
        viewportMode="content"
        getRowProps={row => getInstructionRowProps(row.original.id, focusedItemId)}
        renderAfterRow={row => {
          const note = noteOf(row.original);
          if (!note) return null;
          return (
            <InstructionNoteRow id={tableId + "-" + row.original.id} hidden={hidden.has(row.original.id)} colSpan={row.getVisibleCells().length}>
              <InstructionRowNote>
                <p className="whitespace-pre-wrap">{note}</p>
              </InstructionRowNote>
            </InstructionNoteRow>
          );
        }}
      />
    </div>
  );
}

function RequestInstructions({ document, label, instructions, onReview }: {
  document: InstructionDocument;
  label: string;
  instructions: EffectiveInstructions[];
  onReview?: () => void;
}) {
  const entries = new Map<string, { label: string; text: string }>();
  let hasClinicalEdit = false;
  for (const group of instructions) {
    for (const entry of group.entries) {
      if (entry.kind === "clinical_edit") hasClinicalEdit = true;
      const key = JSON.stringify([group.chartId, entry.scope, entry.orderId, entry.kind, entry.legacy, entry.revision]);
      entries.set(key, {
        label: entry.kind === "clinical_edit" ? "업무 변경" : entry.legacy ? "경구 지시"
          : entry.scope === "overall" ? "전체 지시" : instructionScopeLabels[entry.scope],
        text: entry.deleted ? "지시 삭제됨" : entry.instruction,
      });
    }
  }
  if (document.isSet && document.instruction.trim()) {
    entries.set("set", { label: "세트 지시", text: document.instruction });
  }
  if (!entries.size) return null;
  return (
    <>
      <Separator />
      <Section title={label + " 요청 사항"} icon={<CdsMedicalClipboardCheckIcon aria-hidden="true" />}>
        <div className="flex min-h-[52px] flex-col gap-2 rounded-lg border border-[var(--emr-border-subtle)] bg-[var(--emr-surface-0)] px-4 py-3 sm:flex-row sm:items-center sm:px-6 sm:py-4">
          <div className="grid min-w-0 flex-1 gap-2">
            {[...entries].map(([key, entry]) => (
              <div key={key} className="flex min-w-0 items-start gap-2">
                <span className="shrink-0 whitespace-nowrap rounded bg-[var(--emr-surface-muted)] px-1.5 text-xs font-medium leading-5 text-[var(--emr-text-secondary)]">{entry.label}</span>
                <p className="min-w-0 whitespace-pre-wrap break-words text-sm leading-5">{entry.text}</p>
              </div>
            ))}
          </div>
          {hasClinicalEdit && onReview && (
            <Button className="self-end sm:self-center" size="sm" variant="outline" aria-haspopup="dialog" onClick={onReview}>
              변경 내용 보기
            </Button>
          )}
        </div>
      </Section>
    </>
  );
}

export function DispensingPreworkContext({ controller, focusedItemId, workItem, onChanged, onEntered, onCompletionOpenChange }: {
  controller: FulfillmentInstructionController;
  focusedItemId?: string;
  workItem: PatientOrderPreworkItem;
  onChanged: () => void;
  onEntered: () => void;
  onCompletionOpenChange?: (open: boolean) => void;
}) {
  const document = controller.document;
  if (!document) return null;
  const workspaceId = workItem.workspaceId;
  const label = document.queueType === "dispensing" ? "조제" : "처치";
  const items = createInstructionView(document).orders[0].items;
  const representativeName = items[0]?.name ?? document.name;
  const rerequest = hasPendingInstructionRerequest(document);
  const review = controller.instructionReview;
  const renderInstructions = (instructions: EffectiveInstructions[]) => (
    <RequestInstructions document={document} label={label} instructions={instructions} onReview={rerequest ? review?.show : undefined} />
  );
  return (
    <PatientOrderPrework
      workItem={workItem}
      encounterNo={document.encounterNo}
      label={label}
      testId="fulfillment-prework"
      excludeWorkItemIds={document.items.map(item => item.id)}
      actions={<InstructionActions prework patientName={workItem.patientName} controller={controller} workspaceId={workspaceId} onChanged={onChanged} onEntered={onEntered} onCompletionOpenChange={onCompletionOpenChange} />}
    >
      {controller.error && (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
          {controller.error}
          <Button size="sm" variant="outline" onClick={controller.refresh}>다시 조회</Button>
        </div>
      )}
      <Section title="오더 정보" icon={<CdsMedicalNotebookTextIcon aria-hidden="true" />}>
        <EmrWorkEntrySummary
          className="grid-cols-2 sm:grid-cols-4 [&>div:nth-child(2)>span]:hidden sm:[&>div:nth-child(2)>span]:block max-sm:[&>div:nth-child(n+3)]:border-t max-sm:[&>div:nth-child(n+3)]:border-border"
          items={[
            ["오더명", <span key="order-name" className="flex min-w-0 items-center gap-1.5">
              <CdsMedicalClipboardCheckIcon className={summaryIconClass} aria-hidden="true" />
              <EmrTableCellText tooltipOnOverflow>{representativeName}</EmrTableCellText>
              {items.length > 1 && <span className="shrink-0 whitespace-nowrap">외 {items.length - 1}건</span>}
            </span>],
            ["요청 시각", rerequest ? (
              <span key="requested-at" className="flex flex-wrap items-center gap-1.5">
                <RequestTime value={workItem.createdAt} />
                <EmrStatusBadge label="재요청" marker="none" testId="instruction-status-label" />
              </span>
            ) : <RequestTime key="requested-at" value={workItem.createdAt} />],
            ["요청자", <StaffValue key="requester" name={workItem.requesterName} />],
            ["담당자", <StaffValue key="assignee" name={document.mainAssigneeName} />],
          ]}
        />
        {items.length ? (
          <PreworkOrderTable key={document.rootTaskId} document={document} items={items} label={label} focusedItemId={focusedItemId} />
        ) : <p className="text-sm text-muted-foreground">요청된 오더가 없습니다.</p>}
      </Section>
      {review
        ? <TaskInstructionReview controller={review} renderInstructions={renderInstructions}
            orderType={document.queueType === "treatment" ? "처치" : "조제"}
            orderChanges={rerequest ? getOrderRerequestChanges(document, review.reviews) : undefined} />
        : renderInstructions([])}
    </PatientOrderPrework>
  );
}
