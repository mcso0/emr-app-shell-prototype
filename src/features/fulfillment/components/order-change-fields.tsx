"use client";

import { useEffect, useState, type ReactNode } from "react";
import { EmrTableCellText } from "@/components/emr/table-primitives";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatOrderChangeMoment } from "@/lib/clinical/order-display-format";
import { cn } from "@/lib/utils";
import { getQuantityDifference, type OrderChangeField } from "../order-change-summary";

/** Changed fields as a list: 항목 | 이전 → 이후. */
export function OrderChangeFieldGrid({ fields, label }: { fields: readonly OrderChangeField[]; label: string }) {
  return <dl aria-label={label} data-slot="order-change-fields"
    className="grid grid-cols-[minmax(5.5rem,max-content)_minmax(0,1fr)] gap-x-4 gap-y-1.5 emr-text-dense">
    {fields.map(field => <div key={field.key} className="contents">
      <dt className="text-[var(--emr-text-secondary)]">{field.label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words">
        <span className="text-[var(--emr-text-tertiary)]">{field.before}</span>
        <span aria-hidden="true" className="px-1.5 text-[var(--emr-text-tertiary)]">→</span>
        <span className="sr-only">에서 </span>
        <strong className="font-semibold text-[var(--emr-text-primary)]">{field.after}</strong>
      </dd>
    </div>)}
  </dl>;
}

// The compact density at a height that also fits a cell of several lines: rows are as tall as their text.
const changeTableClassName = "table-fixed [--emr-table-header-height-compact:auto] [--emr-table-row-height-compact:auto] [--emr-table-cell-padding-x-compact:var(--clair-spacing-10)] [--emr-table-cell-padding-y-compact:var(--clair-spacing-8)]";
const changeCellClassName = "align-top whitespace-pre-wrap break-words break-keep emr-text-dense font-normal text-[var(--emr-text-tertiary)]";

/**
 * Changed fields of one order as a table: 수정 항목 | 이전 | 현재. Only the current
 * value is colored, as in the instruction table, with how much a quantity changed
 * beside it. The reason is the last row and is left out when none was written.
 */
export function OrderChangeTable({ fields, label, reason }: { fields: readonly OrderChangeField[]; label: string; reason?: string | null }) {
  return <Table aria-label={label} data-slot="order-change-table" density="compact" className={changeTableClassName}
    containerClassName="overflow-hidden rounded-[var(--clair-radius-atomic-6)] border border-[var(--emr-border-default)]">
    <colgroup><col className="w-[92px]" /><col /><col className="w-[55%]" /></colgroup>
    <TableHeader>
      <TableRow>
        {["수정 항목", "이전", "현재"].map(name => <TableHead key={name} scope="col" className="font-normal text-[var(--emr-text-tertiary)]">{name}</TableHead>)}
      </TableRow>
    </TableHeader>
    <TableBody>
      {fields.map(field => {
        const difference = getQuantityDifference(field.before, field.after);
        return <TableRow key={field.key} className="hover:bg-transparent">
          <TableHead scope="row" className={changeCellClassName}>{field.label}</TableHead>
          <TableCell className={changeCellClassName}>{field.before}</TableCell>
          <TableCell className={cn(changeCellClassName, "font-medium text-[var(--emr-status-warning-text)]")}>
            {field.after}
            {difference && <Badge variant="secondary" className="-my-px ml-1.5 align-top tabular-nums text-[var(--emr-text-tertiary)]">
              <span className="sr-only">차이 </span>{difference}
            </Badge>}
          </TableCell>
        </TableRow>;
      })}
      {reason?.trim() && <TableRow className="hover:bg-transparent" data-slot="order-change-reason">
        <TableHead scope="row" className={changeCellClassName}>수정 사유</TableHead>
        <TableCell colSpan={2} className={cn(changeCellClassName, "text-[var(--emr-text-primary)]")}>{reason.trim()}</TableCell>
      </TableRow>}
    </TableBody>
  </Table>;
}

/** Reason of a change as a plain secondary line under its summary. Hidden when no reason was written. */
export function OrderChangeReason({ reason }: { reason?: string | null }): ReactNode {
  if (!reason?.trim()) return null;
  return <p data-slot="order-change-reason" className="whitespace-pre-wrap break-words emr-text-dense text-[var(--emr-text-secondary)]">
    <span className="mr-2 font-medium text-[var(--emr-text-primary)]">사유</span>{reason.trim()}
  </p>;
}

/**
 * One changed order, the same in the change dialog and the revision history: its
 * hospital and licensed names, who asked for the change, and the table of changes.
 * The names stay on one line: the licensed name at the end is cut first, and a cut
 * line shows both names on hover.
 */
export function OrderChangeItem({ name, productName, actorName, actorLabel = "요청자", heading: Heading = "h3", fields, reason, note, label }: {
  name?: string;
  productName?: string;
  actorName?: string | null;
  actorLabel?: string;
  heading?: "h3" | "h4";
  fields: readonly OrderChangeField[];
  reason?: string | null;
  /** Change text that could not be read as fields. */
  note?: string;
  /** Accessible name of the table. */
  label: string;
}) {
  return <>
    {(name || actorName) && <div className="flex items-baseline gap-2 pb-2">
      {name && <Heading className="min-w-0">
        {/* The "…" takes the style of the line, so the line has the licensed name's style. */}
        <EmrTableCellText tooltipOnOverflow fullText={productName ? `${name} · ${productName}` : name}
          className="emr-text-dense font-normal text-[var(--emr-text-tertiary)]">
          <span className="emr-text-panel-title font-semibold text-[var(--emr-text-primary)]">{name}</span>
          {productName && ` · ${productName}`}
        </EmrTableCellText>
      </Heading>}
      {actorName && <p className="ml-auto shrink-0 emr-text-dense text-[var(--emr-text-tertiary)]">
        {actorLabel} <span className="font-medium text-[var(--emr-text-secondary)]">{actorName}</span>
      </p>}
    </div>}
    {fields.length > 0 && <OrderChangeTable fields={fields} label={label} reason={reason} />}
    {note && <p className="whitespace-pre-wrap break-words emr-text-dense [[data-slot=table-container]+&]:mt-2">{note}</p>}
    {!fields.length && <OrderChangeReason reason={reason} />}
  </>;
}

/** When orders were changed, kept current while it is on screen: "5분 전 수정 요청 · 10:52". */
export function OrderChangeMoment({ at, action, dayNamed }: { at: string; action: string; dayNamed?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return <time dateTime={at}>{formatOrderChangeMoment(at, action, { now, dayNamed })}</time>;
}
