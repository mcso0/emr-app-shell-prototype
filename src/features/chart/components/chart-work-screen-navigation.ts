export type ChartWorkScreenQueueType = "dispensing" | "treatment" | "lab" | "imaging";

/** Chart queue types that have a work screen to move to. `external_lab` is worked on the lab screen. */
export function getChartWorkScreenQueueType(queueType: string): ChartWorkScreenQueueType | undefined {
  if (queueType === "external_lab") return "lab";
  return queueType === "dispensing" || queueType === "treatment" || queueType === "lab" || queueType === "imaging"
    ? queueType : undefined;
}

/** A chart order's work item, opened on its work screen straight from the work status menu. */
export type ChartInstructionTarget = {
  /** The worklist day of the work item. Without it, the work screen opens on today. */
  date?: string;
  orderId: string;
  queueType: ChartWorkScreenQueueType;
  workItemId: string;
};
