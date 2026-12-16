"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/clinical/button";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrDocumentNoteRow } from "@/components/emr/instruction-header-stack";
import { CdsActionsXIcon } from "@/components/cds-icons/actions-and-controls";
import { CdsAlertsInfoIcon } from "@/components/cds-icons/alerts-and-status";
import { CdsUtilitiesHistoryIcon } from "@/components/cds-icons/utilities-and-misc";
import { OverallInstructionsHistoryDialog } from "@/features/chart/overall-instructions-history-dialog";
import { createOverallInstructionsClient, InstructionRequestError } from "@/features/chart/overall-instructions-client";
import { instructionScopeLabels, type OverallInstructions } from "@/features/chart/overall-instructions-contract";
import { formatOrderEventMeta } from "@/lib/clinical/order-display-format";
import type { EffectiveInstructions, InstructionOrderLabel, TaskInstructionReview } from "../task-instruction-review-contract";
import type { OrderChangeField } from "../order-change-summary";
import { OrderChangeFieldInline, OrderChangeReason } from "./order-change-fields";

function TaskInstructionHistory({ workspaceId, chartId, onClose, onReview }: { workspaceId: string; chartId: string; onClose: () => void; onReview?: () => void }) {
  const client = useMemo(() => createOverallInstructionsClient(workspaceId, chartId), [workspaceId, chartId]);
  const [document, setDocument] = useState<OverallInstructions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    void client.load(abort.signal).then(value => {
      if (!abort.signal.aborted) setDocument(value);
    }).catch(failure => {
      if (abort.signal.aborted) return;
      setError(failure instanceof InstructionRequestError && ["permission_missing", "workspace_membership_missing", "permission_denied", "forbidden"].includes(failure.code)
        ? "변경 이력을 조회할 권한이 없습니다."
        : "변경 이력을 불러오지 못했습니다. 조회 권한을 확인하거나 다시 시도해 주세요.");
    });
    return () => abort.abort();
  }, [client, retry]);
  return <OverallInstructionsHistoryDialog open onOpenChange={open => { if (!open) onClose(); }} history={document?.history ?? []}
    loading={!document && !error} error={error} onViewSnapshots={onReview ? () => { onClose(); onReview(); } : undefined}
    onRetry={() => { setError(null); setRetry(value => value + 1); }} />;
}

type InstructionEntry = EffectiveInstructions["entries"][number];

/** "조제 지시사항" wherever an overall instruction is named. */
export function overallInstructionLabel(entry: Pick<InstructionEntry, "scope" | "legacy">) {
  if (entry.legacy) return "경구제 지시";
  const scope = entry.scope === "overall" ? "전체" : instructionScopeLabels[entry.scope].replace(/ 지시$/, "");
  return `${scope} 지시사항`;
}

function sameInstruction(a: InstructionEntry, b: InstructionEntry) {
  return a.scope === b.scope && Boolean(a.legacy) === Boolean(b.legacy) && a.kind === b.kind;
}

function instructionStatus(entry: InstructionEntry, review: TaskInstructionReview | undefined) {
  if (!review?.requiresAcknowledgement) return null;
  const previous = review.previous?.entries.find(item => sameInstruction(item, entry));
  // A first instruction needs no badge: the line itself is the news.
  if (!previous || previous.deleted) return null;
  return previous.instruction !== entry.instruction ? "변경됨" : null;
}

/**
 * Overall instructions from the chart, as note lines under the document info bar.
 * They are part of the instruction, so they cannot be dismissed; order changes are
 * shown separately by {@link TaskOrderChangeAlert}.
 */
