import { formatOrderEventTime } from "@/lib/clinical/order-display-format";
import type { ChartOrderCatalogRow, ChartOrderSetPreviewItem } from "../hospital-admin/server-order-catalog";
import type { ChartOrderDraftRow } from "./chart-order-draft-types";
import { getChartOrderWorkPresentation, isChartOrderPresentationConfirmed } from "./chart-order-table-presentation";
import type { ChartOrderExistingEntry } from "./components/chart-order-duplicate-dialog";

/** The catalog identity of an add-dialog candidate: the catalog item, or the set. */
export const getChartCatalogSourceKey = (row: ChartOrderCatalogRow) =>
  row.workspaceCatalogItemId ??
  row.appliedSnapshot.workspaceCatalogItemId ??
  row.sourcePresetId;

/** The catalog identity of a chart order row, comparable with `getChartCatalogSourceKey`. */
export const getChartDraftRowCatalogSourceKey = (row: ChartOrderDraftRow) => {
  if (row.catalogSearchRow)
    return getChartCatalogSourceKey(row.catalogSearchRow);
  if (row.runtimeRow?.rowType === "set" && row.runtimeRow.sourceSetId)
    return row.runtimeRow.sourceSetId;

  const legacyCatalogId = row.order.id.match(
    /^catalog-(?:individual|set)-(.+)$/,
  );
  if (legacyCatalogId?.[1]) return legacyCatalogId[1];

  return row.order.workspaceCatalogItemId ?? row.order.serviceItemId;
};

export function isChartOrderSetChildIncluded(child: ChartOrderDraftRow) {
  if (child.runtimeRow?.rowType !== "set_child") return true;
  if (child.setChildIncluded !== undefined) return child.setChildIncluded;
  return child.runtimeRow.appliedSnapshot.selected !== false;
}

