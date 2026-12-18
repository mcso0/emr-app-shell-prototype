"use client";

import { Button } from "@/components/clinical/button";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import type { InstructionOrderLabel } from "../task-instruction-review-contract";
import type { WorkStatusNotice } from "../work-status-change-notice";
import { formatOrderEventTime } from "@/lib/clinical/order-display-format";

function formatChangedAt(value?: string | null) {
  if (!value) return null;
  return formatOrderEventTime(value) || null;
}

/** Tells the user that the work they have open was cancelled or completed outside this tab. */
export function WorkStatusChangeDialog({ notice, onClose, orderType }: {
  notice: WorkStatusNotice | null;
  onClose: () => void;
  orderType: InstructionOrderLabel;
}) {
  const cancelled = notice?.kind === "cancelled";
  const changedAt = formatChangedAt(notice?.changedAt);
  return (
    <Dialog open={Boolean(notice)} onOpenChange={(open) => { if (!open) onClose(); }}>
      {notice ? (
        <EmrDialogShell
          variant="form"
          data-testid="work-status-change-dialog"
          title={cancelled ? `${orderType} 오더 취소 안내` : `${orderType} 오더 완료 안내`}
          description={cancelled
            ? "이 업무는 취소되어 더 진행할 수 없습니다."
            : "이 업무가 완료 처리되었습니다. 최신 내용을 확인해 주세요."}
          primaryAction={<Button onClick={onClose}>확인</Button>}
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="font-medium text-muted-foreground">오더</dt>
            <dd className="min-w-0 break-words">{notice.orderName}</dd>
            {changedAt ? <>
              <dt className="font-medium text-muted-foreground">{cancelled ? "취소 일시" : "완료 일시"}</dt>
              <dd>{changedAt}</dd>
            </> : null}
            {cancelled ? <>
              <dt className="font-medium text-muted-foreground">취소 사유</dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words">{notice.reason?.trim() || "사유 없음"}</dd>
            </> : null}
          </dl>
        </EmrDialogShell>
      ) : null}
    </Dialog>
  );
}
