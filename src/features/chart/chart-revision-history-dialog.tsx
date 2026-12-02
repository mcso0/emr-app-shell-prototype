"use client";

import { useState } from "react";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { Button } from "@/components/clinical/button";
import { Dialog } from "@/components/ui/dialog";
import { formatOperatingShortTime, formatShortOperatingDate, getOperatingDateFromIso } from "@/lib/emr-domain/demo-date";
import { getSoapDocumentTextGroups } from "./chart-soap-document";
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
const soapFieldLabels = Object.fromEntries(soapFields) as Record<(typeof soapFields)[number][0], string>;

// A snapshot is the stored chart row. `block_document` holds the scopes of a
// version 2 document or the blocks of a version 1 document.
function getSnapshotContent(snapshot: Record<string, unknown>) {
  const stored = snapshot.block_document;
  const document = Array.isArray(stored)
    ? snapshot.block_document_schema_version === 2
      ? { schemaVersion: 2, scopes: stored }
      : { schemaVersion: 1, blocks: stored }
    : stored;
  const groups = getSoapDocumentTextGroups(document).map((group, index) => ({
    key: `document-${index}`,
    label: [group.systemLabel, group.kind ? soapFieldLabels[group.kind] : "자유 서술"]
      .filter(Boolean).join(" · "),
    text: group.text,
  }));
  if (groups.length > 0) return groups;
  // A chart saved before the block document keeps only the four text fields.
  return soapFields.flatMap(([field, label]) => {
    const value = snapshot[field];
    return typeof value === "string" && value.trim() ? [{ key: field, label, text: value }] : [];
  });
}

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
  const fields = getSnapshotContent(revision.snapshot);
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
          {fields.map(({ key, label, text }) => (
            <div key={key} className="rounded-lg border p-3">
              <h4 className="mb-2 text-xs text-muted-foreground">{label}</h4>
              <p className="whitespace-pre-wrap break-words">{text}</p>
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
