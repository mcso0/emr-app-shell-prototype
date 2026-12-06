import { expect, test } from "@playwright/test";
import { getOrderSetDisplayStatus, type OrderSetBundleWorkItem } from "../src/features/fulfillment/order-set-bundle";
import { buildWorkStatusNoticeTarget } from "../src/features/fulfillment/work-status-change-notice";

const mine = { assignedToUserId: "synthetic-assignee", canManage: true };

test("a cancelled work item carries its reason and time, and names its assignee only when one is set", () => {
  const member = { status: "cancelled", reason: "합성 취소 사유", cancelledAt: "2026-12-05T14:05:48Z" };
  expect(buildWorkStatusNoticeTarget({ id: "work", status: "cancelled", orderName: "합성 검사", members: [member], assignee: mine })).toEqual({
    id: "work", status: "cancelled", orderName: "합성 검사", reason: "합성 취소 사유", changedAt: "2026-12-05T14:05:48Z", assignedToMe: true,
  });
  // The queue read reports canManage for unassigned work too. That is not this user's work.
  expect(buildWorkStatusNoticeTarget({ id: "work", status: "cancelled", orderName: "합성 검사", members: [member],
    assignee: { assignedToUserId: null, canManage: true } }).assignedToMe).toBe(false);
  expect(buildWorkStatusNoticeTarget({ id: "work", status: "cancelled", orderName: "합성 검사", members: [member],
    assignee: { assignedToUserId: "another-user", canManage: false } }).assignedToMe).toBe(false);
});

test("an order set is cancelled as one unit only when every order is, with the latest time and the stated reason", () => {
  const item = (id: string, overrides: Partial<OrderSetBundleWorkItem> & { reason?: string | null; cancelledAt?: string | null; completedAt?: string | null }) =>
    ({ id, encounterId: "synthetic-encounter", queueType: "lab" as const, status: "requested" as const, ...overrides });
  const partly = [item("a", { status: "cancelled", reason: "합성 사유", cancelledAt: "2026-12-05T01:00:00Z" }), item("b", { status: "in_progress" })];
  expect(buildWorkStatusNoticeTarget({ id: "set:a,b", status: getOrderSetDisplayStatus(partly), orderName: "합성 세트", members: partly, assignee: mine }))
    .toMatchObject({ status: "in_progress", changedAt: null });

  const all = [item("a", { status: "cancelled", reason: " ", cancelledAt: "2026-12-05T01:00:00Z" }),
    item("b", { status: "cancelled", reason: "합성 세트 취소 사유", cancelledAt: "2026-12-05T01:00:02Z" })];
  expect(buildWorkStatusNoticeTarget({ id: "set:a,b", status: getOrderSetDisplayStatus(all), orderName: "합성 세트", members: all, assignee: mine }))
    .toMatchObject({ status: "cancelled", reason: "합성 세트 취소 사유", changedAt: "2026-12-05T01:00:02Z" });

  const done = [item("a", { status: "completed", completedAt: "2026-12-05T02:00:00Z" }), item("b", { status: "completed", completedAt: "2026-12-05T02:10:00Z" })];
  expect(buildWorkStatusNoticeTarget({ id: "set:a,b", status: getOrderSetDisplayStatus(done), orderName: "합성 세트", members: done, assignee: mine }))
    .toMatchObject({ status: "completed", reason: null, changedAt: "2026-12-05T02:10:00Z" });
});
