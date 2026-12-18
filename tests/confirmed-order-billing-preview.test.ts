import { expect, it } from "vitest";

import { formatBillingQuantityChange, orderFinancialAmount, previewBillingQuantity, previewDispenseRequestTotal } from "@/features/chart/confirmed-order-billing-preview";
import { getConfirmedOrderSaveNotice } from "@/features/chart/confirmed-order-save-notice";

const before = { dose: 1, doseUnit: "tablet", doseBasis: "head", frequency: "sid", durationDays: 3 };
const outputs = { theoreticalDispenseQuantity: 1, dispenseUnit: "tablet", dispenseRuleSnapshot: { rule: null } };

it("previews the request total after a day or frequency change (Maropitant 3 → 5 TAB)", () => {
  expect(previewDispenseRequestTotal({ authority: null, before, after: { ...before, durationDays: 5 }, outputs })).toBe(5);
  expect(previewDispenseRequestTotal({ authority: null, before, after: { ...before, frequency: "bid" }, outputs })).toBe(6);
  expect(previewDispenseRequestTotal({ authority: null, before, after: { ...before, dose: 0.5, durationDays: 5 }, outputs })).toBe(2.5);
});

it("applies the saved request rounding rule", () => {
  const rounded = { ...outputs, dispenseRuleSnapshot: { rule: { mode: "up", increment: 1, unit: "tablet", displayPrecision: 0 } } };
  expect(previewDispenseRequestTotal({ authority: null, before, after: { ...before, dose: 0.5, durationDays: 5 }, outputs: rounded })).toBe(3);
});

it("leaves conversions it cannot repeat to the server", () => {
  expect(previewDispenseRequestTotal({ authority: null, before, after: { ...before, doseBasis: "kg" }, outputs })).toBeNull();
  expect(previewDispenseRequestTotal({ authority: null, before, after: { ...before, frequency: "prn" }, outputs })).toBeNull();
});

it("mirrors the database price-basis mapping", () => {
  const inputs = { ...before, durationDays: 5 };
  expect(previewBillingQuantity({ basis: "per_product_unit", inputs, dispenseTotal: 5 })).toBe(5);
  expect(previewBillingQuantity({ basis: "per_day", inputs, dispenseTotal: 5 })).toBe(5);
  expect(previewBillingQuantity({ basis: "per_administration", inputs: { ...inputs, frequency: "bid" }, dispenseTotal: null })).toBe(10);
  expect(previewBillingQuantity({ basis: "per_order", inputs, dispenseTotal: 5 })).toBe(1);
  expect(previewBillingQuantity({ basis: null, inputs, dispenseTotal: 5 })).toBeNull();
});

it("formats the billing change for the dialog and the toast", () => {
  const base = { billingQuantity: 3, unitPriceKrw: 3300, adjustmentSource: null, adjustmentAmountKrw: 0, adjustmentPercent: 0 };
  expect(orderFinancialAmount(base)).toBe(9900);
  expect(orderFinancialAmount({ ...base, adjustmentSource: "percent", adjustmentPercent: -10 })).toBe(8910);
  const text = formatBillingQuantityChange({ beforeQuantity: 3, afterQuantity: 5, beforeAmount: 9900, afterAmount: 16500 });
  expect(text).toBe("수량 3 → 5 · 9,900원 → 16,500원");
  expect(getConfirmedOrderSaveNotice({ clinicalChanged: true, pendingFinancial: false, billingChange: text }).description)
    .toBe("변경 내용을 대기열에 전달했습니다. 청구 수량 3 → 5 · 9,900원 → 16,500원.");
  expect(getConfirmedOrderSaveNotice({ clinicalChanged: true, pendingFinancial: true, billingChange: text }).description)
    .toContain("청구 수량 3 → 5 · 9,900원 → 16,500원. 청구 변경은 수납 담당자 확인 뒤 반영됩니다.");
});
