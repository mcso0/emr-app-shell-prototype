import { expect, it } from "vitest";

import {
  buildChartOrderExistingIndex,
  findChartOrderSetBatchDuplicates,
  findChartOrderSetMemberDuplicates,
  pickChartOrderEditTarget,
} from "@/features/chart/chart-order-duplicates";
import type { ChartOrderDraftRow } from "@/features/chart/chart-order-draft-types";

function row(
  orderId: string,
  catalogItemId: string,
  {
    confirmed = false,
    cancelled = false,
    name = catalogItemId,
    parentOrderId,
    rowType = "individual",
    sourceSetId = null,
  }: {
    confirmed?: boolean;
    cancelled?: boolean;
    name?: string;
    parentOrderId?: string;
    rowType?: "individual" | "set" | "set_child";
    sourceSetId?: string | null;
  } = {},
): ChartOrderDraftRow {
  return {
    groupTitle: "",
    billingName: name,
    committedBillingName: "",
    committedQuantityInput: "",
    detailInputs: {},
    detailSchemaVersion: 1,
    priority: "normal",
    quantityInput: "1",
    order: {
      id: orderId,
      displayName: name,
      status: cancelled ? "cancelled" : confirmed ? "confirmed" : "requested",
      workspaceCatalogItemId: rowType === "set" ? undefined : catalogItemId,
    },
    runtimeRow: {
      rowType,
      parentOrderId: parentOrderId ?? null,
      sourceSetId,
      orderConfirmationStatus: cancelled ? "cancelled" : confirmed ? "confirmed" : "draft",
      appliedSnapshot: {},
      workspaceCatalogItemId: rowType === "set" ? null : catalogItemId,
    },
  } as unknown as ChartOrderDraftRow;
}

const now = new Date("2026-12-18T12:00:00Z");

it("lists confirmed and draft repeats with confirmation time, and skips cancelled orders", () => {
  const index = buildChartOrderExistingIndex(
    [
      row("o1", "cat-maropitant", { confirmed: true, name: "Maropitant 정" }),
      row("o2", "cat-maropitant", { name: "Maropitant 정" }),
      row("o3", "cat-maropitant", { cancelled: true, name: "Maropitant 정" }),
    ],
    { firstRequestedAtByOrderId: new Map([["o1", "2026-12-18T10:41:00Z"]]), now },
  );
  const entries = index.get("cat-maropitant") ?? [];
  expect(entries.map((entry) => entry.orderId)).toEqual(["o1", "o2"]);
  expect(entries[0]).toMatchObject({ confirmed: true, timeLabel: "19:41" });
  expect(entries[1]).toMatchObject({ confirmed: false, timeLabel: undefined });
});

it("finds a drug inside a set under its own catalog item and names the set", () => {
  const index = buildChartOrderExistingIndex([
    row("set1", "set-vomit", { rowType: "set", sourceSetId: "set-vomit", name: "급성 구토 조제 세트" }),
    row("child1", "cat-maropitant", { rowType: "set_child", parentOrderId: "set1", name: "Maropitant 정" }),
  ]);
  expect(index.get("set-vomit")?.[0]).toMatchObject({ orderId: "set1" });
  expect(index.get("cat-maropitant")?.[0]).toMatchObject({ orderId: "child1", setName: "급성 구토 조제 세트", setSourceKey: "set-vomit" });
});

it("leaves out items of an earlier copy of the same set when the set is given again", () => {
  const index = buildChartOrderExistingIndex([
    row("set1", "set-vomit", { rowType: "set", sourceSetId: "set-vomit" }),
    row("child1", "cat-maropitant", { rowType: "set_child", parentOrderId: "set1" }),
    row("o9", "cat-maropitant"),
  ]);
  expect(findChartOrderSetMemberDuplicates(index, ["cat-maropitant"], "set-vomit").map((entry) => entry.orderId)).toEqual(["o9"]);
  expect(findChartOrderSetMemberDuplicates(index, ["cat-maropitant"], "set-other").map((entry) => entry.orderId)).toEqual(["child1", "o9"]);
});

it("edits the newest confirmed order, else the newest draft", () => {
  expect(pickChartOrderEditTarget([
    { orderId: "a", name: "", confirmed: true },
    { orderId: "b", name: "", confirmed: false },
  ])?.orderId).toBe("a");
  expect(pickChartOrderEditTarget([
    { orderId: "a", name: "", confirmed: false },
    { orderId: "b", name: "", confirmed: false },
  ])?.orderId).toBe("b");
});

it("lists an item once when two sets picked together both hold it, next to repeats in the chart", () => {
  const index = buildChartOrderExistingIndex([row("o1", "cat-cbc", { name: "CBC" })]);
  const set = (key: string, ids: string[]) => ({
    setSourceKey: key,
    setName: `${key} 이름`,
    items: ids.map((id) => ({ catalogItemId: id, name: `${id} 이름` })),
  });
  const entries = findChartOrderSetBatchDuplicates(index, [
    set("set-a", ["cat-cbc", "cat-maropitant"]),
    set("set-b", ["cat-maropitant", "cat-cbc"]),
    set("set-b", ["cat-maropitant"]),
  ]);
  expect(entries.map((entry) => entry.orderId)).toEqual(["o1", "picked:set-a:cat-maropitant", "picked:set-a:cat-cbc"]);
  expect(entries[1]).toMatchObject({ name: "cat-maropitant 이름", setName: "set-a 이름", statusLabel: "이번에 함께 추가" });
  // The same set picked twice was already confirmed as a whole.
  expect(findChartOrderSetBatchDuplicates(index, [set("set-b", ["cat-x"]), set("set-b", ["cat-x"])])).toEqual([]);
});
