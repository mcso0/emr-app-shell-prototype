import type { ComponentProps, ReactNode } from "react";
import {
  Circle,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleX,
  Clock,
  Loader,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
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

export const workStatusIcon: Record<WorkStatus, LucideIcon> = {
  requested: CircleDashed,
  waiting: Clock,
  in_progress: Loader,
  paused: CirclePause,
  re_requested: RotateCcw,
  completed: CircleCheck,
  cancelled: CircleX,
};

export type WorkStatusBadgeProps = Omit<ComponentProps<"span">, "children"> & {
  status: WorkStatus;
  /** Replaces the default label, for example a task-specific word for "in progress". The tone stays. */
  label?: ReactNode;
  /** `none` hides the icon. Use it only in very dense tables where the column header says "status". */
  marker?: "icon" | "none";
};

/** Badge for the seven work statuses. Tone and icon are fixed per status. */
export function WorkStatusBadge({ status, label, marker = "icon", ...props }: WorkStatusBadgeProps) {
  const meta = workStatusMeta[status];
  const Icon = workStatusIcon[status];

  return (
    <StatusBadge
      tone={meta.tone}
      icon={marker === "icon" ? <Icon aria-hidden="true" /> : false}
      data-status={status}
      {...props}
    >
      {label ?? meta.label}
    </StatusBadge>
  );
}
