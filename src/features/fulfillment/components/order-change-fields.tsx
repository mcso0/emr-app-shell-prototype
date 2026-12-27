import { Fragment, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { orderFieldLabels } from "@/lib/clinical/order-display-format";
import { cn } from "@/lib/utils";
import { getQuantityDifference, splitQuantityChange, type OrderChangeField } from "../order-change-summary";

const quantityLabels = new Set<string>([orderFieldLabels.requestQuantity, orderFieldLabels.totalQuantity]);
const memoLabels = new Set<string>([orderFieldLabels.guardianNote, orderFieldLabels.instruction, "조제 메모", "메모", "공통 지시", "오더별 지시"]);

/** Free-text fields are named, not quoted: the row note and the revision history hold the text. */
function isMemoField(field: OrderChangeField) {
  return memoLabels.has(field.label) || [field.before, field.after].some(value => value.includes("\n") || value.length > 40);
}

function Arrow() {
  return <><span aria-hidden="true" className="px-1 text-[var(--emr-text-tertiary)]">→</span><span className="sr-only">에서 </span></>;
}

/**
 * One line per changed order for the change dialog: the order name and its new
 * request quantity first, then what caused it ("일수 3 → 5"), and a memo only by
 * name. The quantity carries no label, as in "Maropitant 정 3 → 5 TAB".
 */
export function OrderChangeSummary({ name, fields, note }: { name?: string; fields: readonly OrderChangeField[]; note?: string }) {
  const quantity = fields.filter(field => quantityLabels.has(field.label));
  const rest = fields.filter(field => !quantityLabels.has(field.label));
  const parts: ReactNode[] = [
    ...quantity.map(field => {
      const value = splitQuantityChange(field.before, field.after);
      return <span key={field.key} data-slot="order-change-quantity">
        <span className="sr-only">{field.label} </span>
        <span className="text-[var(--emr-text-tertiary)]">{value.before}</span><Arrow />
        <strong className="font-semibold text-[var(--emr-text-primary)]">{value.after}</strong>{value.unit && ` ${value.unit}`}
      </span>;
    }),
    ...rest.map(field => isMemoField(field)
      ? <span key={field.key} data-slot="order-change-field">{field.label} 변경</span>
      : <span key={field.key} data-slot="order-change-field">
        <span className="text-[var(--emr-text-secondary)]">{field.label}</span>{" "}
        <span className="text-[var(--emr-text-tertiary)]">{field.before}</span><Arrow />
        <span className="text-[var(--emr-text-primary)]">{field.after}</span>
      </span>),
  ];
  if (!parts.length && note) parts.push(<span key="note" className="whitespace-pre-wrap">{note}</span>);
  return <p data-slot="order-change-summary" className="min-w-0 break-words emr-text-dense">
    {name && <span className="mr-2 font-semibold text-[var(--emr-text-primary)]">{name}</span>}
    {parts.map((part, index) => <Fragment key={index}>
      {index > 0 && <span aria-hidden="true" className="px-1.5 text-[var(--emr-text-tertiary)]">·</span>}
      {part}
    </Fragment>)}
  </p>;
}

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
