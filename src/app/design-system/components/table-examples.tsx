"use client";

import { useMemo, useState } from "react";
import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";

import { CdsActionsFilterIcon, CdsActionsSearchIcon } from "@/components/cds-icons/actions-and-controls";
import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrDataTable, type EmrDataTableRowState } from "@/components/emr/emr-data-table";
import { EmrSidePanelCollapsibleGroup } from "@/components/emr/side-panel-collapsible-group";
import { EmrSidePanelMiniCalendar } from "@/components/emr/side-panel-mini-calendar";
import { EmrSidePanelStateIcon, type EmrSidePanelStateIconState } from "@/components/emr/side-panel-state-icon";
import {
  EmrDateNavigator,
  EmrListGroup,
  EmrListHeader,
  EmrListHeaderIconButton,
  EmrListItem,
  EmrSubpanel,
  EmrSubpanelBody,
  EmrSubpanelTitle,
} from "@/components/emr/subpanel";
import { EmrTableCheckbox } from "@/components/emr/table-checkbox";
import { EmrTableFilterBuilder } from "@/components/emr/table-filter-builder";
import {
  createInitialEmrTableFilterBuilderModel,
  filterRowsByEmrTableFilterBuilder,
  getEmrTableFilterBuilderActiveCount,
  updateEmrTableFilterBuilderRuleField,
  updateEmrTableFilterBuilderRuleValue,
  type EmrTableFilterBuilderField,
  type EmrTableFilterBuilderModel,
} from "@/components/emr/table-filter-builder-model";
import { EmrTableFilterTrigger } from "@/components/emr/table-filter-trigger";
import {
  EmrTableCellText,
  EmrTableFeedbackSurface,
  EmrTableHeaderCell,
  EmrTableSelectionCell,
  EmrTableSelectionHeaderCell,
} from "@/components/emr/table-primitives";
import { EmrTableWorkspaceHeader } from "@/components/emr/table-workspace-header";
import { EmrTaskQueueCard, type EmrTaskQueueCardItem } from "@/components/emr/task-queue-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/clinical/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { addDaysToIsoDate } from "@/lib/emr-domain/demo-date";

// Examples for the side panel list and table components of the gallery.
// Every name and record is synthetic.

const frameClassName =
  "overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]";

const today = "2026-12-02";

const groupCards: Array<EmrTaskQueueCardItem & { id: string }> = [
  {
    id: "group-coco",
    actionAriaLabel: "코코 업무 메뉴",
    assigneeName: "최유나",
    eventActorName: "오지훈",
    eventTime: "10:05",
    guardianName: "이지은",
    patientName: "코코",
    receptionType: "외래",
    secondLineBadgeLabel: "조제",
    secondLineText: "피부 연고 · 용량 확인",
  },
  {
    id: "group-kong",
    actionAriaLabel: "콩이 업무 메뉴",
    assigneeName: "최유나",
    eventActorName: "윤태오",
    eventTime: "10:20",
    guardianName: "한가연",
    patientName: "콩이",
    receptionType: "예약",
    secondLineBadgeLabel: "조제",
    secondLineText: "경구약 3종 · 5일분",
  },
];

