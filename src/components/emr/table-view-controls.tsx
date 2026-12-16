"use client";

import type { ReactElement, ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * 28px card-header table tools (filter, sort, density, history) shared by the
 * imaging/lab Order card and the 조제/처치 지시서 card.
 */
export const emrTableHeaderToolClassName =
  "h-7 min-h-7 gap-1 rounded-[8px] bg-card px-2 py-1 text-xs font-medium leading-4 tracking-[0.3px] shadow-[var(--clair-shadow-xs)] [&_svg]:!size-3";

/** Density selector sized to the same 28px header tool row. */
export const emrTableHeaderDensityClassName =
  "h-7 min-h-7 rounded-[8px] px-2 py-1 text-xs leading-4 tracking-[0.3px] [&>svg]:!size-3";

/**
 * Radio menu for a card header's table view controls (filter, sort). A single group of choices
 * needs no title: the trigger already says 필터 or 정렬, so `label` only names the menu for
 * assistive technology. Options with no matching rows can be disabled.
 */
export function EmrTableViewChoiceMenu({
  label,
  onChange,
  options,
  trigger,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: Array<{ label: ReactNode; value: string; disabled?: boolean }>;
  trigger: ReactElement;
  value: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align="end" sideOffset={6} className="w-max min-w-40" aria-label={label}>
        <DropdownMenuGroup>
          <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(String(next))}>
            {options.map((option) => (
              <DropdownMenuRadioItem key={option.value} value={option.value} disabled={option.disabled} closeOnClick className="min-h-8 gap-3 pl-2">
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
