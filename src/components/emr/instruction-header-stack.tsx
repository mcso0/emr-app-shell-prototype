"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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

const documentHeaderSeparator = (
  <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
);

/** One labelled value of a work document info bar. */
export type EmrDocumentInfoItem = {
  label: string;
  value: ReactNode;
};

/**
 * Info bar under a work document header, shared by 조제/처치, 임상병리, 영상, 수납:
 * labelled values split by dividers. Times such as 요청 일시 and ○○ 시작 일시 live here, not in the header.
 */
export function EmrDocumentInfoBar({
  items,
  className,
  testId,
}: {
  items: EmrDocumentInfoItem[];
  className?: string;
  testId?: string;
}) {
  return (
    <div
      data-slot="instruction-info-card"
      data-testid={testId}
      className={cn(
        "grid min-h-[72px] [grid-template-columns:repeat(auto-fit,minmax(140px,1fr))] rounded-[var(--emr-document-info-radius)] border border-[var(--emr-document-info-divider)] bg-card px-[var(--emr-document-info-padding-x)] py-[var(--emr-document-info-padding-y)]",
        className,
      )}
    >
      {items.map(({ label, value }) => (
        <div
          key={label}
          data-slot="instruction-info-card-item"
          className="min-w-0 border-r border-[var(--emr-document-info-divider)] px-[var(--clair-spacing-12)] first:pl-0 last:border-r-0 last:pr-0"
        >
          <div className="truncate emr-text-metadata font-medium text-[var(--emr-context-bar-chip-label)]">{label}</div>
          <div
            data-slot="instruction-info-card-value"
            className="mt-[var(--clair-spacing-4)] flex min-h-6 min-w-0 items-center overflow-hidden whitespace-nowrap emr-text-dense font-medium text-[var(--emr-context-bar-chip-value)]"
          >
            {typeof value === "string" || typeof value === "number" ? (
              <span className="block min-w-0 truncate">{value}</span>
            ) : (
              value
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * A labelled note line under {@link EmrDocumentInfoBar}, such as 총괄 지시사항.
 * It is part of the document, not an alert: no dismiss, one line until it is expanded.
 */
export function EmrDocumentNoteRow({
  label,
  text,
  badge,
  meta,
  actions,
  expandLabel,
  className,
  testId,
}: {
  label: ReactNode;
  text: string;
  badge?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  /** Accessible name prefix of the expand toggle, e.g. "총괄 지시사항". */
  expandLabel: string;
  className?: string;
  testId?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const textId = useId();
  useEffect(() => {
    const node = textRef.current;
    if (!node || expanded) return;
    const update = () => setOverflows(text.includes("\n") || node.scrollWidth > node.clientWidth + 1);
    const observer = new ResizeObserver(update);
    observer.observe(node);
    update();
    return () => observer.disconnect();
  }, [text, expanded]);
  return (
    <section
      data-slot="document-note-row"
      data-testid={testId}
      aria-label={typeof label === "string" ? label : undefined}
      className={cn(
        "grid grid-cols-[minmax(140px,max-content)_minmax(0,1fr)_auto] items-start gap-x-[var(--clair-spacing-12)] rounded-[var(--emr-document-info-radius)] border border-[var(--emr-document-info-divider)] bg-card px-[var(--emr-document-info-padding-x)] py-[var(--clair-spacing-8)]",
        className,
      )}
    >
      <div className="flex min-h-6 items-center emr-text-metadata font-medium text-[var(--emr-context-bar-chip-label)]">{label}</div>
      <p
        ref={textRef}
        id={textId}
        className={cn(
          "min-w-0 py-[2px] emr-text-dense font-medium text-[var(--emr-context-bar-chip-value)]",
          expanded ? "whitespace-pre-wrap break-words" : "truncate",
        )}
      >
        {text}
      </p>
      <div className="flex min-h-6 shrink-0 items-center gap-[var(--clair-spacing-8)]">
        {badge}
        {meta ? <span className="whitespace-nowrap tabular-nums emr-text-metadata text-[var(--emr-text-tertiary)]">{meta}</span> : null}
        {overflows || expanded ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-expanded={expanded}
            aria-controls={textId}
            aria-label={`${expandLabel} ${expanded ? "접기" : "펼치기"}`}
            onClick={() => setExpanded(value => !value)}
          >
            {expanded ? "접기" : "펼치기"}
          </Button>
        ) : null}
        {actions}
      </div>
    </section>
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
 * `assignee · supporting actions | primary action`. Start and request times go in the info bar
 * ({@link EmrDocumentInfoBar}), not here; `meta` is for short non-time status only.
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
