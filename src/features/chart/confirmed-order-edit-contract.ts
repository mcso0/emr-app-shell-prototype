import { z } from "zod";

export const confirmedOrderClinicalTypes = ["dispensing", "treatment", "clinical_lab", "external_lab", "imaging"] as const;
export type ConfirmedOrderClinicalType = typeof confirmedOrderClinicalTypes[number];
export function supportsConfirmedOrderEdit(value: string): value is ConfirmedOrderClinicalType {
  return (confirmedOrderClinicalTypes as readonly string[]).includes(value);
}

export const orderFinancialValuesSchema = z.object({
  billingName: z.string().trim().min(1).max(200),
  billingQuantity: z.number().finite().positive().max(999999999.999).multipleOf(0.001),
  unitPriceKrw: z.number().finite().nonnegative().max(9999999999.99).multipleOf(0.01),
  taxClass: z.enum(["taxable", "non_taxable"]),
  billingReflectionEnabled: z.boolean(),
  adjustmentSource: z.enum(["amount", "percent"]).nullable(),
  adjustmentAmountKrw: z.number().finite().int(),
  adjustmentPercent: z.number().finite().min(-100).max(10000),
  adjustmentReason: z.string().max(500),
}).strict();
export type OrderFinancialValues = z.infer<typeof orderFinancialValuesSchema>;
export const confirmedOrderEditSessionSchema = z.object({
  orderId: z.uuid(),
  chartId: z.uuid(),
  sessionId: z.uuid(),
  action: z.enum(["begin", "renew", "release"]),
}).strict();
export type ConfirmedOrderEditSession = z.infer<typeof confirmedOrderEditSessionSchema>;

export const confirmedOrderShortReasonMessage = "사유를 적으려면 3자 이상 입력해 주세요.";
export const confirmedOrderEditSchema = z.object({
  editSessionId: z.uuid().optional(),
  orderId: z.uuid(), chartId: z.uuid(), commandId: z.uuid(), expectedVersion: z.string().min(1).max(100),
  clinical: z.object({ detailInputs: z.record(z.string(), z.unknown()), detailSchemaVersion: z.number().int().positive(),
    actualDispenseMode: z.enum(["automatic", "manual"]), actualDispenseQuantity: z.number().finite().positive().optional(),
  }).strict().optional(),
  financial: orderFinancialValuesSchema.partial().optional(),
  // Optional (승욱 12/16). A clinical change accepts no reason, or 3-500 chars as the database does.
  reason: z.string().trim().max(500),
}).strict().refine(v => !v.clinical || v.reason.length === 0 || v.reason.length >= 3, { path: ["reason"], message: confirmedOrderShortReasonMessage });
export const confirmedOrderContextSchema = z.object({
  orderId: z.uuid(), chartId: z.uuid(), version: z.string(), detailInputs: z.record(z.string(), z.unknown()),
  calculationOutputs: z.record(z.string(), z.unknown()),
  detailSchemaVersion: z.number().int(), taskStatus: z.string(), billingStage: z.enum(["before", "requested", "locked"]),
  financial: orderFinancialValuesSchema.nullable(), canEditClinical: z.boolean(), canEditFinancial: z.boolean(),
  pendingFinancial: orderFinancialValuesSchema.nullable().optional(),
  // Saved price basis and its automatic quantity (#10). Absent before the 20261218130000 migration.
  billingPriceBasis: z.enum(["per_order", "per_day", "per_administration", "per_product_unit", "per_kg", "fixed_set"]).nullable().optional(),
  billingQuantityAuto: z.number().nullable().optional(),
  actualDispenseMode: z.enum(["automatic", "manual"]), actualDispenseQuantity: z.number().nullable(),
});
export type ConfirmedOrderContext = z.infer<typeof confirmedOrderContextSchema>;
export const confirmedOrderErrors: Record<string, string> = {
  permission_missing: "이 내용을 수정할 권한이 없습니다.", current_assignee_required: "현재 수납 담당자만 확인할 수 있습니다.",
  revision_conflict: "다른 사람이 내용을 변경했습니다. 입력은 보존했습니다. 최신 내용을 다시 조회해 주세요.",
  idempotency_conflict: "같은 요청의 내용이 달라졌습니다. 최신 내용을 다시 조회해 주세요.",
  payment_locked: "결제 처리 중이거나 완료된 건입니다. 수납 정정·환불 경로를 이용해 주세요.",
  order_unavailable: "수정 가능한 오더를 찾지 못했습니다.",
  order_work_on_hold: "다른 창에서 이 오더를 수정 중입니다. 수정이 끝난 뒤 다시 열어 주세요.",
  order_edit_session_expired: "수정 시간이 만료되었습니다. 최신 내용을 다시 조회해 주세요.",
  invalid_input: "입력값을 확인해 주세요.", billing_review_required: "기존 수납 검토를 먼저 처리해 주세요.",
  billing_owner_required: "세트의 청구 담당 항목에서 금액을 수정해 주세요.",
  signed_chart_read_only: "완료된 차트는 수정할 수 없습니다. 차트를 진행중으로 되돌린 뒤 다시 시도해 주세요.",
  unavailable: "내용을 불러오거나 저장하지 못했습니다. 다시 시도해 주세요.",
};

export const orderFinancialLabels: Record<keyof OrderFinancialValues, string> = {
  billingName: "청구명", billingQuantity: "청구 수량", unitPriceKrw: "단가", taxClass: "과세", billingReflectionEnabled: "청구 반영",
  adjustmentSource: "할인·할증 방식", adjustmentAmountKrw: "할인·할증 (원)", adjustmentPercent: "할인·할증 (%)", adjustmentReason: "사유",
};
export const formatOrderFinancialValue = (value: unknown) => value === "amount" ? "금액" : value === "percent" ? "비율" : value === null ? "없음" : value === "taxable" ? "과세" : value === "non_taxable" ? "면세" : typeof value === "boolean" ? value ? "반영" : "제외" : String(value);
