"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/clinical/button";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type EmrCompletedStatusButtonProps = {
  /** The finished state, as the screen names it. Defaults to 완료. */
  label?: ReactNode;
  /**
   * Menu items for what can still happen to finished work, such as going back in progress.
   * Without items the button only shows the state and cannot be pressed.
   */
  menu?: ReactNode;
  /** Accessible name of the menu trigger. Defaults to "업무 상태 변경". */
  menuLabel?: string;
  /** Blocks the menu while the work is saving. */
  disabled?: boolean;
  size?: "xs" | "sm";
  className?: string;
};

/**
 * The header status of finished work: green "✓ 완료", with "▾" when a menu can still change it.
 * Dispensing, treatment, lab and imaging show the same control, so a finished task reads the same on every screen.
 */
export function EmrCompletedStatusButton({
  label = "완료",
  menu,
  menuLabel = "업무 상태 변경",
  disabled = false,
  size = "sm",
  className,
}: EmrCompletedStatusButtonProps) {
  const content = (
    <>
      <CheckIcon data-icon="inline-start" aria-hidden="true" />
      {label}
    </>
  );

  if (!menu) {
    return (
      <Button
        type="button"
        variant="success"
        size={size}
        disabled
        data-slot="completed-status"
        // It is a state, not a disabled command, so it keeps full color.
        className={cn("disabled:opacity-100 data-disabled:opacity-100", className)}
      >
        {content}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="success"
            size={size}
            disabled={disabled}
            aria-label={`${typeof label === "string" ? label : "완료"}, ${menuLabel}`}
            data-slot="completed-status"
            className={className}
          />
        }
      >
        {content}
        <ChevronDownIcon data-icon="inline-end" className="size-3" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-max">
        {menu}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
