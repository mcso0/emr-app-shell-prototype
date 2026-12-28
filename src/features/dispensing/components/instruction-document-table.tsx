"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnSizingState,
  type Row,
  type Updater,
} from "@tanstack/react-table";
import { CdsAlertsInfoIcon } from "@/components/cds-icons/alerts-and-status";
import { CdsActionsCheckIcon } from "@/components/cds-icons/actions-and-controls";
import { CdsFilesMoreHorizontalIcon } from "@/components/cds-icons/files-and-layout";
import { CdsNavigationArrowDropDownIcon } from "@/components/cds-icons/navigation";
import { CdsUtilitiesHistoryIcon, CdsUtilitiesSortIcon } from "@/components/cds-icons/utilities-and-misc";
import { Button } from "@/components/clinical/button";
import { Separator } from "@/components/clinical/separator";
import { StateIcon, type StateIconState } from "@/components/clinical/state-icon";
import { EmrStatusGroupTitle } from "@/components/emr/status-group-title";
import { EmrDataTable } from "@/components/emr/emr-data-table";
import { EmrOrderGroupSection } from "@/components/emr/order-group-section";
import { usePagePortalVisibility } from "@/components/emr/page-loading-boundary";
import type { EmrTableDensity } from "@/components/emr/table-density";
import { EmrTableDensitySelector } from "@/components/emr/table-density-selector";
import { EmrTableFilterTrigger } from "@/components/emr/table-filter-trigger";
import { EmrTableCellText, EmrTableEmptyValue } from "@/components/emr/table-primitives";
import {
  EmrTableViewChoiceMenu,
  emrTableHeaderDensityClassName,
  emrTableHeaderToolClassName,
} from "@/components/emr/table-view-controls";
import { EmrAssigneeCell, EmrAssigneeIdentity, type EmrAssigneeOption } from "@/components/emr/assignee-picker";
import { formatOrderQuantity, orderFieldLabels } from "@/lib/clinical/order-display-format";
import { orderNavigationHighlightStyle } from "@/lib/clinical/order-navigation-highlight";
import { formatQuantityChange, formatQuantityDifference, getQuantityDifference } from "@/features/fulfillment/order-change-summary";
import { ORDER_CHANGE_HIGHLIGHT_ATTRIBUTE, useOrderChangeRevealResponse, type OrderChangeRevealRequest } from "@/features/fulfillment/use-order-change-reveal";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  diffInstructionNote,
  formatInstructionValue,
  type InstructionViewAction as Action,
  type InstructionViewEvent as FlowEvent,
  type InstructionViewItem as Item,
  type InstructionViewOrder as Order,
} from "../instruction-view-model";

