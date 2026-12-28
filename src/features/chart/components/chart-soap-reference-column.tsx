"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/clinical/button";
import { Separator } from "@/components/clinical/separator";
import { CdsActionsCopyIcon } from "@/components/cds-icons/actions-and-controls";
import { CdsFilesMoreHorizontalIcon } from "@/components/cds-icons/files-and-layout";
import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrMeasuredLoading } from "@/components/emr/measured-loading";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getSoapDocumentTextGroups } from "@/features/chart/chart-soap-document";
import { getVitalDefinitions, VitalDeltaIndicator, type VitalDefinition } from "@/features/chart/preconsultation-context-panel";
import { getFulfillmentOrderDisplayName, usePatientFulfillmentHistory } from "@/features/fulfillment/patient-history-aside";
import type { FulfillmentWorkItem, FulfillmentWorkItemStatus } from "@/features/fulfillment/server-fulfillment-work-item-core";
import { loadPersistedLabResult } from "@/features/lab-imaging/persisted-lab-result-client";
import { parsePersistedLabResult } from "@/features/lab-imaging/persisted-result-contract";
import type { PatientVitalMeasurement } from "@/features/patient-vitals/patient-vital-types";
import type { WorkspaceVitalSettingsSnapshot } from "@/features/patient-vitals/workspace-vital-settings";
import { formatCompactKoreanOperatingDateLabel, formatOperatingShortTime, formatShortOperatingDate, getCurrentOperatingDate, getOperatingDateFromIso } from "@/lib/emr-domain/demo-date";
import { getStatusLabel } from "@/lib/emr-domain/status-labels";
import type { LabResultRow, SoapNote } from "@/types/emr-domain";
import { ChartPanelIconButton, ChartWorkspacePanel } from "./chart-figma-workspace";

export const CHART_SOAP_REFERENCE_COLUMN_WIDTH_PX = 400;

export type ChartSoapReferenceTextGroup = { key: string; label: string; text: string };

/** A past chart of the same patient whose S/O has text. */
export type ChartSoapReferenceChart = {
  chartId: string;
  /** The time the chart is filed under. */
  clinicalAt: string;
  /** Shown beside the date in the date list, for example the first diagnosis. */
  detail?: string;
  encounterId: string;
  groups: ChartSoapReferenceTextGroup[];
};

const soapFields = [
  ["subjective", "S · 주관적"],
  ["objective", "O · 객관적"],
  ["assessment", "A · 평가"],
  ["plan", "P · 계획"],
] as const;
const soapFieldLabels = Object.fromEntries(soapFields) as Record<(typeof soapFields)[number][0], string>;

/** Reads a stored chart as labelled text, the way the revision history shows it. */
export function getChartSoapReferenceGroups(
  chart: Pick<SoapNote, "assessment" | "blockDocument" | "objective" | "plan" | "subjective">,
): ChartSoapReferenceTextGroup[] {
  const groups = getSoapDocumentTextGroups(chart.blockDocument).map((group, index) => ({
    key: `document-${index}`,
    label: [group.systemLabel, group.kind ? soapFieldLabels[group.kind] : "자유 서술"].filter(Boolean).join(" · "),
    text: group.text,
  }));
  if (groups.length > 0) return groups;
  // A chart saved before the block document keeps only the four text fields.
  return soapFields.flatMap(([field, label]) => {
    const value = chart[field]?.trim();
    return value ? [{ key: field, label, text: value }] : [];
  });
}

const edge = "first:!pl-3 last:!pr-3";
/** The header of a reference panel is 44px with a divider, like a panel toolbar. Its actions stay visible. */
const referencePanelClassName =
  "[&_[data-slot=chart-panel-actions]]:opacity-100 [&>div:first-child]:h-11 [&>div:first-child]:min-h-11 [&>div:first-child]:border-b [&>div:first-child]:border-[var(--emr-border-default)] [&>div:first-child]:py-0";
const panelIconButtonClassName =
  "size-7 rounded-lg text-[var(--clair-color-atomic-neutral-900)] hover:!text-[var(--clair-color-atomic-neutral-900)] aria-expanded:!text-[var(--clair-color-atomic-neutral-900)] [&_svg]:!size-4";
