import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { OrderChangeField } from "../order-change-summary";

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

/** Reason of a change, under its fields, quoted in a muted block. Hidden when no reason was written. */
export function OrderChangeReason({ reason, className }: { reason?: string | null; className?: string }): ReactNode {
  if (!reason?.trim()) return null;
  return <p data-slot="order-change-reason" className={cn("whitespace-pre-wrap break-words rounded-[var(--radius-control)] bg-[var(--emr-surface-muted)] px-3 py-2 emr-text-dense text-[var(--emr-text-secondary)]", className)}>
    <span className="mr-2 font-medium text-[var(--emr-text-primary)]">사유</span>{reason.trim()}
  </p>;
}
