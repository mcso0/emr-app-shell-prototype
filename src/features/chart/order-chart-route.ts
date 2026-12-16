import { buildWorkspaceSurfaceRoute } from "@/shell/workspace-surface-route";

/**
 * The chart an order came from, with that order highlighted once on arrival.
 * Work screens (조제/처치 지시서, 임상병리 결과지, 영상 Order 상세) open it with "오더 차트로 이동".
 */
export function buildOrderChartRoute({
  chartId,
  date,
  encounterId,
  focusOrderId,
  workspaceId,
}: {
  chartId: string;
  date?: string;
  encounterId: string;
  focusOrderId?: string | null;
  workspaceId: string;
}) {
  return buildWorkspaceSurfaceRoute({
    moduleId: "treatment",
    params: { encounterId, chartId, orderChart: "1", date, focusOrderId },
    workspaceId,
  });
}
