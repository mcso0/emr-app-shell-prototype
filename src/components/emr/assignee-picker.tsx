"use client";

import { useId, useMemo, useState, type ReactElement } from "react";
import { CdsPeopleUserIcon } from "@/components/cds-icons/people-and-places";
import { CheckIcon } from "@/components/icons";
import { EmrPopoverShell } from "@/components/emr/popover-shell";
import { Button } from "@/components/clinical/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  EMR_ASSIGNEE_SEARCH_THRESHOLD,
  groupEmrAssigneeOptions,
  type EmrAssigneeOption,
} from "./assignee-order";

export { EMR_ASSIGNEE_SEARCH_THRESHOLD, groupEmrAssigneeOptions, type EmrAssigneeOption };

const UNASSIGNED = "__unassigned__";
const NO_DEPARTMENT_LABEL = "기타";

/** 24px round avatar used in every assignee cell. Unassigned shows a person icon. */
export function EmrAssigneeAvatar({ name, className }: { name?: string | null; className?: string }) {
  const label = name?.trim();
  const unassigned = !label || label === "미지정";
  return (
    <Avatar size="sm" className={cn("after:border-[var(--clair-color-atomic-black-alpha-6)]", className)}>
      <AvatarFallback className="bg-[var(--clair-color-atomic-neutral-100)] font-medium text-[var(--clair-color-atomic-neutral-900)]">
        {unassigned ? (
          <CdsPeopleUserIcon aria-hidden="true" className="size-4" />
        ) : label === "미기록" ? (
          "-"
        ) : (
          label.slice(0, 1)
        )}
      </AvatarFallback>
    </Avatar>
  );
}

const avatarTriggerClassName =
  "size-6 min-w-6 rounded-full p-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** Read-only assignee cell: avatar only, name in a tooltip. */
export function EmrAssigneeIdentity({
  name,
  label = "담당자",
  tooltip,
}: {
  name?: string | null;
  label?: string;
  tooltip?: string;
}) {
  const tooltipId = useId();
  const shown = name?.trim() || "미지정";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-describedby={tooltipId}
            aria-label={`${shown} ${label}`}
            className={cn("inline-flex items-center", avatarTriggerClassName)}
            tabIndex={0}
          />
        }
      >
        <EmrAssigneeAvatar name={name} />
      </TooltipTrigger>
      <TooltipContent id={tooltipId} role="tooltip">
        {tooltip ?? shown}
      </TooltipContent>
    </Tooltip>
  );
}

type EmrAssigneePickerProps = {
  options: readonly EmrAssigneeOption[];
  /** Current assignee. Shown bold with a check; choosing it again only closes the list. */
  currentUserId?: string | null;
  /** The signed-in user, listed first as "이름(나)". */
  actorUserId?: string | null;
  /** Adds "미지정" at the top (chart planning, where nobody may be chosen yet). */
  allowUnassigned?: boolean;
  loading?: boolean;
  onSelect: (userId: string | null) => void;
  searchThreshold?: number;
};

