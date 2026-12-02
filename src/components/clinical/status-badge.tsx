import type { ComponentProps, ReactNode } from "react";
import { Circle } from "lucide-react";

import { cn } from "@/lib/utils";
import { StateIcon, type StateIconProps, type StateIconState } from "@/components/clinical/state-icon";
import {
  workStatusMeta,
  type StatusTone,
  type WorkStatus,
} from "@/lib/clinical/status";

/** One fixed set of ground, border and text tokens per tone. Do not mix sets. */
export const statusToneClassName: Record<StatusTone, string> = {
  neutral: "border-status-neutral-border bg-status-neutral text-status-neutral-fg",
  info: "border-status-info-border bg-status-info text-status-info-fg",
  hold: "border-status-hold-border bg-status-hold text-status-hold-fg",
  warning: "border-status-warning-border bg-status-warning text-status-warning-fg",
  success: "border-status-success-border bg-status-success text-status-success-fg",
  danger: "border-status-danger-border bg-status-danger text-status-danger-fg",
};

export type StatusBadgeProps = Omit<ComponentProps<"span">, "children"> & {
  /** Semantic tone. Defaults to neutral. */
  tone?: StatusTone;
  /** 12px icon before the label. Pass `false` only where the column header already names the status role. */
  icon?: ReactNode | false;
  /** Status label. Use the workflow term as it is. */
  children: ReactNode;
};

/**
 * Status label with a fixed semantic tone.
 * Status never relies on color alone: the label is always there and the icon is on by default.
 */
export function StatusBadge({ tone = "neutral", icon, className, children, ...props }: StatusBadgeProps) {
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn(
        "type-meta inline-flex h-6 w-fit shrink-0 items-center gap-1 rounded-(--radius-control) border px-2 font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0",
        statusToneClassName[tone],
        className,
      )}
      {...props}
    >
      {icon === false ? null : (icon ?? <Circle aria-hidden="true" />)}
      {children}
    </span>
  );
}

/**
 * The state icon of each work status. Requested is a right arrow (sent, not picked up yet), waiting the dashed
 * to-do ring. Paused is the hold icon, re-requested the rework icon.
 */
export const workStatusState: Record<WorkStatus, StateIconState> = {
  requested: "request",
  waiting: "to-do",
  in_progress: "in-progress",
  paused: "hold",
  re_requested: "rework",
  completed: "done",
  cancelled: "cancel",
};

/** The 16px state icon of a work status. Decorative: the status name sits beside it. */
export function WorkStatusIcon({ status, ...props }: Omit<StateIconProps, "state"> & { status: WorkStatus }) {
  return <StateIcon state={workStatusState[status]} {...props} />;
}

export type WorkStatusBadgeProps = Omit<ComponentProps<"span">, "children"> & {
  status: WorkStatus;
  /** Replaces the default label, for example a task-specific word for "in progress". The tone stays. */
  label?: ReactNode;
  /** `none` hides the icon. Use it only in very dense tables where the column header says "status". */
  marker?: "icon" | "none";
};

/** Badge for the seven work statuses. Tone and state icon are fixed per status. */
export function WorkStatusBadge({ status, label, marker = "icon", className, ...props }: WorkStatusBadgeProps) {
  const meta = workStatusMeta[status];

  return (
    <StatusBadge
      tone={meta.tone}
      icon={marker === "icon" ? <WorkStatusIcon status={status} /> : false}
      data-status={status}
      // The state icon is 16px, larger than the 12px icon of other badges, so the left padding is smaller.
      className={cn(marker === "icon" && "pl-1 [&_svg]:size-4", className)}
      {...props}
    >
      {label ?? meta.label}
    </StatusBadge>
  );
}