/** Row disclosure shared by the instruction and prework tables: the same chevron as the lab result rows. */
export function InstructionRowDisclosure({ name, expanded, onToggle, controls }: {
  name: string;
  expanded: boolean;
  onToggle: () => void;
  controls?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      className="ml-1 bg-transparent text-[var(--emr-text-primary)] aria-expanded:bg-transparent"
      data-row-interactive="true"
      aria-label={name + (expanded ? " 지시 접기" : " 지시 펼치기")}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onToggle}
    >
      {/* Filled caret at the original document's 8×5px: ▼ closed, ▲ open. */}
      <CdsNavigationArrowDropDownIcon className={cn("size-6 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
    </Button>
  );
}

/** The note under an expanded row. Only information the table row does not already show belongs here. */
export function InstructionRowNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-md bg-[var(--emr-surface-muted)] p-3 text-[13px] font-medium leading-[18px] text-[var(--emr-text-primary)]">
      <CdsAlertsInfoIcon className="mt-0.5 size-3 shrink-0 text-[var(--emr-text-tertiary)]" aria-hidden="true" />
      <div className="min-w-0 flex-1 whitespace-normal [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

/** Full-width row that holds an {@link InstructionRowNote} below its item row. */
export function InstructionNoteRow({ id, colSpan, hidden, highlighted, children }: {
  id?: string;
  colSpan: number;
  hidden?: boolean;
  /** Highlighted with its item row by "수정된 오더 보기". */
  highlighted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <TableRow id={id} hidden={hidden} data-instruction-note-row="" style={highlighted ? orderNavigationHighlightStyle : undefined} className="border-0 bg-[var(--emr-table-data-row-surface)] hover:bg-[var(--emr-table-data-row-surface)] [--emr-table-row-interaction-surface:transparent]! [&[hidden]]:hidden">
      <TableCell colSpan={colSpan} className="whitespace-normal px-7 pb-2.5 pt-0">
        {children}
      </TableCell>
    </TableRow>
  );
}

/** Focuses and centres the row a link points at, once the page is visible. */
export function useInstructionRowFocus(rootRef: React.RefObject<HTMLElement | null>, focusedItemId?: string) {
  const { hidden } = usePagePortalVisibility();
  useEffect(() => {
    if (!focusedItemId || hidden) return;
    const frame = requestAnimationFrame(() => {
      const row = rootRef.current?.querySelector<HTMLElement>(`tr[data-item="${CSS.escape(focusedItemId)}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusedItemId, hidden, rootRef]);
}

/** Row props that make a linked row focusable and outline it, and highlight a revealed change. */
export function getInstructionRowProps(itemId: string, focusedItemId?: string, highlighted?: boolean) {
  const focused = itemId === focusedItemId;
  return {
    "data-item": itemId,
    "data-instruction-target": focused || undefined,
    [ORDER_CHANGE_HIGHLIGHT_ATTRIBUTE]: highlighted ? "" : undefined,
    style: highlighted ? orderNavigationHighlightStyle : undefined,
    tabIndex: focused ? -1 : undefined,
    className: cn(
      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--emr-state-focus-ring)]",
      // Rows keep their surface on hover and focus, as the original instruction document did.
      // The shared table paints that state through this variable, so it is cleared here.
      "[--emr-table-row-interaction-surface:transparent]!",
      // An open note belongs to its row: the cell rule goes under the note, not between them.
      "[&:has(+tr[data-instruction-note-row]:not([hidden]))>td]:border-b-0!",
    ),
  } as Omit<React.ComponentProps<typeof TableRow>, "children">;
}

/** Tracks an element's content width so a table can fit its columns without a scrollbar. */
export function useElementWidth(ref: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.floor(element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/**
 * Fits columns to the available width: shrinks them toward their minimum in proportion when the
 * table is narrower, and gives any spare width to `growId` when it is wider.
 */
export function fitColumnSizing(
  columns: { id: string; size: number; minSize: number }[],
  availableWidth: number,
  fixed: ColumnSizingState = {},
  growId?: string,
): ColumnSizingState {
  const fixedWidth = columns.reduce((total, column) => total + (fixed[column.id] ?? 0), 0);
  const flexible = columns.filter((column) => fixed[column.id] === undefined);
  const preferred = flexible.reduce((total, column) => total + column.size, 0);
  const minimum = flexible.reduce((total, column) => total + column.minSize, 0);
  const room = availableWidth - fixedWidth;
  if (!availableWidth) return { ...fixed };
  if (room >= preferred) {
    const grow = flexible.find((column) => column.id === growId);
    return grow ? { ...fixed, [grow.id]: grow.size + Math.floor(room - preferred) } : { ...fixed };
  }
  const ratio = preferred === minimum ? 0 : Math.max(0, (room - minimum) / (preferred - minimum));
  return {
    ...Object.fromEntries(flexible.map((column) => [
      column.id,
      Math.floor(column.minSize + (column.size - column.minSize) * ratio),
    ])),
    ...fixed,
  };
}

const orderGroupLabels = {
  added: "새로 추가",
  modified: "수정됨",
  existing: "대기",
  completed: "완료",
  cancelled: "취소됨",
};
/** Groups that split a card into status subheadings: a change since the request, or a completed row. */
const sectionGroups = new Set<OrderGroup>(["added", "modified", "cancelled", "completed"]);
type OrderGroup = keyof typeof orderGroupLabels;

function getOrderGroup(item: Item): OrderGroup {
  if (item.status === "returned") return "cancelled";
  if (item.status === "completed" || item.status === "cancelled") return item.status;
  return item.change;
}

type InstructionFilter = "all" | OrderGroup;

/** Order group markers are the shared state icons, the same ones the queue and the chart use. */
const orderGroupState: Record<OrderGroup, StateIconState> = {
  added: "request",
  modified: "rework",
  existing: "to-do",
  completed: "done",
  cancelled: "cancel",
};

function OrderGroupMarker({ group }: { group: OrderGroup }) {
  return <StateIcon state={orderGroupState[group]} />;
}

const sortLabels = {
  default: "처방순",
  pending: "작업 안 한 것 먼저",
  ascending: "오더명 오름차순",
  descending: "오더명 내림차순",
};
type InstructionSort = keyof typeof sortLabels;

const itemNameCollator = new Intl.Collator("ko", { numeric: true });

function matchesFilter(item: Item, filter: InstructionFilter) {
  return filter === "all" || getOrderGroup(item) === filter;
}

function sortItems(items: Item[], sort: InstructionSort) {
  if (sort === "default") return items;
  if (sort === "pending") {
    // Unfinished items first; each half keeps the prescription order.
    return [...items].sort((left, right) => Number(left.status === "completed") - Number(right.status === "completed"));
  }
  const direction = sort === "ascending" ? 1 : -1;
  return [...items].sort((left, right) => {
    if (!left.name || !right.name) return Number(!left.name) - Number(!right.name);
    return direction * itemNameCollator.compare(left.name, right.name);
  });
}

const EMPTY = "—";
const isEmpty = (value: unknown) => value === undefined || value === null || value === "" || value === EMPTY;

/** Unit columns fit their longest label, measured from the rendered cells, so a unit is never clipped. */
const UNIT_CELL_INSET = 22;
const FREQUENCY_COLUMN_MIN = 64;
/** 수정됨 group: the difference sits this close to its quantity, so "2.47 (-0.75)" reads as one value. */
const DIFFERENCE_GAP = 3;
const DIFFERENCE_COLUMN_MIN = 52;
/** Each unit follows its quantity, so the header is only "단위"; the tooltip of a change names which one. */
const UNIT_HEADER = "단위";
const UNIT_COLUMN_MIN = 58;
/** A quantity cell keeps 10px of padding on its left and `DIFFERENCE_GAP` on its right, plus 2px for rounding. */
const DIFFERENCE_QUANTITY_INSET = 10 + DIFFERENCE_GAP + 2;
function measureTextWidth(element: Element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
}

/** Finds elements in every instruction table of the document. */
type TableQuery = (selector: string) => HTMLElement[];

const widest = (minimum: number, elements: HTMLElement[], inset: number) =>
  Math.max(minimum, ...elements.map((element) => Math.ceil(measureTextWidth(element)) + inset));

const measureCells = (find: TableQuery, columnId: string, minimum: number) =>
  widest(minimum, find(`td[data-column-id="${columnId}"] [data-emr-cell-text-mode]`), UNIT_CELL_INSET);

const measureColumnContent = (find: TableQuery, columnId: string, minimum: number) =>
  Math.max(
    measureCells(find, columnId, minimum),
    // A header's own padding is already inside the measured content.
    widest(minimum, find(`th[data-column-id="${columnId}"] [data-emr-table-content]`), 2),
  );

/** Width the longest changed value ("178.5 → 143.5") needs in its column; 0 when none changed. */
const measureChange = (find: TableQuery, field: keyof Item) =>
  widest(0, find(`td [data-instruction-change="${field}"] > [data-slot="instruction-change-line"]`), UNIT_CELL_INSET);

const measureDifference = (find: TableQuery, field: "dose" | "total") =>
  widest(DIFFERENCE_COLUMN_MIN, find(`[data-instruction-difference="${field}"]`), 10);

const initialColumnWidths = {
  daysChange: 0, frequency: FREQUENCY_COLUMN_MIN, doseCountChange: 0,
  doseChange: 0, doseDifference: DIFFERENCE_COLUMN_MIN, doseUnit: UNIT_COLUMN_MIN,
  totalChange: 0, totalDifference: DIFFERENCE_COLUMN_MIN, totalUnit: UNIT_COLUMN_MIN,
  medicationGuide: 88, storage: 88,
};
type MeasuredColumnWidths = typeof initialColumnWidths;

function measureColumnWidths(root: HTMLElement): MeasuredColumnWidths {
  const find: TableQuery = (selector) => Array.from(root.querySelectorAll<HTMLElement>(selector));
  // A changed text value is a button, not a text cell, so it is measured on its own.
  const unit = (columnId: "doseUnit" | "totalUnit") =>
    Math.max(measureCells(find, columnId, UNIT_COLUMN_MIN), measureChange(find, columnId));
  const guidance = (columnId: "medicationGuide" | "storage", minimum: number) =>
    Math.max(measureColumnContent(find, columnId, minimum), measureChange(find, columnId));
  return {
    daysChange: measureChange(find, "days"),
    // The frequency badge has 6px of padding on each side of its text.
    frequency: widest(FREQUENCY_COLUMN_MIN, find("[data-instruction-frequency] > *"), 12 + UNIT_CELL_INSET),
    doseCountChange: measureChange(find, "doseCount"),
    doseChange: measureChange(find, "dose"), doseDifference: measureDifference(find, "dose"), doseUnit: unit("doseUnit"),
    totalChange: measureChange(find, "total"), totalDifference: measureDifference(find, "total"), totalUnit: unit("totalUnit"),
    medicationGuide: guidance("medicationGuide", 64), storage: guidance("storage", 56),
  };
}

const sameWidths = (left: MeasuredColumnWidths, right: MeasuredColumnWidths) =>
  (Object.keys(left) as (keyof MeasuredColumnWidths)[]).every((key) => left[key] === right[key]);

/** One set of widths for the whole document, so the same column lines up in every table. */
export function useMeasuredColumnWidths(rootRef: React.RefObject<HTMLElement | null>, orders: readonly unknown[]) {
  const [widths, setWidths] = useState(initialColumnWidths);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      const next = measureColumnWidths(root);
      setWidths((current) => sameWidths(current, next) ? current : next);
    };
    measure();
    void document.fonts?.ready.then(measure);
    // Opening or filtering a card shows rows that were not there to measure before.
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => { active = false; observer.disconnect(); };
  }, [orders, rootRef]);
  return widths;
}

export type InstructionRouteFilter = "all" | "oral" | "other";

const instructionRoutes = [
  { route: "PO", title: "경구제 오더 그룹", tab: "oral" },
  { route: "other", title: "기타 오더 그룹", tab: "other" },
  { route: "treatment", title: "처치 오더 그룹", tab: "other" },
] as const;

/** Splits the document into route groups: 경구제 (PO), 기타 조제, 처치. The 경구제/기타 tabs count these. */
export function getInstructionRouteGroups(orders: Order[]) {
  return instructionRoutes.map(({ route, title, tab }) => ({
    route,
    title,
    tab,
    orders: orders
      .filter((o) => (route === "treatment" ? o.kind === "처치" : o.kind === "조제"))
      .map((o) => ({
        ...o,
        items: o.items.filter((i) => route === "treatment" || (route === "PO" ? i.route === "PO" : i.route !== "PO")),
      }))
      .filter((o) => o.items.length),
  })).filter((group) => group.orders.length);
}

type Props = {
  orders: Order[];
  routeFilter?: InstructionRouteFilter;
  events: FlowEvent[];
  names: Record<string, string>;
  eligibleAssignees: readonly EmrAssigneeOption[];
  /** Signed-in user, listed first in the assignee picker. */
  actorUserId?: string | null;
  busy?: boolean;
  focusedItemId?: string;
  /** "수정된 오더 보기": opens the cards, filters and notes that hide these items. */
  reveal?: OrderChangeRevealRequest | null;
  /** Items highlighted after a reveal. */
  highlightedItemIds?: ReadonlySet<string>;
  openExecutionHistory?: () => void;
  editSetInstruction?: () => void;
  refresh?: () => void;
  act: (id: string, type: Action["type"], extra?: Partial<Action>) => void;
  history: (itemIds: readonly string[] | null) => void;
  notify: (message: string) => void;
};

export function InstructionDocumentTable(p: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  // The item column width is shared by every dispensing table on the document.
  const [itemColumnWidth, setItemColumnWidth] = useState<number>();
  // One changed order gives every table the difference columns, so the tables keep the same columns.
  const hasDifference = p.orders.some((order) => order.items.some((item) => getOrderGroup(item) === "modified"));
  const measuredWidths = useMeasuredColumnWidths(rootRef, p.orders);
  useInstructionRowFocus(rootRef, p.focusedItemId);

  return (
    <TooltipProvider delay={200}>
      <div ref={rootRef} className="flex w-full min-w-0 flex-col gap-4" data-instruction-document="">
        {(() => {
          const groups = getInstructionRouteGroups(p.orders)
            .filter((group) => !p.routeFilter || p.routeFilter === "all" || group.tab === p.routeFilter);
          // #10①: the group label only separates groups; with one group on screen the tab already names it.
          const showGroupLabel = groups.length > 1;
          return groups.map(({ route, title, orders }) => (
            <div key={route} className="flex flex-col gap-2" data-instruction-route-group={route}>
              {orders.map((o, index) => (
                <OrderCard
                  key={o.id}
                  {...p}
                  order={o}
                  groupLabel={showGroupLabel && index === 0 ? title : undefined}
                  itemColumnWidth={itemColumnWidth}
                  onItemColumnWidthChange={setItemColumnWidth}
                  measuredWidths={measuredWidths}
                  hasDifference={hasDifference}
                />
              ))}
            </div>
          ));
        })()}
      </div>
    </TooltipProvider>
  );
}

type CardContext = Props & {
  order: Order;
  groupLabel?: string;
  itemColumnWidth?: number;
  onItemColumnWidthChange: (width: number | undefined) => void;
  measuredWidths: MeasuredColumnWidths;
  /** The document has a 수정됨 table, so every table keeps room for the difference. */
  hasDifference: boolean;
};

function OrderCard(props: CardContext) {
  const { order: o, history, notify, events, busy, editSetInstruction, groupLabel } = props;
  const [collapsed, setCollapsed] = useState(false);
  const [density, setDensity] = useState<EmrTableDensity>("standard");
  const [sort, setSort] = useState<InstructionSort>("default");
  const [filter, setFilter] = useState<InstructionFilter>("all");
  const [hiddenNotes, setHiddenNotes] = useState<string[]>([]);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const visibleItems = filter === "all" ? o.items : o.items.filter((item) => matchesFilter(item, filter));
  const historyItemIds = o.items.map((item) => item.id);
  if (o.set) historyItemIds.push(o.id);
  const showHistory = events.some((event) =>
    event.orderId === o.id && event.changes.some((change) => historyItemIds.includes(change.itemId)),
  );
  const completedCount = o.items.filter((i) => i.status === "completed").length;
  // #10②: the card is named for the bundle; item names live in the table.
  const title = o.set ? o.name : `개별 오더 ${o.items.length}건`;
  const single = o.items.length === 1;
  // #10③④: status subheadings appear once a row is added, modified, cancelled or completed, never for a single item.
  const showSections = !single && o.items.some((item) => sectionGroups.has(getOrderGroup(item)));

  const toggleNote = (id: string, expanded: boolean) =>
    setHiddenNotes((ids) => expanded ? [...ids, id] : ids.filter((value) => value !== id));
  useOrderChangeRevealResponse(props.reveal, o.items.map((item) => item.id), (targets) => {
    setCollapsed(false);
    if (filter !== "all" && o.items.some((item) => targets.includes(item.id) && !matchesFilter(item, filter))) setFilter("all");
    setHiddenNotes((ids) => ids.filter((id) => !targets.includes(id)));
  });

  function clearFilter() {
    setFilter("all");
    filterTriggerRef.current?.focus();
  }

  async function copy(link: boolean) {
    try {
      await navigator.clipboard.writeText(
        link
          ? `${location.origin}${location.pathname}#instruction-${encodeURIComponent(o.id)}`
          : [
              o.name,
              ...o.items.map((i) => `${i.name}\t${i.dose} ${i.doseUnit}\t${i.frequency}\t${i.total} ${i.totalUnit}\t${i.note}`),
            ].join("\n"),
      );
      notify(link ? "오더 링크를 복사했습니다." : "오더 내용을 복사했습니다.");
    } catch {
      notify("복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.");
    }
  }

  return (
    <div
      id={`instruction-${o.id}`}
      className="scroll-mt-4"
      data-instruction-card={o.set ? "set" : "single"}
      data-dispensing={o.kind === "조제" || undefined}
    >
      <EmrOrderGroupSection
        title={title}
        label={groupLabel}
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
        meta={
          <span className="emr-text-metadata whitespace-nowrap font-medium text-muted-foreground" data-instruction-progress="">
            {completedCount}/{o.items.length} 완료
          </span>
        }
        actions={
          <>
            {!single && <>
            <EmrTableViewChoiceMenu
              label="오더 그룹 필터"
              value={filter}
              onChange={(next) => setFilter(next as InstructionFilter)}
              options={[
                { value: "all", label: <span className="flex items-center justify-between gap-3">전체<OrderGroupCount count={o.items.length} /></span> },
                ...(Object.keys(orderGroupLabels) as OrderGroup[]).map((group) => ({
                  value: group,
                  disabled: !o.items.some((item) => matchesFilter(item, group)),
                  label: (
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      <OrderGroupMarker group={group} />
                      <span className="truncate">{orderGroupLabels[group]}</span>
                      <OrderGroupCount count={o.items.filter((item) => matchesFilter(item, group)).length} />
                    </span>
                  ),
                })),
              ]}
              trigger={
                <EmrTableFilterTrigger
                  ref={filterTriggerRef}
                  activeCount={filter === "all" ? 0 : 1}
                  aria-label={filter === "all" ? "필터" : `필터, ${orderGroupLabels[filter]}, 조건 1개 적용 중`}
                  className={emrTableHeaderToolClassName}
                  data-testid="instruction-order-filter"
                />
              }
            />
            <EmrTableViewChoiceMenu
              label="오더 정렬"
              value={sort}
              onChange={(next) => setSort(next as InstructionSort)}
              options={(Object.keys(sortLabels) as InstructionSort[]).map((value) => ({ value, label: sortLabels[value] }))}
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={emrTableHeaderToolClassName}
                  aria-label={`정렬, ${sortLabels[sort]}`}
                  data-testid="instruction-order-sort"
                >
                  <CdsUtilitiesSortIcon aria-hidden="true" />
                  {sortLabels[sort]}
                </Button>
              }
            />
            </>}
            <EmrTableDensitySelector value={density} onValueChange={setDensity} className={emrTableHeaderDensityClassName} />
            {showHistory && (
              <>
                <Separator orientation="vertical" className="my-1.5" data-instruction-history-divider="" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={emrTableHeaderToolClassName}
                  data-testid="instruction-order-history"
                  onClick={() => history(o.kind === "조제" ? historyItemIds : null)}
                >
                  <CdsUtilitiesHistoryIcon aria-hidden="true" />
                  수정이력
                </Button>
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 rounded-[8px] text-[var(--emr-text-secondary)]"
                    aria-label={`${o.name} 더 보기`}
                  />
                }
              >
                <CdsFilesMoreHorizontalIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {editSetInstruction && <DropdownMenuItem disabled={busy} onClick={editSetInstruction}>{o.set ? "세트 공통 지시 수정" : "오더 지시 수정"}</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => copy(false)}>내용 복사</DropdownMenuItem>
                <DropdownMenuItem onClick={() => copy(true)}>링크 복사</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="sr-only" role="status">
            {filter === "all" ? "전체" : orderGroupLabels[filter]} · {visibleItems.length}개 항목 · {sortLabels[sort]}
          </p>
          {!visibleItems.length && (
            <div className="flex flex-col items-center gap-2 p-6">
              <p className="text-sm text-muted-foreground">조건에 맞는 항목이 없습니다.</p>
              <Button type="button" variant="outline" size="sm" onClick={clearFilter}>
                필터 초기화
              </Button>
            </div>
          )}
          {showSections ? (Object.keys(orderGroupLabels) as OrderGroup[]).map((group) => {
            const rows = sortItems(visibleItems.filter((item) => getOrderGroup(item) === group), sort);
            if (!rows.length) return null;
            return (
              <section key={group} data-instruction-section={group} aria-label={orderGroupLabels[group]}>
                <div className="flex h-10 items-center px-1 text-sm leading-5 text-[var(--emr-text-primary)]" data-instruction-section-heading="">
                  <EmrStatusGroupTitle state={orderGroupState[group]} label={orderGroupLabels[group]} count={rows.length} countVariant="badge" />
                </div>
                <InstructionItemTable {...props} rows={rows} density={density} hiddenNotes={hiddenNotes} onToggleNote={toggleNote} />
              </section>
            );
          }) : visibleItems.length > 0 && (
            <section data-instruction-section="all">
              <InstructionItemTable
                {...props}
                rows={sortItems(
                  (Object.keys(orderGroupLabels) as OrderGroup[]).flatMap((group) => visibleItems.filter((item) => getOrderGroup(item) === group)),
                  sort,
                )}
                density={density}
                hiddenNotes={hiddenNotes}
                onToggleNote={toggleNote}
              />
            </section>
          )}
        </div>
      </EmrOrderGroupSection>
    </div>
  );
}

function OrderGroupCount({ count }: { count: number }) {
  return (
    <Badge variant="secondary" aria-hidden="true" className="emr-text-status h-5 min-w-5 rounded-md px-1 font-medium tabular-nums text-[var(--emr-text-tertiary)]">
      {count}
    </Badge>
  );
}

/** What the order value cells need from their table, in the instruction and before it is claimed. */
export type InstructionValueContext = {
  fieldLabels: Record<string, string>;
  changedFields: (item: Item) => string[];
};

type TableContext = CardContext & InstructionValueContext & {
  readOnly: boolean;
  hiddenNotes: string[];
  onToggleNote: (id: string, expanded: boolean) => void;
};

function getTableContext(table: { options: { meta?: unknown } }) {
  return table.options.meta as TableContext;
}

function getValueContext(table: { options: { meta?: unknown } }) {
  return table.options.meta as InstructionValueContext;
}

/** Fields shown as table columns. A change to one of them is shown in the cell, not repeated in the note row. */
const tableFields = new Set(["dose", "doseUnit", "frequency", "days", "doseCount", "total", "totalUnit", "medicationGuide", "storage"]);

function hasNote(item: Item, changes: string[]) {
  return Boolean(item.note || item.setInstruction) || changes.some((field) => !tableFields.has(field));
}

/** A quantity before and after its change, with the units the table keeps in the next column. */
function getChangedQuantity(item: Item, field: "dose" | "total") {
  const unitField = field === "dose" ? "doseUnit" : "totalUnit";
  const withUnit = (value: unknown, unit: string) => {
    const text = formatInstructionValue(field, value as Item[typeof field]);
    return formatOrderQuantity(text, unit, text);
  };
  return {
    before: withUnit(item.previous?.[field], item.previous?.[unitField] ?? item[unitField]),
    current: withUnit(item[field], item[unitField]),
  };
}

/** "(-0.75)" next to a changed quantity. An unchanged one stays empty: a dash would read as a minus sign. */
function QuantityDifference({ item, field, context }: { item: Item; field: "dose" | "total"; context: InstructionValueContext }) {
  if (!context.changedFields(item).includes(field)) return null;
  const { before, current } = getChangedQuantity(item, field);
  const difference = getQuantityDifference(before, current);
  if (!difference) return null;
  return (
    <span data-instruction-difference={field} className="whitespace-nowrap font-normal tabular-nums text-[var(--emr-status-warning-text)]">
      ({difference})
    </span>
  );
}

/**
 * A changed value. Its tooltip names the field, the change and, for a quantity,
 * the difference; who changed it and when is in the revision history. `part`
 * names one memo of the note column, so only that memo is shown as changed.
 */
function ChangedValue({ item, field, context, part }: {
  item: Item;
  field: keyof Item;
  context: InstructionValueContext;
  part?: { label: string; before: string; after: string };
}) {
  const current = part ? part.after || "없음" : formatInstructionValue(field, item[field]);
  const before = part ? part.before || "없음" : formatInstructionValue(field, item.previous?.[field]);
  const label = part?.label ?? context.fieldLabels[field];
  const quantity = field === "dose" || field === "total" ? getChangedQuantity(item, field) : null;
  const difference = quantity ? formatQuantityDifference(quantity.before, quantity.current) : "";
  const inline = ["dose", "total", "frequency", "days", "doseCount"].includes(field);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            data-row-interactive="true"
            data-instruction-change={field}
            className={cn("inline max-w-full cursor-help rounded-[3px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emr-state-focus-ring)]",
              part ? "whitespace-pre-wrap" : "whitespace-nowrap")}
            aria-label={`${label} ${current}, 변경 내용 보기`}
          />
        }
      >
        <span data-slot="instruction-change-line">
          {inline && <span className="font-normal text-[var(--emr-text-tertiary)]">{before} → </span>}
          <span className="text-[var(--emr-status-warning-text)]">{current}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[340px] whitespace-normal leading-relaxed [overflow-wrap:anywhere]">
        <div data-slot="instruction-change-tooltip">
          <div className="font-medium">{label}</div>
          <dl className="mt-1 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-2">
            <dt className="opacity-75">수정 내용</dt>
            <dd className="whitespace-pre-wrap tabular-nums">{quantity ? formatQuantityChange(quantity.before, quantity.current) : `${before} → ${current}`}</dd>
            {difference && <>
              <dt className="opacity-75">수정 차이</dt>
              <dd className="tabular-nums">{difference}</dd>
            </>}
          </dl>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

function InstructionValue({ item, field, context }: { item: Item; field: keyof Item; context: InstructionValueContext }) {
  if (context.changedFields(item).includes(field)) return <ChangedValue item={item} field={field} context={context} />;
  const value = formatInstructionValue(field, item[field]);
  if (isEmpty(value)) return <EmrTableEmptyValue />;
  return <EmrTableCellText tooltipOnOverflow>{value}</EmrTableCellText>;
}

function FrequencyValue({ item, context }: { item: Item; context: InstructionValueContext }) {
  const value = formatInstructionValue("frequency", item.frequency);
  if (isEmpty(value) && !context.changedFields(item).includes("frequency")) return <EmrTableEmptyValue />;
  return (
    <Badge
      variant="secondary"
      className="h-[22px] min-w-9 shrink-0 rounded-md px-1.5 text-xs font-medium leading-4 tracking-[0.3px] text-[var(--emr-text-primary)]"
      data-instruction-frequency=""
    >
      <InstructionValue item={item} field="frequency" context={context} />
    </Badge>
  );
}

function AssigneeCell({ item, context }: { item: Item; context: TableContext }) {
  const { order: o, names, busy, readOnly, eligibleAssignees, actorUserId, act } = context;
  const locked = ["cancelled", "returned"].includes(item.status) || o.status === "cancelled";
  const name = item.assignees[0] ? names[item.assignees[0]] : null;
  if (locked) {
    return <EmrAssigneeIdentity name={name} label={`${item.name} 담당자 (취소된 오더)`} />;
  }
  return (
    <EmrAssigneeCell
      name={name}
      label={`${item.name} 담당자`}
      options={eligibleAssignees}
      currentUserId={item.assignees[0] ?? null}
      actorUserId={actorUserId}
      disabled={busy || readOnly || !item.canAssign}
      onSelect={(id) => {
        if (id) act(o.id, "assign", { itemId: item.id, assignees: [id] });
      }}
    />
  );
}

function CompleteCell({ item, context }: { item: Item; context: TableContext }) {
  const completed = item.status === "completed";
  return (
    <Button
      type="button"
      // A completed row uses the shared success button, the same green as the 완료 header status.
      variant={completed ? "success" : "outline"}
      size="xs"
      className={cn("h-6 gap-1 rounded-lg px-2 shadow-[var(--clair-shadow-xs)]", completed && "disabled:opacity-100")}
      data-row-interactive="true"
      aria-label={`${item.name} 완료`}
      aria-pressed={completed}
      // A completed item stays pressable when it can go back in progress; the workspace asks before it does.
      disabled={context.busy || (completed ? !item.canReopen : context.readOnly || !item.canComplete)}
      onClick={() => context.act(context.order.id, completed ? "reopen" : "complete", { itemId: item.id })}
    >
      <CdsActionsCheckIcon aria-hidden="true" />
      완료
    </Button>
  );
}

/** A changed line reads like a changed cell: its name and new value in orange, the old value in gray, no band. */
const changedTextClassName = "text-[var(--emr-status-warning-text)]";

function NoteContent({ item, context }: { item: Item; context: TableContext }) {
  const noteChanges = context.changedFields(item).filter((field) => !tableFields.has(field));
  return (
    <InstructionRowNote>
      {item.setInstruction && <p className="mb-1 whitespace-pre-wrap">{item.setInstruction}</p>}
      {noteChanges.filter((field) => field !== "note").map((field) => (
        <p
          key={field}
          className="whitespace-pre-wrap"
          data-instruction-note-change={field}
        >
          <span className={changedTextClassName}>{context.fieldLabels[field]}: </span>
          <span className="text-[var(--emr-text-tertiary)]">{formatInstructionValue(field, item.previous?.[field as keyof Item])} → </span>
          <span className={changedTextClassName}>{formatInstructionValue(field, item[field as keyof Item])}</span>
        </p>
      ))}
      {/* The note holds several memos: only the ones that changed are marked, the rest read as usual. */}
      {noteChanges.includes("note") && diffInstructionNote(item.previous?.note, item.note).map((part) => part.changed ? (
        <p key={part.label} className="whitespace-pre-wrap" data-instruction-note-change="note">
          <span className={changedTextClassName}>{part.label}: </span>
          <span className="text-[var(--emr-text-tertiary)]">{part.before || "없음"} → </span>
          <ChangedValue item={item} field="note" context={context} part={part} />
        </p>
      ) : (
        <p key={part.label} className="whitespace-pre-wrap">{part.label}: {part.after}</p>
      ))}
      {item.note && !noteChanges.includes("note") && (
        <p className="whitespace-pre-wrap">{item.note}</p>
      )}
    </InstructionRowNote>
  );
}

const ITEM_COLUMN_DEFAULT = 280;

/**
 * Short vertical rules after 항목 and before 복약지도 and 담당자 keep the information groups
 * (item · course and quantity · guidance · work) apart, as the approved instruction design does.
 */
export const instructionGroupDividerClassName = [
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:relative",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:absolute",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:left-0",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:top-1/2",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:h-3",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:w-px",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:-translate-y-1/2",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:bg-[var(--emr-border-default)]",
  "[&_:is(th,td):is([data-column-id=name]+*,[data-column-id=medicationGuide],[data-column-id=assignee])]:before:content-['']",
].join(" ");

/** Pulls the difference up to the quantity it belongs to, in the header and in the rows. */
const quantityDifferenceClassName = [
  "[&_:is(th,td):is([data-column-id=dose],[data-column-id=total])_[data-emr-table-content]]:!pr-[3px]",
  "[&_:is(th,td):is([data-column-id=doseDifference],[data-column-id=totalDifference])_[data-emr-table-content]]:!px-0",
  "[&_th:is([data-column-id=dose],[data-column-id=total])_[data-emr-table-content]>span]:!pr-0",
  "[&_th:is([data-column-id=doseDifference],[data-column-id=totalDifference])_[data-emr-table-content]>span]:!px-0",
].join(" ");

/** Outside the 수정됨 tables the column only keeps the place, without a header or a value. */
function differenceColumn(field: "dose" | "total", width: number, shown: boolean): ColumnDef<Item, unknown> {
  const label = shown ? "(차이)" : "";
  return {
    id: `${field}Difference`,
    size: width, minSize: width,
    enableResizing: false,
    header: label,
    meta: { label, resize: "none", cellPadding: "none" },
    cell: ({ row, table }) => shown ? <QuantityDifference item={row.original} field={field} context={getValueContext(table)} /> : null,
  };
}

/** Field names of the instruction columns, from the shared order display module; 조제량 단위 (#11) has no shared key. */
export function getInstructionFieldLabels(kind: Order["kind"]): Record<string, string> {
  const dispensing = kind === "조제";
  return {
    dose: orderFieldLabels.dose,
    doseUnit: orderFieldLabels.doseUnit,
    total: dispensing ? orderFieldLabels.requestQuantity : orderFieldLabels.totalQuantity,
    totalUnit: dispensing ? "조제량 단위" : orderFieldLabels.totalQuantityUnit,
    frequency: orderFieldLabels.frequency,
    days: orderFieldLabels.days,
    doseCount: orderFieldLabels.doseCount,
    route: orderFieldLabels.route,
    // 식전·식후, not the guardian memo in the expanded row. This table calls it 복약지도, a word for medicine only.
    medicationGuide: dispensing ? "복약지도" : orderFieldLabels.medicationGuide,
    storage: orderFieldLabels.storage,
    note: orderFieldLabels.note,
  };
}

export function instructionFrequencyColumn(width: number): ColumnDef<Item, unknown> {
  return {
    id: "frequency",
    size: width, minSize: width,
    enableResizing: false,
    header: orderFieldLabels.frequency,
    meta: { label: orderFieldLabels.frequency, resize: "none", align: "center" },
    cell: ({ row, table }) => <FrequencyValue item={row.original} context={getValueContext(table)} />,
  };
}

/**
 * The columns that say what was ordered, from 일수 to 보관. The instruction and the table shown
 * before it is claimed both use them, so a column added here appears in both.
 */
export function createInstructionValueColumns({ kind, widths, hasDifference = false, showDifference = false }: {
  kind: Order["kind"];
  widths: MeasuredColumnWidths;
  hasDifference?: boolean;
  showDifference?: boolean;
}): ColumnDef<Item, unknown>[] {
  const { total: totalLabel, medicationGuide: guideLabel } = getInstructionFieldLabels(kind);
  const quantityInset = hasDifference ? DIFFERENCE_QUANTITY_INSET - UNIT_CELL_INSET : 0;
  const doseWidth = widths.doseChange + quantityInset;
  const totalWidth = widths.totalChange + quantityInset;
  return [
    // The course first (일수 · 빈도 · 회분), then the quantities it asks for.
    // 처치 orders have no 일수 or 회분.
    ...(kind === "조제" ? [{
      id: "days",
      size: Math.max(56, widths.daysChange), minSize: Math.max(48, widths.daysChange),
      enableResizing: false,
      header: orderFieldLabels.days,
      meta: { label: orderFieldLabels.days, resize: "none", align: "right" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="days" context={getValueContext(table)} />,
    } satisfies ColumnDef<Item, unknown>] : []),
    instructionFrequencyColumn(widths.frequency),
    ...(kind === "조제" ? [{
      id: "doseCount",
      size: Math.max(56, widths.doseCountChange), minSize: Math.max(48, widths.doseCountChange),
      enableResizing: false,
      header: orderFieldLabels.doseCount,
      meta: { label: orderFieldLabels.doseCount, resize: "none", align: "right" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="doseCount" context={getValueContext(table)} />,
    } satisfies ColumnDef<Item, unknown>] : []),
    {
      id: "dose",
      // Never narrower than a changed value: a cut digit would read as another dose.
      size: Math.max(88, doseWidth), minSize: Math.max(64, doseWidth),
      enableResizing: false,
      header: orderFieldLabels.dose,
      meta: { label: orderFieldLabels.dose, resize: "none", align: "right" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="dose" context={getValueContext(table)} />,
    },
    ...(hasDifference ? [differenceColumn("dose", widths.doseDifference, showDifference)] : []),
    {
      id: "doseUnit",
      size: widths.doseUnit, minSize: widths.doseUnit,
      enableResizing: false,
      header: UNIT_HEADER,
      meta: { label: UNIT_HEADER, resize: "none" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="doseUnit" context={getValueContext(table)} />,
    },
    {
      id: "total",
      size: Math.max(hasDifference ? 88 : 104, totalWidth), minSize: Math.max(hasDifference ? 88 : 96, totalWidth),
      enableResizing: false,
      header: totalLabel,
      meta: { label: totalLabel, resize: "none", align: "right" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="total" context={getValueContext(table)} />,
    },
    ...(hasDifference ? [differenceColumn("total", widths.totalDifference, showDifference)] : []),
    {
      id: "totalUnit",
      size: widths.totalUnit, minSize: widths.totalUnit,
      enableResizing: false,
      header: UNIT_HEADER,
      meta: { label: UNIT_HEADER, resize: "none" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="totalUnit" context={getValueContext(table)} />,
    },
    {
      id: "medicationGuide",
      // Measured, so "식사와 함께" is never clipped and "식후" gives its room to the item name.
      size: Math.max(88, widths.medicationGuide), minSize: widths.medicationGuide,
      enableResizing: false,
      header: guideLabel,
      meta: { label: guideLabel, resize: "none" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="medicationGuide" context={getValueContext(table)} />,
    },
    {
      id: "storage",
      size: Math.max(88, widths.storage), minSize: widths.storage,
      enableResizing: false,
      header: orderFieldLabels.storage,
      meta: { label: orderFieldLabels.storage, resize: "none" },
      cell: ({ row, table }) => <InstructionValue item={row.original} field="storage" context={getValueContext(table)} />,
    },
  ];
}

function InstructionItemTable(props: CardContext & {
  rows: Item[];
  density: EmrTableDensity;
  hiddenNotes: string[];
  onToggleNote: (id: string, expanded: boolean) => void;
}) {
  const { order: o, rows, density, measuredWidths: widths, hasDifference, itemColumnWidth, onItemColumnWidthChange, focusedItemId, highlightedItemIds } = props;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const availableWidth = useElementWidth(surfaceRef);
  // The 수정됨 rows show how much a quantity changed; a card with one changed order has no group title.
  const showDifference = rows.length > 0 && rows.every((item) => getOrderGroup(item) === "modified");
  const fieldLabels = useMemo(() => getInstructionFieldLabels(o.kind), [o.kind]);
  const changedFields = (item: Item) =>
    Object.keys(fieldLabels).filter((field) =>
      item.previous?.[field as keyof Item] !== undefined &&
      String(item.previous[field as keyof Item]) !== String(item[field as keyof Item]));

  const columns = useMemo<ColumnDef<Item, unknown>[]>(() => [
    {
      id: "disclosure",
      size: 28, minSize: 28, maxSize: 28,
      enableResizing: false,
      header: () => <span className="sr-only">지시</span>,
      meta: { label: "지시 펼치기", resize: "none", align: "center", cellPadding: "none" },
      cell: ({ row, table }) => {
        const context = getTableContext(table);
        const item = row.original;
        if (!hasNote(item, context.changedFields(item))) return null;
        const expanded = !context.hiddenNotes.includes(item.id);
        return <InstructionRowDisclosure name={item.name} expanded={expanded} onToggle={() => context.onToggleNote(item.id, expanded)} />;
      },
    },
    {
      id: "name",
      size: ITEM_COLUMN_DEFAULT, minSize: 120, maxSize: 520,
      enableResizing: o.kind === "조제",
      header: "항목",
      meta: { label: "항목", resize: o.kind === "조제" ? "data-column" : "none", resetSize: ITEM_COLUMN_DEFAULT, rowHeader: true },
      cell: ({ row }) => (
        <EmrTableCellText
          tooltipOnOverflow
          className="text-[var(--emr-text-primary)]"
          fullText={row.original.productName ? `${row.original.name} · ${row.original.productName}` : row.original.name}
        >
          {row.original.name}
          {row.original.productName ? (
            <span className="text-[var(--emr-text-tertiary)]"> · {row.original.productName}</span>
          ) : null}
        </EmrTableCellText>
      ),
    },
    ...createInstructionValueColumns({ kind: o.kind, widths, hasDifference, showDifference }),
    {
      id: "assignee",
      size: 80, minSize: 64,
      enableResizing: false,
      header: "담당자",
      meta: { label: "담당자", resize: "none" },
      cell: ({ row, table }) => <AssigneeCell item={row.original} context={getTableContext(table)} />,
    },
    {
      id: "complete",
      size: 88, minSize: 80,
      enableResizing: false,
      header: "작업 여부",
      meta: { label: "작업 여부", resize: "none" },
      cell: ({ row, table }) => <CompleteCell item={row.original} context={getTableContext(table)} />,
    },
  ], [o.kind, hasDifference, showDifference, widths]);

  const columnSizing = useMemo(() => fitColumnSizing(
    columns.map((column) => ({ id: column.id!, size: column.size!, minSize: column.minSize! })),
    // The surface keeps 8px of inline padding on each side.
    Math.max(0, availableWidth - 16),
    o.kind === "조제" && itemColumnWidth !== undefined ? { name: itemColumnWidth } : {},
    o.kind === "조제" && itemColumnWidth !== undefined ? "complete" : "name",
  ), [availableWidth, columns, itemColumnWidth, o.kind]);

  // TanStack Table owns the instruction grid controller.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    columns,
    data: rows,
    enableSorting: false,
    enableColumnResizing: o.kind === "조제",
    columnResizeMode: "onChange",
    state: { columnSizing },
    onColumnSizingChange: (updater: Updater<ColumnSizingState>) => {
      const next = typeof updater === "function" ? updater(columnSizing) : updater;
      if (next.name === undefined) return;
      onItemColumnWidthChange(next.name === ITEM_COLUMN_DEFAULT ? undefined : Math.round(next.name));
    },
    meta: {
      ...props,
      readOnly: o.status === "completed",
      fieldLabels,
      changedFields,
    } satisfies TableContext,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });
  const context = getTableContext(table);

  return (
    <div
      ref={surfaceRef}
      className={cn(
        "min-w-0 [&_[data-slot=table-head][data-column-id=disclosure]_[data-emr-table-content]]:sr-only",
        instructionGroupDividerClassName,
        hasDifference && quantityDifferenceClassName,
      )}
      data-instruction-table=""
    >
      <EmrDataTable
        aria-label={`${o.set ? o.name : o.items[0].name} ${o.kind === "조제" ? "조제" : "처치"} 지시`}
        className="table-fixed"
        containerClassName="rounded-lg bg-[var(--emr-surface-muted)] px-2 pb-2 pt-1 [scrollbar-gutter:auto]!"
        density={density}
        growLastColumn={false}
        overscrollAxes="horizontal"
        table={table}
        viewportMode="content"
        getRowProps={(row: Row<Item>) => getInstructionRowProps(row.original.id, focusedItemId, highlightedItemIds?.has(row.original.id))}
        renderAfterRow={(row: Row<Item>) => {
          const item = row.original;
          if (!hasNote(item, changedFields(item)) || context.hiddenNotes.includes(item.id)) return null;
          return (
            <InstructionNoteRow colSpan={row.getVisibleCells().length} highlighted={highlightedItemIds?.has(item.id)}>
              <NoteContent item={item} context={context} />
            </InstructionNoteRow>
          );
        }}
      />
    </div>
  );
}
