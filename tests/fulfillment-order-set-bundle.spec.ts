import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  findOrderSetBundle,
  getOrderSetActionCohort,
  getOrderSetActionMember,
  getOrderSetDisplayStatus,
  getOrderSetFallbackName,
  groupWorkItemsByOrderSet,
  type OrderSetBundleWorkItem,
} from "../src/features/fulfillment/order-set-bundle";
import {
  createSupabaseFulfillmentWorkItemGateway,
  readFulfillmentWorkItems,
} from "../src/features/fulfillment/server-fulfillment-work-item-core";

const encounterId = "99400000-0000-4000-8000-000000000001";
const setOrderId = "99400000-0000-4000-8000-0000000000a0";
function item(id: string, overrides: Partial<OrderSetBundleWorkItem> = {}): OrderSetBundleWorkItem {
  return { id, encounterId, queueType: "lab", status: "requested", ...overrides };
}
const child = (id: string, overrides: Partial<OrderSetBundleWorkItem> = {}) =>
  item(id, { orderSetOrderId: setOrderId, orderSetName: "합성 세트", ...overrides });

test("children of one order set form one bundle in chart order; other orders stay single", () => {
  const bundles = groupWorkItemsByOrderSet([
    child("c", { orderSortOrder: 3 }),
    item("single"),
    child("a", { orderSortOrder: 1 }),
    // A read that predates the queue projection still carries the parent in its frozen snapshot.
    item("b", { orderSortOrder: 2, sourceSnapshot: { rowType: "set_child", parentOrderId: setOrderId } }),
    item("loose", { sourceSnapshot: { rowType: "order", parentOrderId: setOrderId } }),
  ]);

  expect(bundles.map((bundle) => bundle.members.map((member) => member.id))).toEqual([["a", "b", "c"], ["single"], ["loose"]]);
  expect(bundles[0]).toMatchObject({ setName: "합성 세트", setOrderId });
  expect(bundles[0].anchor.id).toBe("a");
  expect(bundles[1]).toMatchObject({ setName: null, setOrderId: null });
  expect(findOrderSetBundle(bundles, "c")).toBe(bundles[0]);
  expect(findOrderSetBundle(bundles, undefined)).toBeUndefined();
});

test("one order set stays split by encounter and by work screen", () => {
  const bundles = groupWorkItemsByOrderSet([
    child("lab-1"),
    child("lab-2"),
    child("other-visit", { encounterId: "99400000-0000-4000-8000-000000000002" }),
    child("external", { destinationModule: "external_lab" }),
    child("imaging", { queueType: "imaging" }),
  ]);

  expect(bundles.map((bundle) => bundle.members.map((member) => member.id)))
    .toEqual([["lab-1", "lab-2"], ["other-visit"], ["external"], ["imaging"]]);
});

test("the least advanced orders take the next shared action together", () => {
  const members = [
    child("started", { status: "in_progress", assignedToUserId: "user-a" }),
    child("claimed", { assignedToUserId: "user-a" }),
    child("waiting-1"),
    child("waiting-2"),
    child("rerequested", { taskAttemptNo: 2 }),
    child("done", { status: "completed", assignedToUserId: "user-a" }),
  ];

  expect(getOrderSetActionMember(members).id).toBe("waiting-1");
  expect(getOrderSetActionCohort(members).map((member) => member.id)).toEqual(["waiting-1", "waiting-2"]);
  expect(getOrderSetDisplayStatus(members)).toBe("in_progress");

  const held = [...members, child("held", { status: "paused", pauseReason: "order_edit" })];
  expect(getOrderSetActionCohort(held).map((member) => member.id)).toEqual(["held"]);
});

test("a bundle is completed only when every open order is", () => {
  const done = child("done", { status: "completed" });
  expect(getOrderSetDisplayStatus([done, child("waiting")])).toBe("in_progress");
  expect(getOrderSetDisplayStatus([done, child("cancelled", { status: "cancelled" })])).toBe("completed");
  expect(getOrderSetDisplayStatus([child("waiting"), child("paused", { status: "paused" })])).toBe("paused");
  expect(getOrderSetDisplayStatus([child("waiting"), child("waiting-2")])).toBe("requested");
  expect(getOrderSetDisplayStatus([child("returned", { status: "returned" })])).toBe("returned");
});

test("a set whose name is not readable is named after its first order", () => {
  expect(getOrderSetFallbackName(["ALT 검사", "AST 검사", "ALP 검사"])).toBe("ALT 검사 외 2건");
  expect(getOrderSetFallbackName(["ALT 검사"])).toBe("ALT 검사");
});

test("the queue read keeps the parent set and chart position, and drops malformed values", async () => {
  const base = {
    workspaceId: "clair-demo", patientId: "99400000-0000-4000-8000-000000000032", encounterId,
    orderType: "lab", queueType: "lab", status: "requested", priority: "normal",
    requestedByUserId: "user-vet", requestCycle: 1, rowRevision: 1,
    createdAt: "2026-10-03T00:00Z", updatedAt: "2026-10-03T00:00Z", dueAt: null,
    sourceSnapshot: { orderDisplayName: "Synthetic ALT" },
  };
  const data = [
    { ...base, id: "99400000-0000-4000-8000-000000000041", orderId: "99400000-0000-4000-8000-000000000031",
      orderSetOrderId: setOrderId, orderSetName: "합성 세트", orderSortOrder: 2 },
    { ...base, id: "99400000-0000-4000-8000-000000000042", orderId: "99400000-0000-4000-8000-000000000032",
      orderSetOrderId: "", orderSetName: 7, orderSortOrder: "2" },
  ];
  const gateway = createSupabaseFulfillmentWorkItemGateway({ async rpc(name: string) {
    return { data: name === "clair_list_fulfillment_work_items_v2" ? data : [], error: null };
  } });
  const result = await readFulfillmentWorkItems({ actorUserId: "user-tech", workspaceId: "clair-demo",
    filters: { queueType: "imaging", date: "2026-10-03" }, gateway });

  expect(result.ok && result.workItems.map(({ orderSetOrderId, orderSetName, orderSortOrder }) => ({ orderSetOrderId, orderSetName, orderSortOrder })))
    .toEqual([
      { orderSetOrderId: setOrderId, orderSetName: "합성 세트", orderSortOrder: 2 },
      { orderSetOrderId: null, orderSetName: null, orderSortOrder: null },
    ]);
});

test("the queue projection reads the parent set inside the child's workspace and encounter", () => {
  const sql = readFileSync("supabase/migrations/20261205130000_fulfillment_queue_order_set.sql", "utf8");

  expect(sql).toContain("'orderSetOrderId', order_set.id, 'orderSetName', order_set.display_name");
  expect(sql).toContain("'orderSortOrder', origin_order.sort_order");
  expect(sql).toMatch(/order_set\.workspace_id = origin_order\.workspace_id\s+and order_set\.encounter_id = origin_order\.encounter_id\s+and order_set\.id = origin_order\.parent_chart_order_line_id\s+and order_set\.row_type = 'set'/);
  // The patch replaces the function in place: no table, policy or grant changes.
  expect(sql).not.toMatch(/\b(alter table|create policy|grant |update public\.|delete from|insert into)\b/i);
});
