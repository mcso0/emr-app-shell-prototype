"use client";

import {
  emrTableDensityOptions,
  type EmrTableDensity,
} from "@/components/emr/table-density";
import { CdsContentAlignJustifyIcon } from "@/components/cds-icons";
import { ChevronDownIcon } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/clinical/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type EmrTableDensitySelectorProps = {
  value: EmrTableDensity;
  onValueChange: (value: EmrTableDensity) => void;
  className?: string;
  label?: string;
  /** For toolbars without room for the label: a 28px icon button with a tooltip. */
  iconOnly?: boolean;
};

export function EmrTableDensitySelector({
  value,
  onValueChange,
  className,
  label = "테이블 보기 밀도",
  iconOnly = false,
}: EmrTableDensitySelectorProps) {
  const selectedOption = emrTableDensityOptions.find(
    (option) => option.value === value,
  );

  if (!selectedOption) return null;

  return (
    <DropdownMenu>
      <Tooltip disabled={!iconOnly}>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size={iconOnly ? "icon-sm" : "sm"}
                  aria-label={`${label}: ${selectedOption.label}`}
                  className={cn(
                    "shrink-0 rounded-lg bg-[var(--clair-color-atomic-common-100)] shadow-[var(--clair-shadow-xs)]",
                    !iconOnly && "h-8 min-h-8 px-3 py-1.5",
                    !iconOnly && className,
                  )}
                />
              }
            />
          }
        >
          {iconOnly ? (
            <CdsContentAlignJustifyIcon aria-hidden="true" />
          ) : (
            <>
              {selectedOption.label}
              <ChevronDownIcon data-icon="inline-end" />
            </>
          )}
        </TooltipTrigger>
        <TooltipContent side="bottom">{`간격: ${selectedOption.label}`}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-28">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(nextValue) =>
            onValueChange(nextValue as EmrTableDensity)
          }
        >
          {emrTableDensityOptions.map((option) => {
            return (
              <DropdownMenuRadioItem key={option.value} value={option.value}>
                {option.label}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