export function TaskOverallInstructionRows({ reviews, workspaceId, onReview }: {
  reviews: readonly TaskInstructionReview[];
  workspaceId?: string;
  onReview?: () => void;
}) {
  const [historyChart, setHistoryChart] = useState<string | null>(null);
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const result: { key: string; chartId: string; entry: InstructionEntry; status: string | null }[] = [];
    for (const review of reviews) {
      const document = review.current;
      if (!document) continue;
      for (const entry of document.entries) {
        if (entry.kind === "clinical_edit" || entry.deleted || !entry.instruction.trim()) continue;
        const key = `${document.chartId}:${entry.scope}:${entry.legacy ? "legacy" : "current"}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({ key, chartId: document.chartId, entry, status: instructionStatus(entry, review) });
      }
    }
    return result;
  }, [reviews]);
  if (!rows.length) return null;
  return <div data-slot="overall-instruction-rows" className="grid gap-2">
    {rows.map(({ key, chartId, entry, status }) => {
      const label = overallInstructionLabel(entry);
      return <EmrDocumentNoteRow key={`${key}:${entry.revision}`} testId="overall-instruction-row" label={label} text={entry.instruction} expandLabel={label}
        badge={status ? <Badge variant="secondary" size="sm">{status}</Badge> : undefined}
        meta={formatOrderEventMeta(entry.actorName, entry.createdAt) || undefined}
        // History only helps once the instruction has an earlier revision to compare with.
        actions={workspaceId && !entry.legacy && entry.revision > 1 ? <Button type="button" variant="ghost" size="icon-xs" aria-label={`${label} 변경 이력`}
          aria-haspopup="dialog" className="text-[var(--emr-text-secondary)]" onClick={() => setHistoryChart(chartId)}>
          <CdsUtilitiesHistoryIcon aria-hidden="true" />
        </Button> : undefined} />;
    })}
    {historyChart && workspaceId && <TaskInstructionHistory workspaceId={workspaceId} chartId={historyChart} onReview={onReview} onClose={() => setHistoryChart(null)} />}
  </div>;
}

export type TaskOrderChange = {
  id: string;
  orderName?: string;
  fields: readonly OrderChangeField[];
  reason: string;
  /** Free text of a change that could not be read as fields. */
  note?: string;
  actorName: string | null;
  createdAt: string | null;
};

const DISMISSED_KEY = "clair.order-change-alert.dismissed.v1";
const VISIBLE_CHANGES = 3;
const listeners = new Set<() => void>();

function readDismissed(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
  } catch { return []; }
}

function rememberDismissed(key: string) {
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...readDismissed().filter(item => item !== key), key].slice(-100)));
  } catch { /* Private mode keeps the alert closed until the page reloads. */ }
  listeners.forEach(listener => listener());
}

function useDismissed(key: string) {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
  }, () => readDismissed().includes(key), () => false);
}

/**
 * Gray inline alert for confirmed order edits. It shows every changed field, who
 * changed it and why, so no second "변경 내용 보기" step is needed. Closing it is
 * remembered for this change only; a later edit shows a new alert.
 */
export function TaskOrderChangeAlert({ changes, orderType, dismissKey }: {
  changes: readonly TaskOrderChange[];
  orderType: InstructionOrderLabel;
  /** Identifies this set of changes, e.g. the reviewed version keys. */
  dismissKey: string;
}) {
  const dismissed = useDismissed(dismissKey);
  const [hiddenForPage, setHiddenForPage] = useState(false);
  const [expanded, setExpanded] = useState(false);
  if (!changes.length || dismissed || hiddenForPage) return null;
  const latest = [...changes].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0];
  const actors = [...new Set(changes.map(change => change.actorName?.trim()).filter(Boolean))];
  const meta = formatOrderEventMeta(actors.length > 1 ? `${actors[0]} 외 ${actors.length - 1}명` : actors[0], latest.createdAt);
  const visible = expanded ? changes : changes.slice(0, VISIBLE_CHANGES);
  const hiddenCount = changes.length - visible.length;
  return <EmrInlineAlert severity="neutral" testId="order-change-alert" aria-label={`${orderType} 오더가 수정되었습니다`}
    icon={<CdsAlertsInfoIcon />}
    title={<span className="flex flex-wrap items-baseline gap-x-2">
      <span>{orderType} 오더가 수정되었습니다</span>
      {meta && <span className="emr-text-metadata font-normal text-[var(--emr-text-tertiary)]">{meta} 수정</span>}
    </span>}
    dismissAction={<Button type="button" variant="ghost" size="icon-sm" aria-label="수정 알림 닫기"
      onClick={() => { setHiddenForPage(true); rememberDismissed(dismissKey); }}>
      <CdsActionsXIcon aria-hidden="true" />
    </Button>}>
    <ul className="mt-1 grid gap-1.5">
      {visible.map(change => <li key={change.id} data-slot="order-change-item" className="grid gap-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <Badge variant="outline" size="sm">내용</Badge>
          <div data-slot="order-change-content" className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            {change.orderName && <span className="text-[var(--emr-text-primary)]">{change.orderName}</span>}
            {change.fields.length ? <OrderChangeFieldInline fields={change.fields} /> : change.note && <span className="whitespace-pre-wrap break-words">{change.note}</span>}
          </div>
        </div>
        <OrderChangeReason reason={change.reason} layout="badge" />
      </li>)}
    </ul>
    {(hiddenCount > 0 || expanded) && changes.length > VISIBLE_CHANGES && <Button type="button" variant="ghost" size="xs" className="mt-1 -ml-2"
      aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      {expanded ? "접기" : `외 ${hiddenCount}건 펼치기`}
    </Button>}
  </EmrInlineAlert>;
}
