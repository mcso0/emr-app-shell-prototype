import { Fragment, type ReactNode } from "react";
import { orderFieldLabels } from "@/lib/clinical/order-display-format";
import { cn } from "@/lib/utils";
import { splitQuantityChange, type OrderChangeField } from "../order-change-summary";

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

/** Changed fields as a three column list: 항목 | 이전 → | 이후, with an optional note after the value. */
export function OrderChangeFieldGrid({ fields, label }: { fields: readonly (OrderChangeField & { detail?: string })[]; label: string }) {
  return <dl aria-label={label} data-slot="order-change-fields"
    className="grid grid-cols-[minmax(5.5rem,max-content)_minmax(0,1fr)] gap-x-4 gap-y-1.5 emr-text-dense">
    {fields.map(field => <div key={field.key} className="contents">
      <dt className="text-[var(--emr-text-secondary)]">{field.label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words">
        <span className="text-[var(--emr-text-tertiary)]">{field.before}</span>
        <span aria-hidden="true" className="px-1.5 text-[var(--emr-text-tertiary)]">→</span>
        <span className="sr-only">에서 </span>
        <strong className="font-semibold text-[var(--emr-text-primary)]">{field.after}</strong>
        {field.detail && <span className="ml-1.5 text-[var(--emr-text-tertiary)]">({field.detail})</span>}
      </dd>
    </div>)}
  </dl>;
}

/**
 * Reason of a change, under its fields. Hidden when no reason was written.
 * `box` quotes it in a muted block; `line` is a plain secondary line for compact lists.
 */
export function OrderChangeReason({ reason, className, layout = "box" }: { reason?: string | null; className?: string; layout?: "box" | "line" }): ReactNode {
  if (!reason?.trim()) return null;
  return <p data-slot="order-change-reason" className={cn("whitespace-pre-wrap break-words emr-text-dense text-[var(--emr-text-secondary)]",
    layout === "box" && "rounded-[var(--radius-control)] bg-[var(--emr-surface-muted)] px-3 py-2", className)}>
    <span className="mr-2 font-medium text-[var(--emr-text-primary)]">사유</span>{reason.trim()}
  </p>;
}