/** The list inside the assignee popover. Same rules on 조제·처치·차트·임상·영상. */
export function EmrAssigneePickerList({
  options,
  currentUserId = null,
  actorUserId,
  allowUnassigned = false,
  loading = false,
  onSelect,
  searchThreshold = EMR_ASSIGNEE_SEARCH_THRESHOLD,
}: EmrAssigneePickerProps) {
  const { me, departments } = useMemo(
    () => groupEmrAssigneeOptions(options, actorUserId),
    [options, actorUserId],
  );
  const showSearch = options.length >= searchThreshold;
  const item = (option: EmrAssigneeOption, isMe = false) => {
    const current = option.userId === currentUserId;
    return (
      <CommandItem
        key={option.userId}
        value={`${option.displayName} ${option.title ?? ""} ${option.department ?? ""} ${option.userId}`}
        aria-current={current ? "true" : undefined}
        data-current={current ? "true" : undefined}
        className="gap-2"
        onSelect={() => onSelect(option.userId)}
      >
        <EmrAssigneeAvatar name={option.displayName} />
        <span className="min-w-0 flex-1 truncate">
          <span className={current ? "font-semibold text-fg" : "font-normal"}>
            {option.displayName}
            {isMe ? "(나)" : ""}
          </span>
          {option.title ? <span className="font-normal text-fg-tertiary"> · {option.title}</span> : null}
        </span>
        {current ? <CheckIcon aria-hidden="true" className="size-4 text-fg" /> : null}
      </CommandItem>
    );
  };
  return (
    <Command className="gap-1 bg-transparent p-0" label="담당자 검색" loop>
      {showSearch ? <CommandInput aria-label="담당자 검색" placeholder="이름·직함 검색" /> : null}
      <CommandList className="max-h-[min(20rem,50dvh)]">
        {loading ? (
          <div role="status" className="type-dense px-2 py-6 text-center text-fg-tertiary">
            담당자 불러오는 중
          </div>
        ) : (
          <>
            <CommandEmpty>{options.length ? "일치하는 담당자가 없습니다." : "선택 가능한 담당자가 없습니다."}</CommandEmpty>
            {allowUnassigned || me ? (
              <CommandGroup>
                {allowUnassigned ? (
                  <CommandItem
                    value={UNASSIGNED}
                    keywords={["미지정"]}
                    aria-current={!currentUserId ? "true" : undefined}
                    data-current={!currentUserId ? "true" : undefined}
                    className="gap-2"
                    onSelect={() => onSelect(null)}
                  >
                    <EmrAssigneeAvatar />
                    <span className={cn("flex-1", !currentUserId ? "font-semibold" : "font-normal")}>미지정</span>
                    {!currentUserId ? <CheckIcon aria-hidden="true" className="size-4 text-fg" /> : null}
                  </CommandItem>
                ) : null}
                {me ? item(me, true) : null}
              </CommandGroup>
            ) : null}
            {(allowUnassigned || me) && departments.length ? <CommandSeparator /> : null}
            {departments.map(({ department, people }) => (
              <CommandGroup key={department} heading={departments.length > 1 || department !== NO_DEPARTMENT_LABEL ? department : undefined}>
                {people.map((option) => item(option))}
              </CommandGroup>
            ))}
          </>
        )}
      </CommandList>
    </Command>
  );
}

/**
 * Assignee popover around any trigger. Use EmrAssigneeCell for table cells;
 * pass a custom trigger for header chips.
 */
export function EmrAssigneePicker({
  trigger,
  onOpenChange,
  disabled,
  align = "end",
  ...listProps
}: EmrAssigneePickerProps & {
  trigger: ReactElement;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = useState(false);
  const change = (next: boolean) => {
    if (disabled && next) return;
    setOpen(next);
    onOpenChange?.(next);
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger render={trigger} />
      <EmrPopoverShell
        align={align}
        aria-label="담당자 선택"
        bodyClassName="gap-1 p-1"
        sideOffset={4}
        width="md"
        data-testid="emr-assignee-picker"
      >
        <EmrAssigneePickerList
          {...listProps}
          onSelect={(userId) => {
            change(false);
            if (userId !== (listProps.currentUserId ?? null)) listProps.onSelect(userId);
          }}
        />
      </EmrPopoverShell>
    </Popover>
  );
}

/**
 * Assignee table cell: 24px round avatar only, name in a tooltip, round hover.
 * Opens the shared assignee picker when editable.
 */
export function EmrAssigneeCell({
  name,
  label,
  disabled,
  pending,
  disabledReason,
  ...pickerProps
}: Omit<Parameters<typeof EmrAssigneePicker>[0], "trigger"> & {
  /** Current assignee name; empty means 미지정. */
  name?: string | null;
  /** Accessible name of the trigger, e.g. "피모벤단 1.25mg 정 담당자". */
  label: string;
  pending?: boolean;
  /** Tooltip text when the cell cannot be changed. */
  disabledReason?: string;
}) {
  const shown = name?.trim() || "미지정";
  return (
    <Tooltip>
      <EmrAssigneePicker
        {...pickerProps}
        disabled={disabled || pending}
        trigger={
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className={avatarTriggerClassName}
                aria-label={`${label} ${shown}`}
                aria-busy={pending || undefined}
                disabled={disabled || pending}
                data-row-interactive="true"
              />
            }
          >
            <EmrAssigneeAvatar name={name} />
          </TooltipTrigger>
        }
      />
      <TooltipContent role="tooltip">
        {pending ? "저장 중" : disabled && disabledReason ? disabledReason : shown}
      </TooltipContent>
    </Tooltip>
  );
}