const labQueueTypes = ["lab"] as const;

const workItemStatusLabels: Record<FulfillmentWorkItemStatus, string> = {
  requested: "요청",
  in_progress: "진행중",
  paused: "일시중지",
  completed: "완료",
  cancelled: "취소",
  returned: "재요청",
};

function ReferenceDateSelect({ label, onValueChange, options, value }: {
  label: string;
  onValueChange: (value: string) => void;
  options: Array<{ date: string; detail?: string; value: string }>;
  value: string;
}) {
  const today = getCurrentOperatingDate();
  const dateByValue = new Map(options.map((option) => [option.value, option.date]));
  return (
    <Select value={value} onValueChange={(next) => { if (typeof next === "string") onValueChange(next); }}>
      <SelectTrigger size="sm" aria-label={label} className="bg-card">
        <SelectValue>
          {(current: string) => {
            const date = dateByValue.get(current);
            return date ? `${formatCompactKoreanOperatingDateLabel(date)}${date === today ? " · 오늘" : ""}` : "-";
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false} className="w-auto">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <span className="tabular-nums">{formatCompactKoreanOperatingDateLabel(option.date)}</span>
            {option.detail || option.date === today ? (
              <span className="text-[var(--emr-text-tertiary)]">
                {[option.date === today ? "오늘" : null, option.detail].filter(Boolean).join(" · ")}
              </span>
            ) : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Header actions of a reference panel: date list, divider, paste button, and a menu with the same actions in words. */
function ReferenceActions({ canPaste, goTo, name, onPaste, select, text }: {
  canPaste: boolean;
  goTo?: { label: string; onSelect: () => void };
  name: string;
  onPaste: (text: string) => boolean | void;
  select?: ReactNode;
  /** The text to paste or copy. Empty while there is nothing to take. */
  text: string;
}) {
  const pasteDisabled = !canPaste || !text;
  const lastPasteRef = useRef({ at: 0, text: "" });
  const paste = () => {
    // A double click pastes once.
    const now = Date.now();
    if (lastPasteRef.current.text === text && now - lastPasteRef.current.at < 600) return;
    lastPasteRef.current = { at: now, text };
    if (onPaste(text) === false) {
      toast.error(`${name} 내용을 S/O 본문에 붙여 넣지 못했습니다.`);
      return;
    }
    toast.success(`${name} 내용을 S/O 본문에 붙여 넣었습니다.`);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${name} 내용을 복사했습니다.`);
    } catch {
      toast.error(`${name} 내용을 복사하지 못했습니다.`);
    }
  };
  return (
    <>
      {select}
      {select ? <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" /> : null}
      <ChartPanelIconButton label={!canPaste ? "본문을 수정할 수 없어 붙여 넣을 수 없습니다" : !text ? "붙여 넣을 내용이 없습니다" : "본문에 붙여넣기"} iconSize="md" disabled={pasteDisabled} onClick={paste}>
        <CdsActionsCopyIcon />
      </ChartPanelIconButton>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-xs" className={panelIconButtonClassName} aria-label={`${name} 더보기`} />}>
          <CdsFilesMoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem className="cursor-pointer" disabled={pasteDisabled} onClick={paste}>S/O에 붙여넣기</DropdownMenuItem>
          <DropdownMenuItem className="cursor-pointer" disabled={!text} onClick={() => void copy()}>전체 복사하기</DropdownMenuItem>
          {goTo ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="cursor-pointer" onClick={goTo.onSelect}>{goTo.label}</DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** An empty or failed state inside a reference panel. `fill` centers it in a tall panel. */
function PanelEmpty({ fill, ...props }: { fill: boolean } & Pick<React.ComponentProps<typeof EmrEmptyState>, "description" | "kind" | "primaryAction" | "title">) {
  return (
    <div className={`flex items-center justify-center px-4 ${fill ? "h-full" : "py-6"}`}>
      <EmrEmptyState
        surface="widget"
        size={fill ? "md" : "sm"}
        icon={fill ? undefined : false}
        reserveActionSpace={false}
        className="max-w-[320px] [&_p]:[text-wrap:balance] [&_p]:[word-break:keep-all]"
        {...props}
      />
    </div>
  );
}

function RetryButton({ onClick }: { onClick: () => void }) {
  return <Button type="button" variant="outline" size="xs" className="bg-card" onClick={onClick}>다시 불러오기</Button>;
}

function PanelLoading({ label }: { label: string }) {
  return (
    <EmrMeasuredLoading label={label} className="px-3 py-3">
      <div className="grid gap-2">
        {["w-3/4", "w-full", "w-2/3"].map((width) => <div key={width} className={`h-4 rounded ${width}`}>가상 내용</div>)}
      </div>
    </EmrMeasuredLoading>
  );
}

type LabReadState = {
  key: string;
  rowsByWorkItemId: Record<string, LabResultRow[] | null>;
  status: "loading" | "ready" | "error" | "permission_denied";
};

/** Reads the saved result of each completed lab work item through the result sheet's own read path. */
function useLabResultRows(workspaceId: string, patientId: string, workItems: FulfillmentWorkItem[]) {
  const completed = useMemo(() => workItems.filter((item) => item.status === "completed"), [workItems]);
  const [reload, setReload] = useState(0);
  const key = `${workspaceId}:${completed.map((item) => `${item.id}:${item.rowRevision}`).join(",")}:${reload}`;
  const [state, setState] = useState<LabReadState>({ key: "", rowsByWorkItemId: {}, status: "loading" });
  useEffect(() => {
    if (completed.length === 0) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const replies = await Promise.all(completed.map((item) =>
          loadPersistedLabResult({ workspaceId, workItemId: item.id, orderId: item.orderId, encounterId: item.encounterId }, controller.signal)));
        if (controller.signal.aborted || replies.some((reply) => reply === null)) return;
        if (replies.some((reply) => reply?.status === "permission_denied")) {
          setState({ key, rowsByWorkItemId: {}, status: "permission_denied" });
          return;
        }
        if (replies.some((reply) => reply?.status === "error")) {
          setState({ key, rowsByWorkItemId: {}, status: "error" });
          return;
        }
        setState({
          key,
          status: "ready",
          rowsByWorkItemId: Object.fromEntries(completed.map((item, index) => {
            const reply = replies[index];
            const result = reply?.status === "ready"
              ? parsePersistedLabResult(reply.payload, { workspaceId, workItemId: item.id, orderId: item.orderId, encounterId: item.encounterId }, {
                  id: "", workspaceId, patientId, encounterId: item.encounterId, orderId: item.orderId,
                  resultName: getFulfillmentOrderDisplayName(item.sourceSnapshot) ?? "", status: "completed", rows: [],
                })
              : null;
            return [item.id, result?.rows ?? null];
          })),
        });
      } catch {
        if (!controller.signal.aborted) setState({ key, rowsByWorkItemId: {}, status: "error" });
      }
    })();
    return () => controller.abort();
  }, [completed, key, patientId, workspaceId]);
  if (completed.length === 0) return { retry: () => undefined, rowsByWorkItemId: {}, status: "ready" as const };
  return {
    retry: () => setReload((value) => value + 1),
    rowsByWorkItemId: state.key === key ? state.rowsByWorkItemId : {},
    status: state.key === key ? state.status : ("loading" as const),
  };
}

type VitalReadState = { key: string; measurements: PatientVitalMeasurement[]; status: "loading" | "ready" | "error" };

/** Reads the newest vital records of the patient: this visit's and the visit before. */
function useVitalComparison(workspaceId: string, encounterId: string, actorHeaders: Record<string, string> | undefined) {
  const [reload, setReload] = useState(0);
  const headerKey = JSON.stringify(Array.from(new Headers(actorHeaders).entries()).sort());
  const key = `${workspaceId}:${encounterId}:${headerKey}:${reload}`;
  const [state, setState] = useState<VitalReadState>({ key: "", measurements: [], status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/patient-vitals/history?encounterId=${encodeURIComponent(encounterId)}`, {
      cache: "no-store", headers: Object.fromEntries(JSON.parse(headerKey) as [string, string][]), signal: controller.signal,
    }).then(async (response) => {
      const body = await response.json() as { measurements?: PatientVitalMeasurement[]; ok?: boolean };
      if (controller.signal.aborted) return;
      if (!response.ok || !body.ok || !Array.isArray(body.measurements)) throw new Error("vital_history_unavailable");
      setState({ key, measurements: body.measurements, status: "ready" });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ key, measurements: [], status: "error" });
    });
    return () => controller.abort();
  }, [encounterId, headerKey, key, workspaceId]);
  const measurements = state.key === key ? state.measurements : [];
  return {
    current: measurements.find((measurement) => measurement.encounterId === encounterId),
    previous: measurements.find((measurement) => measurement.encounterId !== encounterId),
    retry: () => setReload((value) => value + 1),
    status: state.key === key ? state.status : ("loading" as const),
  };
}

