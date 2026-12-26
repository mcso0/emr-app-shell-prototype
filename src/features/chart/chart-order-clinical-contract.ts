import type { ChartOrderDraftRow } from "@/features/chart/chart-order-draft-types";
import { resolveClinicalOrderMasterContract } from "@/features/chart/order-execution-domain";
import type { EmrOrder, ServiceItemType } from "@/types/emr-domain";

type ChartOrderContractRow = Pick<ChartOrderDraftRow, "order"> & {
  catalogSearchRow?: Pick<
    NonNullable<ChartOrderDraftRow["catalogSearchRow"]>,
    "clinicalOrderType"
  > & {
    appliedSnapshot: Pick<
      NonNullable<ChartOrderDraftRow["catalogSearchRow"]>["appliedSnapshot"],
      "clinicalOrderType"
    >;
  };
  runtimeRow?: Pick<
    NonNullable<ChartOrderDraftRow["runtimeRow"]>,
    "clinicalOrderType"
  >;
};

export function getChartOrderCanonicalDefaults(order: EmrOrder) {
  const categoryGroup: ServiceItemType =
    order.categoryGroup ??
    (order.orderType === "dispensing" ? "medication" : order.orderType);
  const immediateComplete =
    categoryGroup === "consultation" || categoryGroup === "misc";
  return resolveClinicalOrderMasterContract({
    categoryGroup,
    defaultDestinationModule: immediateComplete ? null : order.orderType,
    defaultTaskRequired: !immediateComplete,
    billingReflectionEnabled: true,
  });
}

/**
 * An unsaved row has no runtime row yet, so its type comes from the catalog.
 * Category alone is not enough: a medication-category supply can be "other".
 */
export function getChartOrderClinicalType(row: ChartOrderContractRow) {
  return (
    row.runtimeRow?.clinicalOrderType ??
    row.catalogSearchRow?.clinicalOrderType ??
    row.catalogSearchRow?.appliedSnapshot.clinicalOrderType ??
    getChartOrderCanonicalDefaults(row.order).clinicalOrderType
  );
}
