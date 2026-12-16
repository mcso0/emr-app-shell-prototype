import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { OrderChangeField } from "../order-change-summary";

/**
 * One-line "변경 내용" fragment of the order change alert. Every part keeps the
 * same weight: the earlier value stays quiet and the new value is marked by
 * text colour only, so a change does not read as a warning.
 */
export function OrderChangeFieldInline({ fields, className }: { fields: readonly OrderChangeField[]; className?: string }) {
  return <span className={cn("inline-flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5", className)}>
    {fields.map(field => <span key={field.key} data-slot="order-change-field" className="min-w-0 break-words">
      <span className="text-[var(--emr-text-secondary)]">{field.label}</span>{" "}
      <span className="text-[var(--emr-text-tertiary)]">{field.before}</span>
      <span aria-hidden="true" className="px-1 text-[var(--emr-text-tertiary)]">→</span>
      <span className="sr-only">에서 </span>
      <span className="text-[var(--emr-text-primary)]">{field.after}</span>
    </span>)}
  </span>;
}

/** Changed fields as a three column list: 항목 | 이전 → | 이후. */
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

/**
 * Reason of a change, under its fields. Hidden when no reason was written.
 * `box` quotes it in a muted block (dialogs); `badge` puts a "사유" badge before
 * plain text, for the order change alert whose own background is already muted.
 */
export function OrderChangeReason({ reason, className, layout = "box" }: { reason?: string | null; className?: string; layout?: "box" | "badge" }): ReactNode {
  if (!reason?.trim()) return null;
  if (layout === "badge") return <p data-slot="order-change-reason" className={cn("flex min-w-0 items-baseline gap-2 text-[var(--emr-text-secondary)]", className)}>
    <Badge variant="outline" size="sm">사유</Badge>
    <span className="min-w-0 whitespace-pre-wrap break-words">{reason.trim()}</span>
  </p>;
  return <p data-slot="order-change-reason" className={cn("whitespace-pre-wrap break-words rounded-[var(--radius-control)] bg-[var(--emr-surface-muted)] px-3 py-2 emr-text-dense text-[var(--emr-text-secondary)]", className)}>
    <span className="mr-2 font-medium text-[var(--emr-text-primary)]">사유</span>{reason.trim()}
  </p>;
}
