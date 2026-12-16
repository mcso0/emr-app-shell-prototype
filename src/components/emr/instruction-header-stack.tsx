"use client";

import type { ReactNode } from "react";
import { CdsContentLink2Icon } from "@/components/cds-icons/content-and-editor";
import { CdsFilesFileTextIcon, CdsFilesMoreHorizontalIcon } from "@/components/cds-icons/files-and-layout";
import { CdsPeopleUserIcon } from "@/components/cds-icons/people-and-places";
import { CdsUtilitiesHistoryIcon } from "@/components/cds-icons/utilities-and-misc";
import { DownloadIcon, PrinterIcon } from "@/components/icons";
import { EmrPageHeader } from "@/components/emr/page-header";
import { Button } from "@/components/clinical/button";
import { Separator } from "@/components/clinical/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatOperatingShortTime } from "@/lib/emr-domain/demo-date";
import { cn } from "@/lib/utils";

type EmrInstructionHeaderStackProps = {
  titleBar: ReactNode;
  orderInfo: ReactNode;
  filters?: ReactNode;
  className?: string;
  chartAligned?: boolean;
  resultDivider?: boolean;
};

type EmrInstructionTitleBarProps = {
  actions?: ReactNode;
  actionsClassName?: string;
  badge?: ReactNode;
  className?: string;
  icon?: ReactNode;
  title: ReactNode;
  titleClassName?: string;
};

type EmrInstructionHistoryToggleProps = {
  ariaLabelPrefix: string;
  controls: string;
  disabled?: boolean;
  expanded: boolean;
  onClick: () => void;
  tooltipLabel: string;
};

export function EmrInstructionTitleBar({
  actions,
  actionsClassName,
  badge,
  className,
  icon,
  title,
  titleClassName,
}: EmrInstructionTitleBarProps) {
  return (
    <EmrPageHeader
      actions={actions}
      actionsClassName={cn("ml-auto gap-2", actionsClassName)}
      badge={badge}
      className={cn(
        "min-h-12 flex-wrap gap-x-4 gap-y-2 py-2.5 [&>div:first-child]:gap-2",
        className,
      )}
      icon={icon}
      title={title}
      titleClassName={cn(
        "text-base leading-6 tracking-normal text-foreground",
        titleClassName,
      )}
    />
  );
}

export function EmrInstructionHistoryToggle({
  ariaLabelPrefix,
  controls,
  disabled = false,
  expanded,
  onClick,
  tooltipLabel,
}: EmrInstructionHistoryToggleProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="size-[var(--clair-control-height-xs)] bg-card shadow-[var(--clair-shadow-xs)] data-[state=on]:border-[var(--clair-color-atomic-black-alpha-16)] data-[state=on]:bg-[var(--emr-state-selected)] data-[state=on]:hover:bg-[var(--emr-state-selected)] data-[state=on]:text-[var(--emr-text-primary)] [&_svg]:size-3.5"
            aria-label={`${ariaLabelPrefix} 패널 ${expanded ? "접기" : "열기"}`}
            aria-controls={controls}
            aria-expanded={expanded}
            aria-pressed={expanded}
            disabled={disabled}
            data-state={expanded ? "on" : "off"}
            onClick={onClick}
          >
            <CdsUtilitiesHistoryIcon className="size-3.5" />
          </Button>
        }
      />
      <TooltipContent side="bottom" sideOffset={6}>
        {tooltipLabel}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * The document menu uses the supplied actions or the default output placeholders.
 * With `onOpenChart` and `onCopyLink`, those items come first, as in the 조제/처치 지시서 menu.
 */
