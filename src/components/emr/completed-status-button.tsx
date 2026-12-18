"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type EmrCompletedStatusButtonProps = {
  /** The finished state, as the screen names it. Defaults to 완료. */
  label?: ReactNode;
  /**
   * Menu items for what can still happen to finished work, such as going back in progress.
   * Without items it only shows the state.
   */
  menu?: ReactNode;
  /** Accessible name of the menu button. Defaults to "업무 상태 변경". */
  menuLabel?: string;
  /** Accessible name of the status and its menu button together. Defaults to "업무 상태". */
  groupLabel?: string;
  /** Blocks the menu while the work is saving. */
  disabled?: boolean;
  /** `sm` is the 28px header button. `xs` is for dense rows. */
  size?: "xs" | "sm";
  className?: string;
};

// It is a state, not a disabled command, so it keeps full color.
const statusClassName = "disabled:opacity-100 data-disabled:opacity-100";

/**
 * The header status of finished work: green "✓ 완료", with a "▾" menu button when finished work can still change.
 * Dispensing, treatment, lab and imaging show the same control at the 28px header button size,
 * so a finished task reads the same on every screen.
 */
export function EmrCompletedStatusButton({
  label = "완료",
  menu,
  menuLabel = "업무 상태 변경",
  groupLabel = "업무 상태",
  disabled = false,
  size = "sm",
  className,
}: EmrCompletedStatusButtonProps) {
  const status = (
    <Button type="button" variant="success" size={size} disabled data-slot="completed-status" className={cn(statusClassName, !menu && className)}>
      <CheckIcon data-icon="inline-start" aria-hidden="true" />
      {label}
    </Button>
  );

  if (!menu) return status;

  return (
    <ButtonGroup aria-label={groupLabel} data-finalized="" className={cn("shrink-0", className)}>
      {status}
      <ButtonGroupSeparator className="border-status-success-border" />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button type="button" variant="success" size={size === "xs" ? "icon-xs" : "icon-sm"} aria-label={menuLabel} disabled={disabled} />}
        >
          <ChevronDownIcon className="size-3" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-max">
          {menu}
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
}