/** A vital value for a table cell. A missing record or value reads "-", like the other tables of the column. */
function formatVitalCell(vital: VitalDefinition, measurement: PatientVitalMeasurement | undefined) {
  const value = measurement ? vital.format(measurement) : "—";
  return value === "—" ? "-" : value;
}

function getJudgmentClassName(judgment: LabResultRow["judgment"]) {
  if (judgment === "high" || judgment === "critical" || judgment === "abnormal") return "text-[var(--emr-status-danger-text)]";
  if (judgment === "low") return "text-[var(--emr-status-info-text)]";
  return "";
}

function formatLabValue(row: LabResultRow) {
  if (!row.value) return "-";
  const qualifier = row.qualifier === "less_than" ? "< " : row.qualifier === "greater_than" ? "> " : "";
  return `${qualifier}${row.value}${row.unit ? ` ${row.unit}` : ""}`;
}

/**
 * 크게 보기의 S/O 참고 기록 칸. Shows the patient's past S/O, lab results and vitals beside the editor,
 * read-only. Each panel can paste its text into the S/O body.
 */
export function ChartSoapReferenceColumn({
  actorHeaders,
  canPaste,
  charts,
  chartsStatus,
  encounterId,
  firstVisit,
  hidden = false,
  id,
  onOpenChart,
  onOpenLabResult,
  onPaste,
  onRetryCharts,
  patientId,
  vitalSettings,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  /** Whether the S/O body can take text now. */
  canPaste: boolean;
  charts: ChartSoapReferenceChart[];
  chartsStatus: "loading" | "ready" | "error";
  encounterId: string;
  /** The patient has no earlier visit. */
  firstVisit: boolean;
  hidden?: boolean;
  id: string;
  onOpenChart: (encounterId: string, chartId: string) => void;
  onOpenLabResult?: (target: { date?: string; orderId: string; workItemId: string }) => void;
  onPaste: (text: string) => boolean | void;
  onRetryCharts?: () => void;
  patientId: string;
  vitalSettings: WorkspaceVitalSettingsSnapshot;
  workspaceId: string;
}) {
  // 지난 차트 S/O
  const [selectedChartId, setSelectedChartId] = useState("");
  const chart = charts.find((item) => item.chartId === selectedChartId) ?? charts[0];
  const chartDate = chart ? getOperatingDateFromIso(chart.clinicalAt) : undefined;
  const chartDateCounts = new Map<string, number>();
  for (const item of charts) {
    const date = getOperatingDateFromIso(item.clinicalAt) ?? "";
    chartDateCounts.set(date, (chartDateCounts.get(date) ?? 0) + 1);
  }
  const chartOptions = charts.map((item) => {
    const date = getOperatingDateFromIso(item.clinicalAt) ?? "";
    return {
      value: item.chartId,
      date,
      // Two charts of one day are told apart by their time.
      detail: [(chartDateCounts.get(date) ?? 0) > 1 ? formatOperatingShortTime(item.clinicalAt) : null, item.detail].filter(Boolean).join(" · ") || undefined,
    };
  });
  const chartText = chart
    ? [`지난 차트 S/O · ${chartDate ? formatShortOperatingDate(chartDate) : "-"}`, ...chart.groups.map((group) => `${group.label}\n${group.text}`)].join("\n")
    : "";
  const chartFilled = chartsStatus === "ready" && Boolean(chart);

  // 검사 결과
  const labHistory = usePatientFulfillmentHistory(workspaceId, patientId, labQueueTypes);
  const labDates = useMemo(() => {
    const byDate = new Map<string, FulfillmentWorkItem[]>();
    for (const item of labHistory.workItems) {
      if (item.status === "cancelled") continue;
      const date = getOperatingDateFromIso(item.createdAt);
      if (!date) continue;
      byDate.set(date, [...(byDate.get(date) ?? []), item]);
    }
    return Array.from(byDate, ([date, items]) => ({
      date,
      items: items.sort((a, b) => (a.orderSortOrder ?? 0) - (b.orderSortOrder ?? 0) || a.createdAt.localeCompare(b.createdAt)),
    }))
      // Only a day with a result is offered. Work that is only requested or in progress stays in Plan/Order.
      .filter((day) => day.items.some((item) => item.status === "completed"))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [labHistory.workItems]);
  const [selectedLabDate, setSelectedLabDate] = useState("");
  const labDay = labDates.find((day) => day.date === selectedLabDate) ?? labDates[0];
  const labItems = useMemo(() => labDay?.items ?? [], [labDay]);
  const labResults = useLabResultRows(workspaceId, patientId, labItems);
  const labStatus = labHistory.status !== "ready" ? labHistory.status : labResults.status;
  const labGroups = labItems.map((item) => ({
    item,
    name: getFulfillmentOrderDisplayName(item.sourceSnapshot) ?? "검사",
    rows: item.status === "completed" ? labResults.rowsByWorkItemId[item.id] ?? null : null,
  }));
  const labResultLines = labGroups.flatMap((group) => (group.rows ?? []).map((row) => {
    const detail = [row.referenceRange ? `참고 범위 ${row.referenceRange}` : null, row.judgment === "not_judged" ? null : getStatusLabel("labJudgment", row.judgment)].filter(Boolean).join(", ");
    return `${row.analyteName}: ${formatLabValue(row)}${detail ? ` (${detail})` : ""}`;
  }));
  const labText = labDay && labStatus === "ready" && labResultLines.length > 0
    ? [`검사 결과 · ${formatShortOperatingDate(labDay.date)}`, ...labResultLines].join("\n")
    : "";
  const labFilled = labStatus === "ready" && Boolean(labDay);
  const retryLab = () => { if (labHistory.status === "ready") labResults.retry(); else labHistory.refresh(); };

  // 바이탈
  const vitals = useVitalComparison(workspaceId, encounterId, actorHeaders);
  const vitalDefinitions = useMemo(() => getVitalDefinitions(vitalSettings), [vitalSettings]);
  const vitalFilled = vitals.status === "ready" && Boolean(vitals.current || vitals.previous);
  const today = getCurrentOperatingDate();
  const currentVitalDate = vitals.current ? getOperatingDateFromIso(vitals.current.measuredAt) : undefined;
  const currentVitalLabel = vitals.current
    ? `${currentVitalDate === today ? "오늘" : currentVitalDate ? formatShortOperatingDate(currentVitalDate) : "-"} ${formatOperatingShortTime(vitals.current.measuredAt)}`
    : "이번 진료";
  const previousVitalDate = vitals.previous ? getOperatingDateFromIso(vitals.previous.measuredAt) : undefined;
  const previousVitalLabel = previousVitalDate ? formatShortOperatingDate(previousVitalDate) : "지난 기록";
  const vitalText = vitals.current
    ? [
        `바이탈 · ${currentVitalLabel}`,
        ...vitalDefinitions.flatMap((vital) => {
          const value = vital.format(vitals.current!);
          if (value === "—") return [];
          const before = vitals.previous ? vital.format(vitals.previous) : "—";
          return [`${vital.label}: ${value}${before === "—" ? "" : ` (${previousVitalLabel} ${before})`}`];
        }),
      ].join("\n")
    : "";

  // Empty panels share the height evenly; once a panel has content, 지난 차트 S/O takes the rest.
  const anyFilled = chartFilled || labFilled || vitalFilled;
  const fill = !anyFilled;

  return (
    <aside
      id={id}
      aria-label="참고 기록"
      data-slot="chart-soap-reference-column"
      // A short screen keeps 지난 차트 S/O at 280px or more and scrolls the whole column.
      className={hidden ? "hidden" : "grid min-h-0 gap-2 overflow-y-auto [scrollbar-width:none]"}
      style={{ gridTemplateRows: anyFilled ? "minmax(280px, 1fr) auto auto" : "repeat(3, minmax(0, 1fr))" }}
    >
      <ChartWorkspacePanel
        title="지난 차트 S/O"
        className={referencePanelClassName}
        actions={chartFilled && chart ? (
          <ReferenceActions
            name="지난 차트 S/O"
            canPaste={canPaste}
            text={chart.groups.length > 0 ? chartText : ""}
            onPaste={onPaste}
            goTo={{ label: "해당 차트로 이동하기", onSelect: () => onOpenChart(chart.encounterId, chart.chartId) }}
            select={<ReferenceDateSelect label="지난 차트 날짜" value={chart.chartId} options={chartOptions} onValueChange={setSelectedChartId} />}
          />
        ) : undefined}
      >
        {chartsStatus === "loading" ? <PanelLoading label="지난 차트를 불러오는 중입니다." />
          : chartsStatus === "error" ? (
            <PanelEmpty fill kind="read-error" title="지난 차트를 불러오지 못했습니다" description="본문은 계속 작성할 수 있습니다."
              primaryAction={onRetryCharts ? <RetryButton onClick={onRetryCharts} /> : undefined} />
          )
          : !chart ? (
            <PanelEmpty fill kind="no-data" title={firstVisit ? "지난 차트가 없습니다" : "지난 S/O 기록이 없습니다"}
              description={firstVisit ? "첫 방문 환자입니다. 다음 방문부터 지난 S/O를 여기서 볼 수 있습니다." : "지난 차트에 S/O가 기록되지 않았습니다."} />
          )
          : (
            <div className="h-full min-h-0 overflow-y-auto px-3 py-3 scroll-fade-y scroll-fade-8" tabIndex={0} aria-label="지난 차트 S/O 내용">
              <dl className="grid gap-3">
                {chart.groups.map((group) => (
                  <div key={group.key} className="grid gap-1">
                    <dt className="emr-text-metadata font-medium text-[var(--emr-text-tertiary)]">{group.label}</dt>
                    <dd className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--emr-text-primary)]">{group.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
      </ChartWorkspacePanel>

      <ChartWorkspacePanel
        title="검사 결과"
        className={referencePanelClassName}
        actions={labFilled && labDay ? (
          <ReferenceActions
            name="검사 결과"
            canPaste={canPaste}
            text={labText}
            onPaste={onPaste}
            goTo={onOpenLabResult && labItems[0] ? {
              label: "해당 결과지로 이동하기",
              onSelect: () => onOpenLabResult({ date: labDay.date, orderId: labItems[0].orderId, workItemId: labItems[0].id }),
            } : undefined}
            select={<ReferenceDateSelect label="검사일" value={labDay.date} options={labDates.map((day) => ({ value: day.date, date: day.date }))} onValueChange={setSelectedLabDate} />}
          />
        ) : undefined}
      >
        {labStatus === "loading" ? <PanelLoading label="검사 결과를 불러오는 중입니다." />
          : labStatus === "permission_denied" ? (
            <PanelEmpty fill={fill} kind="no-permission" title="검사 결과를 볼 권한이 없습니다" description="권한이 필요하면 병원 관리자에게 요청해 주세요." />
          )
          : labStatus === "error" ? (
            <PanelEmpty fill={fill} kind="read-error" title="검사 결과를 불러오지 못했습니다" description="잠시 후 다시 시도해 주세요." primaryAction={<RetryButton onClick={retryLab} />} />
          )
          : !labDay ? (
            <PanelEmpty fill={fill} kind="no-data" title="검사 결과가 없습니다" description="검사 오더의 결과가 나오면 여기에 표시됩니다." />
          )
          : (
            <div className="max-h-[320px] overflow-y-auto">
              <Table aria-label="검사 결과" density="compact" layout="fill">
                <TableHeader>
                  <TableRow>
                    <TableHead className={edge}>항목</TableHead>
                    <TableHead className={`${edge} text-right`}>결과</TableHead>
                    <TableHead className={`${edge} text-right`}>참고 범위</TableHead>
                    <TableHead className={`${edge} w-[76px]`}>상태</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {labGroups.map((group) => (
                    <Fragment key={group.item.id}>
                      {group.rows && labGroups.length > 1 ? (
                        <TableRow>
                          <TableCell colSpan={4} className={`${edge} bg-[var(--emr-surface-muted)] font-medium text-[var(--emr-text-secondary)]`}>{group.name}</TableCell>
                        </TableRow>
                      ) : null}
                      {group.rows ? group.rows.map((row) => (
                        <TableRow key={`${group.item.id}-${row.id}`}>
                          <TableCell className={`${edge} text-[var(--emr-text-secondary)]`}>{row.analyteName}</TableCell>
                          <TableCell className={`${edge} text-right font-medium tabular-nums ${getJudgmentClassName(row.judgment)}`}>{formatLabValue(row)}</TableCell>
                          <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>{row.referenceRange || "-"}</TableCell>
                          <TableCell className={edge}>
                            <span className={`emr-text-metadata ${getJudgmentClassName(row.judgment) ? `font-medium ${getJudgmentClassName(row.judgment)}` : "text-[var(--emr-text-tertiary)]"}`}>
                              {row.judgment === "not_judged" ? "-" : getStatusLabel("labJudgment", row.judgment)}
                            </span>
                          </TableCell>
                        </TableRow>
                      )) : (
                        // No shown result yet: the order itself, with where its work stands.
                        <TableRow>
                          <TableCell className={`${edge} text-[var(--emr-text-secondary)]`}>{group.name}</TableCell>
                          <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>-</TableCell>
                          <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>-</TableCell>
                          <TableCell className={edge}><EmrStatusBadge label={workItemStatusLabels[group.item.status]} marker="none" /></TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
      </ChartWorkspacePanel>

      <ChartWorkspacePanel
        title="바이탈"
        className={referencePanelClassName}
        actions={vitalFilled ? <ReferenceActions name="바이탈" canPaste={canPaste} text={vitalText} onPaste={onPaste} /> : undefined}
      >
        {vitals.status === "loading" ? <PanelLoading label="바이탈을 불러오는 중입니다." />
          : vitals.status === "error" ? (
            <PanelEmpty fill={fill} kind="read-error" title="바이탈을 불러오지 못했습니다" description="잠시 후 다시 시도해 주세요." primaryAction={<RetryButton onClick={vitals.retry} />} />
          )
          : !vitals.current && !vitals.previous ? (
            <PanelEmpty fill={fill} kind="no-data" title="바이탈 기록이 없습니다" description="바이탈을 측정하면 여기에 표시됩니다." />
          )
          : (
            <Table aria-label="바이탈 비교" density="compact" layout="fill">
              <TableHeader>
                <TableRow>
                  <TableHead className={edge}>항목</TableHead>
                  <TableHead className={`${edge} text-right`}>{currentVitalLabel}</TableHead>
                  <TableHead className={`${edge} text-right`}>{previousVitalLabel}</TableHead>
                  <TableHead className={`${edge} w-[88px] text-right`}>변화</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vitalDefinitions.map((vital) => {
                  const delta = vitals.current && vitals.previous ? vital.delta(vitals.current, vitals.previous) : null;
                  return (
                    <TableRow key={vital.key}>
                      <TableCell className={`${edge} text-[var(--emr-text-secondary)]`}>{vital.label}</TableCell>
                      <TableCell className={`${edge} text-right font-medium tabular-nums`}>{formatVitalCell(vital, vitals.current)}</TableCell>
                      <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-secondary)]`}>{formatVitalCell(vital, vitals.previous)}</TableCell>
                      <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>
                        {delta ? <span className="inline-flex justify-end"><VitalDeltaIndicator delta={delta} /></span> : "-"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
      </ChartWorkspacePanel>
    </aside>
  );
}