export function EmrInstructionOutputMenu({
  children,
  copyLinkLabel = "링크 복사",
  onCopyLink,
  onOpenChart,
}: {
  children?: ReactNode;
  copyLinkLabel?: string;
  onCopyLink?: () => void;
  /** Opens the order's chart in another tab and highlights the order there. */
  onOpenChart?: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-[var(--emr-text-secondary)]"
            aria-label="문서 추가 작업"
            data-testid="instruction-output-menu-trigger"
          />
        }
      >
        <CdsFilesMoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {onOpenChart ? (
          <DropdownMenuItem className="h-8 gap-2 text-xs" onClick={onOpenChart}>
            <CdsFilesFileTextIcon aria-hidden="true" />
            오더 차트로 이동
          </DropdownMenuItem>
        ) : null}
        {onCopyLink ? (
          <DropdownMenuItem className="h-8 gap-2 text-xs" onClick={onCopyLink}>
            <CdsContentLink2Icon aria-hidden="true" />
            {copyLinkLabel}
          </DropdownMenuItem>
        ) : null}
        {onOpenChart || onCopyLink ? <DropdownMenuSeparator /> : null}
        {children ?? (
          <>
            <DropdownMenuItem className="h-8 gap-2 text-xs" disabled>
              <DownloadIcon aria-hidden="true" />
              PDF 다운로드
            </DropdownMenuItem>
            <DropdownMenuItem className="h-8 gap-2 text-xs" disabled>
              <PrinterIcon aria-hidden="true" />
              출력하기
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Header time for a work document: the start time once work started, otherwise the request time.
 * Returns null when neither time is known.
 */
export function getEmrDocumentHeaderMeta(
  startLabel: string,
  startedAt?: string | null,
  requestedAt?: string | null,
) {
  const started = startedAt ? formatOperatingShortTime(startedAt) : "-";
  if (started !== "-") return <EmrDocumentHeaderMeta label={startLabel} time={started} />;
  const requested = requestedAt ? formatOperatingShortTime(requestedAt) : "-";
  return requested !== "-" ? <EmrDocumentHeaderMeta label="요청 일시" time={requested} /> : null;
}

const documentHeaderSeparator = (
  <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
);

/** "○○ 시작 일시 HH:MM" text shown before the assignee in a document header. */
export function EmrDocumentHeaderMeta({ label, time }: { label: string; time: string }) {
  return (
    <span
      data-slot="document-header-meta"
      className="shrink-0 whitespace-nowrap text-[13px] font-medium leading-[18px] text-[var(--emr-text-secondary)]"
    >
      {label} {time}
    </span>
  );
}

/** Icon and name of a document header assignee, for a chip or a menu trigger. */
export function EmrDocumentAssigneeLabel({ name }: { name: ReactNode }) {
  return (
    <>
      <CdsPeopleUserIcon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{name}</span>
    </>
  );
}

/** Classes for an outline SM Button used as the assignee menu trigger. */
export const emrDocumentAssigneeTriggerClassName = "min-w-0 gap-1.5 bg-card px-2";

/** Read-only assignee chip of a document header. */
export function EmrDocumentAssigneeChip({ name, className }: { name: ReactNode; className?: string }) {
  return (
    <span
      data-slot="document-assignee-chip"
      className={cn(
        "inline-flex h-7 min-w-0 items-center gap-1.5 rounded-lg border border-input bg-card px-2 text-xs font-medium text-foreground",
        className,
      )}
    >
      <EmrDocumentAssigneeLabel name={name} />
    </span>
  );
}

/**
 * Right side of a document header, shared by 차트, 조제/처치, 임상병리, 영상, 수납:
 * `meta | assignee · supporting actions | primary action`.
 */
export function EmrDocumentHeaderActions({
  assignee,
  children,
  meta,
  primary,
}: {
  assignee?: ReactNode;
  children?: ReactNode;
  meta?: ReactNode;
  primary?: ReactNode;
}) {
  return (
    <div data-slot="document-header-actions" className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
      {meta}
      {meta && assignee ? documentHeaderSeparator : null}
      {assignee}
      {children}
      {primary ? (
        <>
          {documentHeaderSeparator}
          {primary}
        </>
      ) : null}
    </div>
  );
}

export function EmrInstructionHeaderStack({
  titleBar,
  orderInfo,
  filters,
  className,
  chartAligned = false,
  resultDivider = false,
}: EmrInstructionHeaderStackProps) {
  return (
    <div data-slot="instruction-header-stack" className={cn("flex shrink-0 flex-col", className)}>
      {titleBar ? <div data-slot="instruction-header-title-bar">{titleBar}</div> : null}
      <div data-slot="instruction-header-order-info" className={cn(chartAligned ? "px-4" : titleBar ? "mt-3" : undefined)}>
        {orderInfo}
      </div>
      {filters ? (
        <div data-slot="instruction-header-filters" className={cn("mt-3", chartAligned && "px-4")}>
          {filters}
        </div>
      ) : null}
      {resultDivider ? (
        <div
          data-slot="instruction-header-result-divider"
          className="mt-3 h-px w-full shrink-0 bg-[var(--emr-border-subtle)]"
        />
      ) : null}
    </div>
  );
}
