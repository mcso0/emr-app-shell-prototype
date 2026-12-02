"use client";

import { StatusBadge, WorkStatusBadge } from "@/components/clinical/status-badge";
import type { WorkStatus } from "@/lib/clinical/status";

export type EmrStatusBadgeProps = {
  /**
   * Supported Korean workflow label. Known labels map to the open source work
   * statuses with their fixed tone and icon; unknown labels fall back to neutral.
   */
  label: string;
  /** Additional classes for layout composition. Do not use this to invent new status colors. */
  className?: string;
  /**
   * Whether to render the status icon marker. Use `none` only in very dense
   * tables or repeated cells where the column already explains the status role.
   */
  marker?: "icon" | "none";
  /** Optional test hook for feature-level regression coverage. */
  testId?: string;
};

/** CLAiR workflow labels on the open source work statuses. `조제중` is the dispensing word for in progress. */
const workStatusByLabel: Record<string, WorkStatus> = {
  재요청: "re_requested",
  요청: "requested",
  조제중: "in_progress",
  진행중: "in_progress",
  일시중지: "paused",
  대기중: "waiting",
  완료: "completed",
  취소: "cancelled",
};

/**
 * Shared EMR badge for a limited set of workflow status labels.
 *
 * It keeps the Korean label API and renders the open source work status badge,
 * so tone and icon stay fixed per status.
 *
 * @summary shared EMR workflow status badge
 */
export function EmrStatusBadge({ className, label, marker = "icon", testId }: EmrStatusBadgeProps) {
  const status = workStatusByLabel[label];

  return status ? (
    <WorkStatusBadge status={status} label={label} marker={marker} data-testid={testId} className={className} />
  ) : (
    <StatusBadge icon={marker === "none" ? false : undefined} data-testid={testId} className={className}>
      {label}
    </StatusBadge>
  );
}