export function SidePanelCollapsibleGroupExample() {
  const [collapsed, setCollapsed] = useState<string[]>(["done"]);
  const [selected, setSelected] = useState("group-coco");

  function toggle(id: string) {
    setCollapsed((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  }

  return (
    <div className="flex w-[288px] flex-col gap-2 rounded-[var(--emr-radius-panel)] bg-[var(--emr-surface-sidepanel)] p-3">
      <EmrSidePanelCollapsibleGroup
        label="진행"
        count={groupCards.length}
        countVariant="badge"
        indicatorVisible={false}
        stateIconState="in-progress"
        collapsed={collapsed.includes("progress")}
        onToggle={() => toggle("progress")}
      >
        {groupCards.map(({ id, ...item }) => (
          <EmrTaskQueueCard key={id} item={item} selected={selected === id} onSelect={() => setSelected(id)} />
        ))}
      </EmrSidePanelCollapsibleGroup>
      <EmrSidePanelCollapsibleGroup
        label="완료"
        count={4}
        countVariant="badge"
        indicatorVisible={false}
        stateIconState="done"
        collapsed={collapsed.includes("done")}
        onToggle={() => toggle("done")}
      >
        <p className="px-2 py-3 text-sm text-muted-foreground">완료한 업무 4건이 있습니다.</p>
      </EmrSidePanelCollapsibleGroup>
    </div>
  );
}

export function SidePanelMiniCalendarExample() {
  const [selectedDate, setSelectedDate] = useState("2026-12-09");
  const [previousDate, setPreviousDate] = useState<string | undefined>(today);

  return (
    <div className="w-[288px] rounded-[var(--emr-radius-panel)] bg-[var(--emr-surface-sidepanel)]">
      <EmrSidePanelMiniCalendar
        selectedDate={selectedDate}
        todayDate={today}
        previousDate={previousDate}
        onDateSelect={(nextDate) => {
          if (nextDate === selectedDate) return;

          setPreviousDate(selectedDate);
          setSelectedDate(nextDate);
        }}
        onReturnToPreviousDate={() => {
          if (!previousDate) return;

          setSelectedDate(previousDate);
          setPreviousDate(undefined);
        }}
      />
    </div>
  );
}

const stateLabels: Record<EmrSidePanelStateIconState, string> = {
  request: "요청",
  "to-do": "대기",
  "in-progress": "진행",
  hold: "일시중지",
  rework: "재작업",
  done: "완료",
  stop: "중지",
  cancel: "취소",
};

export function SidePanelStateIconExample() {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-3">
      {(Object.keys(stateLabels) as EmrSidePanelStateIconState[]).map((state) => (
        <li key={state} className="flex items-center gap-2 text-sm font-medium">
          <EmrSidePanelStateIcon aria-hidden="true" state={state} />
          {stateLabels[state]}
        </li>
      ))}
    </ul>
  );
}

const receptionRows = [
  { id: "kong", title: "콩이", subtitle: "한가연 · 재진", meta: "예약 · 10:20", badge: "대기중" },
  { id: "coco", title: "코코", subtitle: "이지은 · 피부 가려움", meta: "외래 · 10:05", badge: "진료중" },
  { id: "haru", title: "하루", subtitle: "정민재 · 예방 접종", meta: "예약 · 10:40", badge: "대기중" },
];

export function SubpanelExample() {
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState("coco");
  const [groupCollapsed, setGroupCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [waitingOnly, setWaitingOnly] = useState(false);

  const visible = receptionRows.filter(
    (row) => (!waitingOnly || row.badge === "대기중") && `${row.title} ${row.subtitle}`.includes(query)
  );

  return (
    <div className={`h-[360px] w-[288px] ${frameClassName}`}>
      <EmrSubpanel>
        <EmrSubpanelTitle title="접수" />
        <EmrDateNavigator
          dateLabel="26.12.02 (수)"
          selectedDate={date}
          todayDate={today}
          todayLabel={date === today ? "오늘" : undefined}
          onDateChange={setDate}
          onPrevious={() => setDate((value) => addDaysToIsoDate(value, -1))}
          onNext={() => setDate((value) => addDaysToIsoDate(value, 1))}
        />
        <EmrListHeader
          label="접수 목록"
          count={visible.length}
          search={{
            active: searchOpen,
            query,
            resultCount: visible.length,
            inputLabel: "접수 목록 검색",
            onQueryChange: setQuery,
            onClose: () => {
              setSearchOpen(false);
              setQuery("");
            },
          }}
          headerActions={
            <>
              <EmrListHeaderIconButton ariaLabel="접수 검색" onClick={() => setSearchOpen(true)}>
                <CdsActionsSearchIcon className="size-4" aria-hidden="true" />
              </EmrListHeaderIconButton>
              <EmrListHeaderIconButton
                ariaLabel="대기중만 보기"
                aria-pressed={waitingOnly}
                onClick={() => setWaitingOnly((value) => !value)}
              >
                <CdsActionsFilterIcon className="size-4" aria-hidden="true" />
              </EmrListHeaderIconButton>
            </>
          }
        />
        <EmrSubpanelBody>
          <EmrListGroup
            label="오전"
            count={visible.length}
            collapsed={groupCollapsed}
            onToggle={() => setGroupCollapsed((current) => !current)}
          >
            {visible.map((row) => (
              <EmrListItem
                key={row.id}
                title={row.title}
                subtitle={row.subtitle}
                meta={row.meta}
                itemBadge={<Badge variant="secondary">{row.badge}</Badge>}
                selected={selected === row.id}
                onSelect={() => setSelected(row.id)}
                variant="outline"
              />
            ))}
          </EmrListGroup>
        </EmrSubpanelBody>
      </EmrSubpanel>
    </div>
  );
}

const prescriptionRows = [
  { id: "amoxicillin", name: "아목시실린 50mg", usage: "하루 2회 · 5일" },
  { id: "prednisolone", name: "프레드니솔론 5mg", usage: "하루 1회 · 3일" },
  { id: "famotidine", name: "파모티딘 10mg", usage: "하루 2회 · 5일" },
];

function useRowSelection(initial: string[]) {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set(initial));

  function toggleRow(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll(ids: string[], checked: boolean) {
    setSelectedIds(checked ? new Set(ids) : new Set());
  }

  return { selectedIds, toggleRow, toggleAll };
}

export function TableCheckboxExample() {
  const { selectedIds, toggleRow, toggleAll } = useRowSelection(["amoxicillin"]);
  const allSelected = selectedIds.size === prescriptionRows.length;

  return (
    <div className="flex w-full flex-col gap-3">
      <div className={frameClassName}>
        <Table density="standard" layout="fill">
          <TableHeader>
            <TableRow>
              <EmrTableSelectionHeaderCell>
                <EmrTableCheckbox
                  aria-label="처방 전체 선택"
                  checked={allSelected}
                  indeterminate={selectedIds.size > 0 && !allSelected}
                  onCheckedChange={(checked) =>
                    toggleAll(
                      prescriptionRows.map((row) => row.id),
                      checked
                    )
                  }
                />
              </EmrTableSelectionHeaderCell>
              <EmrTableHeaderCell>처방 항목</EmrTableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {prescriptionRows.map((row) => (
              <TableRow key={row.id} data-state={selectedIds.has(row.id) ? "selected" : undefined}>
                <EmrTableSelectionCell>
                  <EmrTableCheckbox
                    aria-label={`${row.name} 선택`}
                    checked={selectedIds.has(row.id)}
                    onCheckedChange={() => toggleRow(row.id)}
                  />
                </EmrTableSelectionCell>
                <TableCell>
                  <EmrTableCellText>{row.name}</EmrTableCellText>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-center gap-4">
        <EmrTableCheckbox aria-label="주진단" checked checkedTone="brand" />
        <EmrTableCheckbox aria-label="선택한 행" checked disabled />
        <EmrTableCheckbox aria-label="선택하지 않은 행" disabled />
      </div>
    </div>
  );
}

type WorkRow = { id: string; label: string; owner: string; status: string };

const workFilterFields: Array<EmrTableFilterBuilderField<WorkRow>> = [
  {
    id: "status",
    label: "상태",
    getValue: (row) => row.status,
    options: [
      { label: "대기", value: "waiting" },
      { label: "진행", value: "active" },
      { label: "완료", value: "done" },
    ],
    valuePlaceholder: "상태 선택",
  },
  { id: "owner", label: "담당", getValue: (row) => row.owner, valueKind: "text", valuePlaceholder: "담당 입력" },
];

const workRows: WorkRow[] = [
  { id: "waiting", label: "콩이 · 경구약 3종", owner: "최유나", status: "waiting" },
  { id: "active", label: "코코 · 피부 연고", owner: "최유나", status: "active" },
  { id: "done", label: "하루 · 수액 처치", owner: "오지훈", status: "done" },
];

function createWorkFilterModel(id: string): EmrTableFilterBuilderModel {
  const initial = createInitialEmrTableFilterBuilderModel(id);
  const group = initial.groups[0];
  const rule = group.rules[0];
  const withField = updateEmrTableFilterBuilderRuleField(initial, group.id, rule.id, "status", workFilterFields);

  return updateEmrTableFilterBuilderRuleValue(withField, group.id, rule.id, "active", workFilterFields);
}

function WorkFilterResult({ model }: { model: EmrTableFilterBuilderModel }) {
  const rows = filterRowsByEmrTableFilterBuilder(workRows, model, workFilterFields);

  return (
    <ul className="flex flex-col text-sm">
      {rows.map((row) => (
        <li key={row.id} className="flex h-8 items-center justify-between gap-3">
          <span>{row.label}</span>
          <span className="text-muted-foreground">{row.owner}</span>
        </li>
      ))}
    </ul>
  );
}

export function TableFilterBuilderExample() {
  const [model, setModel] = useState(() => createWorkFilterModel("gallery-filter-builder"));

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="rounded-xl border border-border bg-popover shadow-md">
        <EmrTableFilterBuilder fields={workFilterFields} model={model} onModelChange={setModel} />
      </div>
      <div className={`${frameClassName} px-4 py-2`}>
        <WorkFilterResult model={model} />
      </div>
    </div>
  );
}

export function TableFilterTriggerExample() {
  const [model, setModel] = useState(() => createWorkFilterModel("gallery-filter-trigger"));
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <EmrTableFilterTrigger activeCount={getEmrTableFilterBuilderActiveCount(model, workFilterFields)} />
          }
        />
        <PopoverContent
          align="start"
          className="w-[min(640px,calc(100vw-32px))] gap-0 overflow-visible p-0"
          initialFocus={false}
        >
          <EmrTableFilterBuilder
            fields={workFilterFields}
            model={model}
            onModelChange={setModel}
            onClose={() => setOpen(false)}
          />
        </PopoverContent>
      </Popover>
      <EmrTableFilterTrigger activeCount={0} />
      <EmrTableFilterTrigger iconOnly activeCount={2} />
      <EmrTableFilterTrigger activeCount={3} disabled />
    </div>
  );
}

const visitRows = [
  { id: "kong", patient: "콩이", purpose: "피부 가려움이 심해져 다시 방문했습니다.", date: "2026-12-02" },
  { id: "coco", patient: "코코", purpose: "예방 접종", date: "2026-11-18" },
  { id: "haru", patient: "하루", purpose: "건강 검진", date: "2026-10-27" },
];

export function TablePrimitivesExample() {
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const rows = [...visitRows].sort((a, b) =>
    direction === "asc" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
  );

  return (
    <div className="flex w-full flex-col gap-3">
      <div className={frameClassName}>
        <Table density="standard" layout="fill">
          <TableHeader>
            <TableRow>
              <EmrTableHeaderCell identity>환자</EmrTableHeaderCell>
              <EmrTableHeaderCell>방문 목적</EmrTableHeaderCell>
              <EmrTableHeaderCell
                align="right"
                interaction="sortable"
                sortDirection={direction}
                sortLabel="방문일 정렬"
                onSort={() => setDirection((value) => (value === "asc" ? "desc" : "asc"))}
              >
                방문일
              </EmrTableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <EmrTableCellText className="font-semibold">{row.patient}</EmrTableCellText>
                </TableCell>
                <TableCell className="max-w-40">
                  <EmrTableCellText mode="one-line" tooltipOnOverflow fullText={row.purpose}>
                    {row.purpose}
                  </EmrTableCellText>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <EmrTableCellText>{row.date}</EmrTableCellText>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className={`flex ${frameClassName}`}>
        <EmrTableFeedbackSurface className="min-h-40">
          <EmrEmptyState
            kind="no-search-results"
            size="md"
            surface="table"
            title="검색 결과가 없습니다"
            description="검색어를 바꾸면 다시 찾을 수 있습니다."
          />
        </EmrTableFeedbackSurface>
      </div>
    </div>
  );
}

export function TableWorkspaceHeaderExample() {
  const [query, setQuery] = useState("");
  const [model, setModel] = useState(() => createWorkFilterModel("gallery-workspace-header"));
  const [open, setOpen] = useState(false);

  return (
    <div className={`w-full ${frameClassName}`}>
      <EmrTableWorkspaceHeader
        className="px-4"
        title="주문 세트"
        count={12}
        searchValue={query}
        onSearchChange={setQuery}
        searchAriaLabel="주문 세트 검색"
        searchClearAriaLabel="주문 세트 검색어 지우기"
        searchPlaceholder="주문 세트 검색"
        tableControls={
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              render={
                <EmrTableFilterTrigger activeCount={getEmrTableFilterBuilderActiveCount(model, workFilterFields)} />
              }
            />
            <PopoverContent
              align="end"
              className="w-[min(640px,calc(100vw-32px))] gap-0 overflow-visible p-0"
              initialFocus={false}
            >
              <EmrTableFilterBuilder
                fields={workFilterFields}
                model={model}
                onModelChange={setModel}
                onClose={() => setOpen(false)}
              />
            </PopoverContent>
          </Popover>
        }
        primaryAction={
          <Button type="button" size="sm">
            주문 세트 추가
          </Button>
        }
      />
    </div>
  );
}

type OrderSetRow = {
  id: string;
  name: string;
  owner: string;
  status: string;
  amount: number;
  note: string;
  rowState: EmrDataTableRowState;
};

const orderSetRows: OrderSetRow[] = [
  {
    id: "urinalysis",
    name: "요검사",
    owner: "진료팀",
    status: "사용",
    amount: 30000,
    note: "스틱 검사와 현미경 검사를 함께 진행합니다.",
    rowState: "normal",
  },
  {
    id: "cbc",
    name: "CBC 검사",
    owner: "검사팀",
    status: "사용",
    amount: 45000,
    note: "채혈 후 30분 안에 결과가 들어옵니다.",
    rowState: "confirmed",
  },
  {
    id: "dental",
    name: "스케일링 세트",
    owner: "처치팀",
    status: "작성 중",
    amount: 180000,
    note: "마취 전 검사 항목을 아직 정하지 않았습니다.",
    rowState: "draft",
  },
  {
    id: "fluid",
    name: "수액 처치 세트",
    owner: "처치팀",
    status: "중지",
    amount: 52000,
    note: "수액 단가를 다시 확인해야 합니다.",
    rowState: "error",
  },
];

function SelectionControl({
  ariaLabel,
  checked,
  indeterminate,
  onCheckedChange,
}: {
  ariaLabel: string;
  checked: boolean;
  indeterminate?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <span
      data-row-interactive="true"
      className="inline-flex size-6 items-center justify-center"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <EmrTableCheckbox
        aria-label={ariaLabel}
        checked={checked}
        indeterminate={indeterminate}
        onCheckedChange={onCheckedChange}
      />
    </span>
  );
}

/** `compact` leaves out the memo column so the card preview stays readable. */
export function DataTableExample({ compact = false }: { compact?: boolean }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({ cbc: true });

  const columns = useMemo<Array<ColumnDef<OrderSetRow, unknown>>>(
    () => [
      {
        id: "select",
        enableHiding: false,
        enableSorting: false,
        meta: { label: "주문 세트 전체 선택", role: "selection" },
        size: 44,
        header: ({ table }) => (
          <SelectionControl
            ariaLabel="주문 세트 전체 선택"
            checked={table.getIsAllRowsSelected()}
            indeterminate={table.getIsSomeRowsSelected()}
            onCheckedChange={(checked) => table.toggleAllRowsSelected(checked)}
          />
        ),
        cell: ({ row }) => (
          <SelectionControl
            ariaLabel={`${row.original.name} 선택`}
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => row.toggleSelected(checked)}
          />
        ),
      },
      {
        accessorKey: "name",
        id: "name",
        enableSorting: true,
        meta: { identity: true, label: "이름", resize: "none", role: "data", textMode: "one-line" },
        size: 180,
      },
      {
        accessorKey: "owner",
        id: "owner",
        enableSorting: true,
        meta: { label: "담당", resize: "none", role: "data", textMode: "one-line" },
        size: 120,
      },
      {
        accessorKey: "status",
        id: "status",
        enableSorting: false,
        meta: { label: "상태", resize: "none", role: "data", textMode: "one-line" },
        size: 100,
      },
      {
        accessorKey: "amount",
        id: "amount",
        enableSorting: true,
        meta: { align: "right", label: "금액", resize: "none", role: "data", textMode: "one-line" },
        size: 120,
        cell: ({ row }) => `${row.original.amount.toLocaleString("ko-KR")}원`,
      },
      ...(compact
        ? []
        : [
            {
              accessorKey: "note",
              id: "note",
              enableSorting: false,
              meta: { grow: true, label: "메모", resize: "none", role: "data", textMode: "one-line" },
              size: 260,
            } satisfies ColumnDef<OrderSetRow, unknown>,
          ]),
    ],
    [compact]
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    columns,
    data: orderSetRows,
    enableRowSelection: true,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    getSortedRowModel: getSortedRowModel(),
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    state: { rowSelection, sorting },
  });

  return (
    <div className={`flex h-[220px] w-full min-w-0 flex-col ${frameClassName}`}>
      <EmrDataTable
        aria-label="주문 세트"
        table={table}
        viewportMode="fill"
        getRowState={(row) => row.original.rowState}
      />
    </div>
  );
}
