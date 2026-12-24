"use client";

import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import { EmrCompletedStatusButton } from "@/components/emr/completed-status-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type LabImagingStatusActionProps<TStatus extends string> = {
  activeLabel: string;
  activeStatus: TStatus;
  completeLabel: string;
  completedStatus: TStatus;
  menuAriaLabel: string;
  requestedStatus: TStatus;
  status: TStatus;
  onCancelAssignment: () => void;
  onComplete: () => void;
  onStart: () => void;
};

export function LabImagingStatusAction<TStatus extends string>({
  activeLabel,
  activeStatus,
  completeLabel,
  completedStatus,
  menuAriaLabel,
  requestedStatus,
  status,
  onCancelAssignment,
  onComplete,
  onStart,
}: LabImagingStatusActionProps<TStatus>) {
  if (status === completedStatus) {
    // The same green completed status as dispensing and treatment.
    return <EmrCompletedStatusButton label={completeLabel} />;
  }

  if (status === activeStatus) {
    return (
      <ButtonGroup aria-label={menuAriaLabel}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="border-r-transparent border-[var(--emr-status-info-border)] bg-[var(--emr-status-info-bg)] text-primary"
        >
          {activeLabel}
        </Button>
        <ButtonGroupSeparator className="border-[var(--emr-status-info-border)]" />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={`${menuAriaLabel} 열기`}
                variant="outline"
                size="icon-sm"
                className="border-l-transparent border-[var(--emr-status-info-border)] bg-[var(--emr-status-info-bg)] text-primary"
              />
            }
          >
            <ChevronDownIcon className="size-3" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem className="h-8 cursor-pointer" onClick={onComplete}>
              <CheckIcon className="size-3" />
              {completeLabel}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-8 cursor-pointer" onClick={onCancelAssignment}>
              담당취소
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>
    );
  }

  if (status === requestedStatus) {
    return (
      <Button type="button" size="sm" onClick={onStart}>
        담당하기
        <ChevronDownIcon data-icon="inline-end" />
      </Button>
    );
  }

  return null;
}
