import { expect, test } from "@playwright/test";
import { getChartOrderClinicalType } from "../src/features/chart/chart-order-clinical-contract";
import { validateClinicalOrderDetailInputs } from "../src/features/chart/order-execution-domain";
import type { ClinicalOrderType, EmrOrder, EmrOrderType, ServiceItemType } from "../src/types/emr-domain";

const order = (categoryGroup: ServiceItemType, orderType: EmrOrderType) =>
  ({ id: "synthetic-order", categoryGroup, orderType }) as EmrOrder;
const catalogRow = (clinicalOrderType?: ClinicalOrderType, snapshotType = clinicalOrderType) => ({
  clinicalOrderType,
  appliedSnapshot: { clinicalOrderType: snapshotType },
});

test("an unsaved catalog order is validated as its catalog type, not its category", () => {
  const cases = [
    {
      row: { order: order("medication", "treatment"), catalogSearchRow: catalogRow("other") },
      type: "other",
      detailInputs: { structuredValue: "조제 수납·소모품 처리", description: "청구용 소모품 또는 포장 처리" },
    },
    {
      row: { order: order("misc", "treatment"), catalogSearchRow: catalogRow("system_exam") },
      type: "system_exam",
      detailInputs: undefined,
    },
  ] as const;
  for (const { row, type, detailInputs } of cases) {
    expect(getChartOrderClinicalType(row)).toBe(type);
    if (!detailInputs) continue;
    expect(validateClinicalOrderDetailInputs({
      clinicalOrderType: getChartOrderClinicalType(row), detailInputs, requireComplete: true, schemaVersion: 2,
    }).valid).toBe(true);
  }
});

test("the saved type wins, then the catalog snapshot, then the category", () => {
  const medication = order("medication", "dispensing");
  expect(getChartOrderClinicalType({
    order: medication, runtimeRow: { clinicalOrderType: "dispensing" }, catalogSearchRow: catalogRow("other"),
  })).toBe("dispensing");
  expect(getChartOrderClinicalType({ order: medication, catalogSearchRow: catalogRow(undefined, "other") })).toBe("other");
  expect(getChartOrderClinicalType({ order: medication, catalogSearchRow: catalogRow() })).toBe("dispensing");
  expect(getChartOrderClinicalType({ order: medication })).toBe("dispensing");
});
