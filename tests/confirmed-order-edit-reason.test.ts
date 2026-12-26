import { describe, expect, it } from "vitest";

import { confirmedOrderEditSchema } from "@/features/chart/confirmed-order-edit-contract";
import { applyConfirmedOrderSavedTaskStatus, getConfirmedOrderSaveNotice } from "@/features/chart/confirmed-order-save-notice";

const base = {
  orderId: "00000000-0000-4000-8000-000000000001",
  chartId: "00000000-0000-4000-8000-000000000002",
  commandId: "00000000-0000-4000-8000-000000000003",
  expectedVersion: "v1",
  clinical: { detailInputs: { frequency: "tid" }, detailSchemaVersion: 1, actualDispenseMode: "automatic" as const },
};

it("accepts a clinical edit without a reason", () => {
  expect(confirmedOrderEditSchema.safeParse({ ...base, reason: "" }).success).toBe(true);
  expect(confirmedOrderEditSchema.safeParse({ ...base, reason: "   " }).success).toBe(true);
});

it("keeps the database rule for a typed reason (3-500 chars)", () => {
  expect(confirmedOrderEditSchema.safeParse({ ...base, reason: "ab" }).success).toBe(false);
  expect(confirmedOrderEditSchema.safeParse({ ...base, reason: "빈도 변경" }).success).toBe(true);
  expect(confirmedOrderEditSchema.safeParse({ ...base, reason: "가".repeat(501) }).success).toBe(false);
});

it("says the work was re-requested to the assignee after a started task is edited", () => {
  expect(getConfirmedOrderSaveNotice({
    clinicalChanged: true, pendingFinancial: false,
    previousTaskStatus: "in_progress", previousStatusLabel: "조제중", assigneeName: "송민재",
  })).toEqual({ title: "오더를 수정했습니다.", description: "업무 상태가 조제중 → 재요청으로 바뀌었고, 담당자 송민재님에게 다시 전달했습니다." });
});

it("says the change was sent to the queue when nobody holds the task", () => {
  expect(getConfirmedOrderSaveNotice({ clinicalChanged: true, pendingFinancial: true, previousTaskStatus: "pending" }))
    .toEqual({ title: "오더를 수정했습니다.", description: "변경 내용을 대기열에 전달했습니다. 청구 변경은 수납 담당자 확인 뒤 반영됩니다." });
});

it("keeps the billing-only messages", () => {
  expect(getConfirmedOrderSaveNotice({ clinicalChanged: false, pendingFinancial: false })).toEqual({ title: "오더 수정을 저장했습니다." });
  expect(getConfirmedOrderSaveNotice({ clinicalChanged: false, pendingFinancial: true }))
    .toEqual({ title: "변경안을 저장했습니다.", description: "수납 담당자 확인을 기다립니다." });
});

describe("applyConfirmedOrderSavedTaskStatus", () => {
  const row = (status: string, extra: Record<string, unknown> = {}) => ({
    order: { status: "in_progress" },
    executionTask: { status, attemptNo: 1, requestCycle: 1, detailedPhase: "dispensing", ...extra },
  });

  it("shows a started task as 재요청 as soon as the save returns", () => {
    const next = applyConfirmedOrderSavedTaskStatus(row("in_progress"), { taskStatus: "pending", clinicalChanged: true });
    expect(next.executionTask).toMatchObject({ status: "pending", requestCycle: 2, detailedPhase: null });
    expect(next.order.status).toBe("re_requested");
  });

  it("keeps a not-started task and financial-only saves as they are", () => {
    const waiting = row("pending");
    expect(applyConfirmedOrderSavedTaskStatus(waiting, { taskStatus: "pending", clinicalChanged: true })).toBe(waiting);
    const started = row("in_progress");
    expect(applyConfirmedOrderSavedTaskStatus(started, { taskStatus: "pending", clinicalChanged: false })).toBe(started);
  });
});
