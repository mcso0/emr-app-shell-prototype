"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { Separator } from "@/components/clinical/separator";
import { EmrDocumentAssigneeChip } from "@/components/emr/instruction-header-stack";
import { AnimalPatientAvatar } from "@/components/emr/animal-patient-avatar";
import { CdsNavigationMinimize2Icon } from "@/components/cds-icons/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/clinical/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Who and which chart the maximized panel belongs to, shown in its top row. */
export type ChartPanelMaximizeContext = {
  patientName: string;
  patientMeta: string;
  patientAvatarSrc?: string;
  chartDate: string;
  visitLabel: string;
  doctorName: string;
};

export function isSameChartPanelMaximizeContext(
  previous: ChartPanelMaximizeContext,
  next: ChartPanelMaximizeContext,
) {
  return (
    previous.patientName === next.patientName &&
    previous.patientMeta === next.patientMeta &&
    previous.patientAvatarSrc === next.patientAvatarSrc &&
    previous.chartDate === next.chartDate &&
    previous.visitLabel === next.visitLabel &&
    previous.doctorName === next.doctorName
  );
}

const TRIGGER_SELECTOR = "[data-chart-panel-maximize-trigger]";
const MINIMIZE_SELECTOR = "[data-chart-panel-minimize]";

/**
 * 패널 크게 보기: shows one chart panel in a full-screen modal without rebuilding it.
 *
 * The panel always renders into one fixed element (`host`). That element sits in the
 * chart at rest and inside the modal while maximized, so the panel keeps everything it
 * holds: text being typed, pending saves, table selection, open requests. Moving the
 * panel's own elements instead would detach them from React's event handling, and
 * rendering the panel in a second place would rebuild it.
 */
export function ChartPanelMaximize({
  children,
  maximized,
  onEscape,
  onMaximizedChange,
  title,
}: {
  children: ReactNode;
  maximized: boolean;
  /** Return true when the panel used this Escape itself (for example to close its own side column). */
  onEscape?: () => boolean;
  onMaximizedChange: (maximized: boolean) => void;
  /** Panel name read to assistive technology as the modal's title. */
  title: string;
}) {
  const [host] = useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const element = document.createElement("div");
    element.dataset.slot = "chart-panel-maximize-host";
    element.className = "contents";
    return element;
  });
  const inlineSlotRef = useRef<HTMLDivElement>(null);
  const [modalSlot, setModalSlot] = useState<HTMLDivElement | null>(null);
  const placedInModalRef = useRef(false);

  useLayoutEffect(() => {
    const target = maximized ? modalSlot : inlineSlotRef.current;
    if (!host || !target || host.parentElement === target) return;
    // A moved element loses the scroll position of everything inside it.
    const scrolled = Array.from(host.querySelectorAll<HTMLElement>("*"))
      .filter((node) => node.scrollTop > 0 || node.scrollLeft > 0)
      .map((node) => [node, node.scrollTop, node.scrollLeft] as const);
    target.appendChild(host);
    for (const [node, top, left] of scrolled) {
      node.scrollTop = top;
      node.scrollLeft = left;
    }
    const wasInModal = placedInModalRef.current;
    placedInModalRef.current = maximized;
    if (maximized === wasInModal) return;
    // The control that was pressed is replaced by its counterpart, so focus follows it.
    host
      .querySelector<HTMLElement>(maximized ? MINIMIZE_SELECTOR : TRIGGER_SELECTOR)
      ?.focus({ preventScroll: true });
  }, [host, maximized, modalSlot]);

  const handleOpenChange = useCallback<
    NonNullable<React.ComponentProps<typeof Dialog>["onOpenChange"]>
  >(
    (open, details) => {
      if (open) return;
      if (details.reason === "escape-key") {
        // Menus, popovers and dialogs opened from the panel are not this modal's
        // children in React, so the library cannot tell that one of them already
        // used this Escape. They mark the event as handled; honor that here.
        if (details.event.defaultPrevented || onEscape?.()) {
          details.cancel();
          return;
        }
      }
      onMaximizedChange(false);
    },
    [onEscape, onMaximizedChange],
  );

  return (
    <>
      <div
        ref={inlineSlotRef}
        data-slot="chart-panel-maximize-slot"
        className="contents"
      />
      {host ? createPortal(children, host) : null}
      <Dialog
        open={maximized}
        onOpenChange={handleOpenChange}
        disablePointerDismissal
        modal
      >
        <DialogContent
          motion="none"
          showCloseButton={false}
          overlayClassName="bg-transparent"
          data-slot="chart-panel-maximized"
          // Focus moves to the 작게 보기 button once the panel is placed in the modal.
          initialFocus={false}
          finalFocus={false}
          className="left-0 top-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-[var(--emr-surface-workspace)] p-0 shadow-none sm:max-w-none"
        >
          <DialogTitle className="sr-only">{`${title} 크게 보기`}</DialogTitle>
          <div
            ref={setModalSlot}
            data-slot="chart-panel-maximized-slot"
            className="flex min-h-0 flex-1 flex-col"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The 48px top row of a maximized panel: what is open, whose chart it is, and the way back. */
export function ChartPanelMaximizedHeader({
  actions,
  context,
  onMinimize,
  title,
  viewToggle,
}: {
  /** The panel's own header actions, moved up from its 38px header. */
  actions?: ReactNode;
  context: ChartPanelMaximizeContext;
  onMinimize: () => void;
  title: string;
  viewToggle?: ReactNode;
}) {
  return (
    <header
      data-slot="chart-panel-maximized-header"
      className="flex h-12 min-h-12 shrink-0 items-center justify-between gap-4 px-4 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-2">
        <h2 className="whitespace-nowrap text-base font-semibold leading-6 text-foreground">
          {title}
        </h2>
        <Separator
          orientation="vertical"
          className="mx-1 h-4 data-vertical:self-center"
        />
        <AnimalPatientAvatar
          alt={context.patientName}
          src={context.patientAvatarSrc}
          size="table"
          className="!size-6"
        />
        <span className="whitespace-nowrap emr-text-dense font-semibold text-[var(--emr-text-primary)]">
          {context.patientName}
        </span>
        <span className="truncate emr-text-dense text-[var(--emr-text-secondary)]">
          {context.patientMeta}
        </span>
        <Separator
          orientation="vertical"
          className="mx-1 h-4 data-vertical:self-center"
        />
        <span className="whitespace-nowrap emr-text-dense font-medium text-[var(--emr-text-secondary)]">
          차트 {context.chartDate}
        </span>
        <Badge variant="outline" size="md" className="rounded-full px-2">
          {context.visitLabel}
        </Badge>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <EmrDocumentAssigneeChip name={context.doctorName} />
        <Separator
          orientation="vertical"
          className="h-4 data-vertical:self-center"
        />
        {viewToggle}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-card"
                data-chart-panel-minimize="true"
                onClick={onMinimize}
              />
            }
          >
            <CdsNavigationMinimize2Icon data-icon="inline-start" />
            작게 보기
          </TooltipTrigger>
          <TooltipContent side="bottom">원래 화면으로 돌아가기 (Esc)</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}

/** Spacing around the panel card while it fills the modal below the top row. */
export const chartPanelMaximizedBodyClassName =
  "flex min-h-0 flex-1 flex-col gap-2 px-4 pb-4";