export function getChartOrderSetPreviewItemName(item: Pick<ChartOrderSetPreviewItem, "appliedSnapshot" | "workspaceCatalogItemId">) {
  const snapshot = item.appliedSnapshot ?? {};
  for (const key of ["appliedDisplayName", "inHospitalOrderName", "standardOrderName", "displayName"]) {
    const value = snapshot[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return item.workspaceCatalogItemId;
}

export type ChartOrderExistingIndexEntry = ChartOrderExistingEntry & {
  /** Catalog key of the set this order belongs to, for a set item. */
  setSourceKey?: string;
};

export type ChartOrderExistingIndex = ReadonlyMap<string, readonly ChartOrderExistingIndexEntry[]>;

function isCancelled(row: ChartOrderDraftRow) {
  return row.order.status === "cancelled" || row.runtimeRow?.orderConfirmationStatus === "cancelled";
}

/**
 * Every live (not cancelled) order in the chart by catalog key.
 * Set items are listed under their own catalog item, so picking that item on
 * its own, or in another set, finds them too. A set that was just added and
 * not yet expanded by the server is read from its preview.
 */
export function buildChartOrderExistingIndex(
  rows: readonly ChartOrderDraftRow[],
  {
    firstRequestedAtByOrderId = new Map(),
    now = new Date(),
  }: {
    /** When each order's first work request was created, i.e. when it was confirmed. */
    firstRequestedAtByOrderId?: ReadonlyMap<string, string>;
    now?: Date;
  } = {},
): ChartOrderExistingIndex {
  const index = new Map<string, ChartOrderExistingIndexEntry[]>();
  const add = (key: string | undefined, entry: ChartOrderExistingIndexEntry) => {
    if (!key) return;
    const list = index.get(key);
    if (list) list.push(entry);
    else index.set(key, [entry]);
  };
  const rowById = new Map(rows.map((row) => [row.order.id, row]));
  const parentIdsWithChildren = new Set(
    rows.flatMap((row) => (row.runtimeRow?.rowType === "set_child" && row.runtimeRow.parentOrderId ? [row.runtimeRow.parentOrderId] : [])),
  );
  const timeOf = (orderId: string) => {
    const at = firstRequestedAtByOrderId.get(orderId);
    return at ? formatOrderEventTime(at, now) || undefined : undefined;
  };
  const childTime = (parentId: string) => {
    const times = rows
      .filter((row) => row.runtimeRow?.parentOrderId === parentId)
      .flatMap((row) => firstRequestedAtByOrderId.get(row.order.id) ?? []);
    if (!times.length) return undefined;
    return formatOrderEventTime(times.sort()[0], now) || undefined;
  };
  const statusOf = (row: ChartOrderDraftRow) => {
    if (!isChartOrderPresentationConfirmed(row)) return undefined;
    const { label } = getChartOrderWorkPresentation(row);
    return label === "-" ? undefined : label;
  };

  rows.forEach((row) => {
    if (isCancelled(row)) return;
    const confirmed = isChartOrderPresentationConfirmed(row);
    const rowType = row.runtimeRow?.rowType ?? (row.catalogSearchRow?.rowType === "set" ? "set" : "individual");
    if (rowType === "set_child") {
      if (!isChartOrderSetChildIncluded(row)) return;
      const parent = row.runtimeRow?.parentOrderId ? rowById.get(row.runtimeRow.parentOrderId) : undefined;
      if (parent && isCancelled(parent)) return;
      add(getChartDraftRowCatalogSourceKey(row), {
        orderId: row.order.id,
        name: row.order.displayName,
        confirmed,
        statusLabel: statusOf(row),
        timeLabel: confirmed ? timeOf(row.order.id) : undefined,
        setName: parent?.order.displayName,
        setSourceKey: parent ? getChartDraftRowCatalogSourceKey(parent) : undefined,
      });
      return;
    }
    const sourceKey = getChartDraftRowCatalogSourceKey(row);
    add(sourceKey, {
      orderId: row.order.id,
      name: row.order.displayName,
      confirmed,
      statusLabel: rowType === "set" ? undefined : statusOf(row),
      timeLabel: confirmed ? (rowType === "set" ? childTime(row.order.id) : timeOf(row.order.id)) : undefined,
    });
    if (rowType === "set" && !parentIdsWithChildren.has(row.order.id)) {
      row.setPreview?.items.forEach((item) => {
        if (!item.selected) return;
        add(item.workspaceCatalogItemId, {
          orderId: `${row.order.id}:${item.revisionItemId}`,
          name: getChartOrderSetPreviewItemName(item),
          confirmed,
          setName: row.order.displayName,
          setSourceKey: sourceKey,
        });
      });
    }
  });
  return index;
}

/**
 * Orders already in the chart that the checked items of a set repeat.
 * Orders inside an earlier copy of the same set are left out: picking the set
 * again was already confirmed as a whole.
 */
export function findChartOrderSetMemberDuplicates(
  index: ChartOrderExistingIndex,
  catalogItemIds: readonly string[],
  setSourceKey: string,
): ChartOrderExistingIndexEntry[] {
  const seen = new Set<string>();
  return [...new Set(catalogItemIds)].flatMap((catalogItemId) =>
    (index.get(catalogItemId) ?? []).filter((entry) => {
      if (entry.setSourceKey === setSourceKey || seen.has(entry.orderId)) return false;
      seen.add(entry.orderId);
      return true;
    }),
  );
}

/**
 * The same check for sets picked together: orders already in the chart, plus items another
 * picked set also holds. An item shared by two picked sets is listed once, under the earlier set.
 */
export function findChartOrderSetBatchDuplicates(
  index: ChartOrderExistingIndex,
  sets: ReadonlyArray<{
    setSourceKey: string;
    setName: string;
    items: ReadonlyArray<{ catalogItemId: string; name: string }>;
  }>,
): ChartOrderExistingIndexEntry[] {
  const found = new Map<string, ChartOrderExistingIndexEntry>();
  sets.forEach((set, position) => {
    findChartOrderSetMemberDuplicates(
      index,
      set.items.map((item) => item.catalogItemId),
      set.setSourceKey,
    ).forEach((entry) => found.set(entry.orderId, entry));
    set.items.forEach(({ catalogItemId }) => {
      const earlier = sets
        .slice(0, position)
        .find((other) => other.setSourceKey !== set.setSourceKey && other.items.some((item) => item.catalogItemId === catalogItemId));
      if (!earlier) return;
      const orderId = `picked:${earlier.setSourceKey}:${catalogItemId}`;
      found.set(orderId, {
        orderId,
        name: earlier.items.find((item) => item.catalogItemId === catalogItemId)!.name,
        confirmed: false,
        setName: earlier.setName,
        statusLabel: "이번에 함께 추가",
      });
    });
  });
  return [...found.values()];
}

/** The existing order "기존 오더 수정하기" opens: the newest confirmed one, else the newest draft. */
export function pickChartOrderEditTarget(entries: readonly ChartOrderExistingIndexEntry[]) {
  const real = entries.filter((entry) => !entry.orderId.includes(":"));
  return [...real].reverse().find((entry) => entry.confirmed) ?? real.at(-1);
}
