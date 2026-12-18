"use client";

import type { ComponentProps, ReactNode } from "react";
import { EmrConfirmDialogContent } from "@/components/emr/confirm-dialog-content";
import { Dialog } from "@/components/ui/dialog";
import { ChartOrderConfirmationBadge } from "./chart-order-status";

/** One order already in the chart that a new pick repeats. */
export type ChartOrderExistingEntry = {
  orderId: string;
  /** Name shown in the chart table. */
  name: string;
  confirmed: boolean;
  /** Work status of a confirmed order, such as "조제중". */
  statusLabel?: string;
  /** When the order was confirmed (first request), already formatted. */
  timeLabel?: string;
  /** The set the order belongs to, when it is a set item. */
  setName?: string;
};

/**
 * Asks before the same order goes into a chart again.
 * Giving the same order again at another time is normal (recheck, repeat
 * treatment, a new dose), so the dialog never blocks: it shows what is
 * already there and lets the user add once more or step back.
 */
export function ChartOrderDuplicateDialog({
  description,
  editExisting,
  entries,
  finalFocus,
  onAddAgain,
  onCancel,
  open,
  title,
}: {
  description: ReactNode;
  /** "기존 오더 수정하기": only for dispensing orders. */
  editExisting?: { label?: string; onClick: () => void };
  entries: ChartOrderExistingEntry[];
  finalFocus?: ComponentProps<typeof EmrConfirmDialogContent>["finalFocus"];
  onAddAgain: () => void;
  onCancel: () => void;
  open: boolean;
  title: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <EmrConfirmDialogContent
        className="sm:max-w-[480px]"
        closeAriaLabel="중복 오더 확인 닫기"
        title={title}
        description={description}
        cancelLabel="취소"
        confirmLabel="한 번 더 추가"
        finalFocus={finalFocus}
        onCancel={onCancel}
        onConfirm={onAddAgain}
        secondaryAction={editExisting ? { label: editExisting.label ?? "기존 오더 수정하기", onClick: editExisting.onClick } : undefined}
      >
        <ul
          aria-label="이미 추가된 오더"
          className="grid max-h-48 gap-1.5 overflow-y-auto rounded-[var(--emr-radius-control)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] px-3 py-2"
          data-testid="chart-order-duplicate-entries"
        >
          {entries.map((entry) => (
            <li key={entry.orderId} className="flex min-w-0 items-center gap-2 emr-text-metadata">
              <ChartOrderConfirmationBadge state={entry.confirmed ? "confirmed" : "ready"} onOpenDetail={() => undefined} />
              <span className="min-w-0 truncate font-medium text-[var(--emr-text-primary)]">{entry.name}</span>
              {[entry.setName ? `${entry.setName}에 포함` : null, entry.statusLabel, entry.timeLabel].filter(Boolean).map((meta, index) => (
                <span key={index} className="shrink-0 text-[var(--emr-text-tertiary)]">· {meta}</span>
              ))}
            </li>
          ))}
        </ul>
      </EmrConfirmDialogContent>
    </Dialog>
  );
}
