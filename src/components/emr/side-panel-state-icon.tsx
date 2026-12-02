import { StateIcon, type StateIconProps, type StateIconState } from "@/components/clinical/state-icon";
import { cn } from "@/lib/utils";

export type EmrSidePanelStateIconState = StateIconState;

type EmrSidePanelStateIconProps = StateIconProps;

/**
 * The 16px state icon of the side panel queues. The artwork and colours come from the open source `StateIcon`;
 * this wrapper keeps the product size token and the `data-state-icon-state` hook.
 */
export function EmrSidePanelStateIcon({ className, state, ...props }: EmrSidePanelStateIconProps) {
  return (
    <StateIcon
      state={state}
      data-state-icon-state={state}
      className={cn("size-[var(--emr-sidepanel-state-icon-size)]", className)}
      {...props}
    />
  );
}
