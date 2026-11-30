"use client";

import { useState } from "react";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatOperatingShortTime, formatShortOperatingDate, getOperatingDateFromIso } from "@/lib/emr-domain/demo-date";
import type { ChartRevision, ChartRevisionKind } from "./server-encounter-charts-core";

const revisionKindLabels: Record<ChartRevisionKind, string> = {
  reopen: "되돌리기",
  late_edit: "수정",
  amendment: "완료 후 수정",
};

const soapFields = [
  ["subjective", "S · 주관적"],
  ["objective", "O · 객관적"],
  ["assessment", "A · 평가"],
  ["plan", "P · 계획"],
] as const;

function formatRevisionTime(value: string) {
  const operatingDate = getOperatingDateFromIso(value);
  return operatingDate ? `${formatShortOperatingDate(operatingDate)} ${formatOperatingShortTime(value)}` : "-";
}

function getSnapshotDiagnosisNames(snapshot: Record<string, unknown>) {
  const assessments = snapshot.diagnosis_assessments;
  if (!Array.isArray(assessments)) return [];
  return assessments.flatMap((assessment) => {
    const text = assessment && typeof assessment === "object"
      ? (assessment as { diagnosisText?: unknown }).diagnosisText : undefined;
    return typeof text === "string" && text.trim() ? [text.trim()] : [];
  });
}

/** Read-only chart revisions, newest first. Follows the overall-instructions history dialog. */
export function ChartRevisionHistoryDialog({ open, onOpenChange, revisions }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  revisions: ChartRevision[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const expandedId = selectedId ?? revisions[0]?.id ?? null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <EmrDialogShell title="수정 이력" variant="wide-form" className="sm:max-w-[840px]"
        secondaryAction={<Button variant="outline" onClick={() => onOpenChange(false)}>닫기</Button>}>
        {revisions.map((revision) => (
          <ChartRevisionEntry key={revision.id} revision={revision} expanded={revision.id === expandedId}
            onToggle={() => setSelectedId(revision.id === expandedId ? "" : revision.id)} />
        ))}
      </EmrDialogShell>
    </Dialog>
  );
}

function ChartRevisionEntry({ revision, expanded, onToggle }: {
  revision: ChartRevision;
  expanded: boolean;
  onToggle: () => void;
}) {
  const contentId = `chart-revision-${revision.id}`;
  const fields = soapFields.flatMap(([field, label]) => {
    const value = revision.snapshot[field];
    return typeof value === "string" && value.trim() ? [{ field, label, value }] : [];
  });
  const diagnosisNames = getSnapshotDiagnosisNames(revision.snapshot);
  return (
    <section className="mb-5" data-testid="chart-revision-entry">
      <Button variant="ghost" size="sm" className="h-auto w-full justify-start px-0 text-left"
        aria-expanded={expanded} aria-controls={contentId} onClick={onToggle}>
        <span className="grid gap-0.5">
          <span className="text-sm font-medium">
            <time dateTime={revision.createdAt}>{formatRevisionTime(revision.createdAt)}</time> · {revision.changedByDisplayName ?? "이름 미확인"}
          </span>
          <span className="text-xs text-muted-foreground">
            {revisionKindLabels[revision.kind]}{revision.reason ? ` · ${revision.reason}` : ""}
          </span>
        </span>
      </Button>
      {expanded ? (
        <div id={contentId} className="mt-2 grid gap-3 sm:grid-cols-2">
          {fields.map(({ field, label, value }) => (
            <div key={field} className="rounded-lg border p-3">
              <h4 className="mb-2 text-xs text-muted-foreground">{label}</h4>
              <p className="whitespace-pre-wrap break-words">{value}</p>
            </div>
          ))}
          {diagnosisNames.length ? (
            <div className="rounded-lg border p-3">
              <h4 className="mb-2 text-xs text-muted-foreground">진단명</h4>
              <p className="whitespace-pre-wrap break-words">{diagnosisNames.join(", ")}</p>
            </div>
          ) : null}
          {!fields.length && !diagnosisNames.length ? (
            <p className="text-sm text-muted-foreground">기록된 내용이 없습니다.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
