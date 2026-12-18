import { calculateDispenseRequestTotal, isDispenseQuantityRule } from "./dispense-request-quantity";
import { resolveDispensingDoseFactor } from "./dispensing-unit-conversion";
import type { PlanOrderAuthorityConfig, PlanOrderPriceBasis } from "./plan-order-authority-domain";
import type { OrderFinancialValues } from "./confirmed-order-edit-contract";

/**
 * Billing quantity preview for the confirmed-order edit dialog (#10, 승욱 12/18).
 * The database stays authoritative: clair_edit_confirmed_order recalculates the
 * billing quantity from the saved price basis unless a quantity is sent. This
 * preview mirrors that mapping so the dialog can show "수량 3 → 5" before saving.
 */
const dailyCounts: Record<string, number> = { once: 1, sid: 1, bid: 2, tid: 3, qid: 4 };

const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

export function deriveDailyOccurrences(inputs: Record<string, unknown>): number | null {
  const frequency = typeof inputs.frequency === "string" ? inputs.frequency : "";
  const daily = dailyCounts[frequency];
  const days = positive(inputs.durationDays);
  if (!daily || !days || !Number.isInteger(days)) return null;
  if (frequency === "once") return days === 1 ? 1 : null;
  return daily * days;
}

/**
 * New automatic request total after a prescription edit. Scales the saved
 * per-administration quantity by the dose change, then applies the saved
 * request rounding rule. Returns null when the change needs the server calculator
 * (route, product or unit conversions that this preview does not repeat).
 */
export function previewDispenseRequestTotal({ authority, before, after, outputs }: {
  authority: PlanOrderAuthorityConfig | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  outputs: Record<string, unknown>;
}): number | null {
  if (before.doseBasis !== after.doseBasis) return null;
  const perAdministration = positive(outputs.theoreticalDispenseQuantity);
  const beforeDose = positive(before.dose), afterDose = positive(after.dose);
  const occurrences = deriveDailyOccurrences(after);
  if (!perAdministration || !beforeDose || !afterDose || !occurrences) return null;
  let ratio = afterDose / beforeDose;
  if (before.doseUnit !== after.doseUnit) {
    const oldFactor = resolveDispensingDoseFactor(authority, String(before.doseUnit), before.doseBasis);
    const newFactor = resolveDispensingDoseFactor(authority, String(after.doseUnit), after.doseBasis);
    if (!oldFactor.ok || !newFactor.ok) return null;
    ratio = (afterDose * newFactor.factor) / (beforeDose * oldFactor.factor);
  }
  const theoreticalTotal = perAdministration * ratio * occurrences;
  const snapshot = outputs.dispenseRuleSnapshot as { rule?: unknown } | null | undefined;
  const rule = snapshot && isDispenseQuantityRule(snapshot.rule) ? snapshot.rule : null;
  const unit = typeof outputs.dispenseUnit === "string" ? outputs.dispenseUnit : rule?.unit ?? "";
  const result = calculateDispenseRequestTotal(theoreticalTotal, unit, rule);
  return result.ok ? result.quantity : null;
}

/** Same mapping as the database recalculation in clair_edit_confirmed_order. */
export function previewBillingQuantity({ basis, inputs, dispenseTotal, weightKg }: {
  basis: PlanOrderPriceBasis | null | undefined;
  inputs: Record<string, unknown>;
  dispenseTotal: number | null;
  weightKg?: number | null;
}): number | null {
  if (!basis) return null;
  if (basis === "per_order" || basis === "fixed_set") return 1;
  if (basis === "per_day") return positive(inputs.durationDays);
  if (basis === "per_administration") return deriveDailyOccurrences(inputs);
  if (basis === "per_kg") return positive(weightKg);
  return positive(dispenseTotal);
}

/** Line amount as clair_apply_order_financial stores it, before tax. */
export function orderFinancialAmount(values: Pick<OrderFinancialValues, "billingQuantity" | "unitPriceKrw" | "adjustmentSource" | "adjustmentAmountKrw" | "adjustmentPercent">): number | null {
  if (!Number.isFinite(values.billingQuantity) || !Number.isFinite(values.unitPriceKrw)) return null;
  const base = Math.round(values.unitPriceKrw * values.billingQuantity);
  if (values.adjustmentSource === "amount") return base + Math.trunc(values.adjustmentAmountKrw || 0);
  if (values.adjustmentSource === "percent") return base + Math.round(base * (values.adjustmentPercent || 0) / 100);
  return base;
}

export type BillingQuantityChange = {
  beforeQuantity: number;
  afterQuantity: number;
  beforeAmount: number;
  afterAmount: number;
};

export function formatBillingQuantityChange(change: BillingQuantityChange, unit?: string | null) {
  const krw = (value: number) => `${value.toLocaleString("ko-KR")}원`;
  const quantity = `수량 ${change.beforeQuantity} → ${change.afterQuantity}${unit ? ` ${unit}` : ""}`;
  return change.beforeAmount === change.afterAmount ? quantity : `${quantity} · ${krw(change.beforeAmount)} → ${krw(change.afterAmount)}`;
}
