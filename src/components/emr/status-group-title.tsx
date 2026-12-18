import type { ReactNode } from "react";

import { StateIcon, type StateIconState } from "@/components/clinical/state-icon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type EmrStatusGroupTitleProps = {
  /** The shared state icon of the group. Leave it out for a group that is not a work state. */
  state?: StateIconState | null;
  label: ReactNode;
  count?: ReactNode;
  /** `plain` is a gray number, as in the side panel queues. `badge` is a small gray chip, as in table sections. */
  countVariant?: "plain" | "badge";
  className?: string;
  labelClassName?: string;
  countClassName?: string;
  iconTestId?: string;
  countTestId?: string;
};

/**
 * The title of a group of work in one state: state icon, label and count, 6px apart.
 * Queue groups, chart sections and instruction table sections use it, so a state looks the same on every screen.
 */
export function EmrStatusGroupTitle({
  state,
  label,
  count,
  countVariant = "plain",
  className,
  labelClassName,
  countClassName,
  iconTestId,
  countTestId,
}: EmrStatusGroupTitleProps) {
  return (
    <span data-slot="status-group-title" className={cn("flex min-w-0 items-center gap-1.5", className)}>
      {state ? (
        <StateIcon
          state={state}
          data-state-icon-state={state}
          data-testid={iconTestId}
          className="size-[var(--emr-sidepanel-state-icon-size)]"
        />
      ) : null}
      <span className="flex min-w-0 items-center gap-1.5 font-medium">
        <span className={cn("truncate", labelClassName)}>{label}</span>
        {count === undefined || count === null ? null : countVariant === "badge" ? (
          <Badge
            variant="secondary"
            data-testid={countTestId}
            className={cn("emr-text-status h-5 min-w-5 rounded-md px-1 font-medium tabular-nums text-[var(--emr-text-tertiary)]", countClassName)}
          >
            {count}
          </Badge>
        ) : (
          <span data-testid={countTestId} className={cn("shrink-0 text-[var(--emr-sidepanel-list-title-count)]", countClassName)}>
            {count}
          </span>
        )}
      </span>
    </span>
  );
}
