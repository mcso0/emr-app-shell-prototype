import type { Encounter, WaitingQueueEntry } from "@/types/emr-domain";

// CHART-PR-043: a called visit stays `in_consultation`. It is finished when
// every chart is completed, which the database projects onto the consultation
// queue entry (`done`) and `chartCompletedAt`.
export function isFinishedCalledVisit(
  encounter: Pick<Encounter, "status" | "chartCompletedAt">,
  queueEntry?: Pick<WaitingQueueEntry, "queueType" | "status">,
) {
  if (encounter.status !== "in_consultation" && encounter.status !== "ordered") return false;
  return Boolean(encounter.chartCompletedAt) ||
    (queueEntry?.queueType === "consultation" && queueEntry.status === "done");
}
