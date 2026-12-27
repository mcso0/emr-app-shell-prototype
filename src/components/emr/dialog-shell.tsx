"use client";

import { Children, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { CdsActionsXIcon } from "@/components/cds-icons/actions-and-controls";
import { Button } from "@/components/clinical/button";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

/**
 * Dialog sizes follow how much the dialog holds (docs/design/system/dialog-shell-rules.md):
 * - `confirm` (S, 420): a title, or a title and a one- or two-line note. No body box, no footer divider.
 * - `form` (M, 560): title and note plus a table, cards, a pick list or a short input.
 * - `wide-form` (L, 720): the same with a table of five or more columns or a two-column form.
 * - `workspace` (XL, up to 1200): an exception for work that must stay in a dialog. Prefer a side panel.
 */
export type EmrDialogShellVariant =
  | "confirm"
  | "form"
  | "wide-form"
  | "workspace"
  | "registration-form"
  | "registration-confirm";

type EmrDialogShellLayout = {
  contentClassName: string;
  headerClassName: string;
  bodyClassName: string;
  footerClassName: string;
};

export const emrDialogShellLayouts = {
  confirm: {
    // A short decision: the footer sits right under the note, with no divider and no empty body box.
    contentClassName: "gap-0 overflow-hidden p-0 sm:max-w-[420px]",
    headerClassName: "px-6 pb-0 pt-6",
    bodyClassName: "px-6 pb-0 pt-4",
    footerClassName:
      "-mx-0 -mb-0 items-center justify-end rounded-none border-0 bg-transparent p-6 sm:justify-end",
  },
  form: {
    contentClassName:
      "grid max-h-[calc(100vh-5rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[560px]",
    headerClassName: "border-b border-[var(--emr-border-default)] px-6 pb-4 pt-6",
    bodyClassName: "min-h-0 overflow-y-auto px-6 py-5",
    footerClassName:
      "-mx-0 -mb-0 items-center justify-end rounded-none border-t bg-[var(--emr-surface-panel)] px-6 py-4 sm:justify-end",
  },
  "wide-form": {
    contentClassName:
      "grid max-h-[calc(100vh-5rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[720px]",
    headerClassName: "border-b border-[var(--emr-border-default)] px-8 pb-4 pt-7",
    bodyClassName: "min-h-0 overflow-y-auto px-8 py-6",
    footerClassName:
      "-mx-0 -mb-0 items-center justify-end rounded-none border-t bg-[var(--emr-surface-panel)] px-8 py-4 sm:justify-end",
  },
  workspace: {
    contentClassName:
      "grid h-[85vh] max-h-[85vh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[min(1200px,calc(100vw-4rem))]",
    headerClassName: "border-b border-[var(--emr-border-default)] px-8 pb-4 pt-7",
    bodyClassName: "min-h-0 overflow-y-auto px-8 py-6",
    footerClassName:
      "-mx-0 -mb-0 items-center justify-end rounded-none border-t bg-[var(--emr-surface-panel)] px-8 py-4 sm:justify-end",
  },
  "registration-form": {
    contentClassName:
      "grid h-[min(768px,calc(100vh-5rem))] max-h-[min(768px,calc(100vh-5rem))] grid-rows-[auto_minmax(0,1fr)_64px] gap-0 overflow-hidden p-0 sm:max-w-[440px]",
    headerClassName: "px-4 pb-0 pt-4",
    bodyClassName: "min-h-0 overflow-y-auto px-4 pb-0 pt-3",
    footerClassName:
      "-mx-0 -mb-0 min-h-16 flex-row flex-nowrap items-center justify-between rounded-none border-t bg-[var(--emr-surface-panel)] px-4 py-4 sm:justify-between",
  },
  "registration-confirm": {
    contentClassName:
      "grid h-[min(292px,calc(100vh-5rem))] max-h-[min(292px,calc(100vh-5rem))] grid-rows-[auto_minmax(0,1fr)_64px] gap-0 overflow-hidden p-0 sm:max-w-[440px]",
    headerClassName: "px-4 pb-0 pt-4",
    bodyClassName: "min-h-0 overflow-y-auto px-4 pb-0 pt-3",
    footerClassName:
      "-mx-0 -mb-0 min-h-16 flex-row flex-nowrap items-center justify-between rounded-none border-t bg-[var(--emr-surface-panel)] px-4 py-4 sm:justify-between",
  },
} as const satisfies Record<EmrDialogShellVariant, EmrDialogShellLayout>;

export type EmrDialogShellProps = Omit<
  ComponentPropsWithoutRef<typeof DialogContent>,
  "children" | "title"
> & {
  title: ReactNode;
  variant?: EmrDialogShellVariant;
  children?: ReactNode;
  description?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  footer?: ReactNode;
  footerMeta?: ReactNode;
  bodyClassName?: string;
  /** Fades the end of a scrolling body while more content is below. Not used with `bodyClassName`. */
  fadeBodyEnd?: boolean;
  headerClassName?: string;
  footerClassName?: string;
  closeAriaLabel?: string;
};

export function EmrDialogShell({
  bodyClassName,
  children,
  className,
  closeAriaLabel = "다이얼로그 닫기",
  description,
  fadeBodyEnd = false,
  footer,
  footerClassName,
  footerMeta,
  headerClassName,
  primaryAction,
  secondaryAction,
  showCloseButton = true,
  title,
  variant = "confirm",
  ...props
}: EmrDialogShellProps) {
  const layout = emrDialogShellLayouts[variant];
  const hasStructuredFooter = footerMeta || secondaryAction || primaryAction;
  const hasFooter = footer !== undefined && footer !== null ? true : Boolean(hasStructuredFooter);

  return (
    <DialogContent
      {...props}
      data-variant={variant}
      showCloseButton={false}
      className={cn(layout.contentClassName, className)}
    >
      <DialogHeader className={cn(layout.headerClassName, headerClassName)}>
        <div className="min-w-0">
          {/* Only the title keeps clear of the close button; the note below uses the full width. */}
          <DialogTitle className="emr-text-dialog-title pr-10 font-semibold text-[var(--emr-text-primary)]">
            {title}
          </DialogTitle>
          {description ? (
            <DialogDescription className="mt-2 break-keep leading-5 text-[var(--emr-text-tertiary)]">
              {description}
            </DialogDescription>
          ) : null}
        </div>
      </DialogHeader>
      {showCloseButton ? (
        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute right-[var(--emr-dialog-close-offset)] top-[var(--emr-dialog-close-offset)] size-8 text-[var(--emr-text-secondary)] hover:bg-[var(--emr-state-hover)]"
              aria-label={closeAriaLabel}
            />
          }
        >
          <CdsActionsXIcon className="size-4" />
        </DialogClose>
      ) : null}
      {variant === "confirm" && Children.toArray(children).length === 0 ? null : bodyClassName || !layout.bodyClassName.includes("overflow-y-auto") ? (
        // A caller that styles the body keeps its own box.
        <div className={cn(layout.bodyClassName, bodyClassName)}>{children}</div>
      ) : (
        // A scrolling default body uses the shared scroll area: its bar lies over the content and shows only the
        // thumb, so a form that grows does not get narrower when the bar appears.
        <ScrollArea
          className="min-h-0"
          viewportClassName={cn(layout.bodyClassName.replace("min-h-0 overflow-y-auto ", ""), fadeBodyEnd && "scroll-fade-y [--scroll-fade-t-size:0px]")}
        >
          {children}
        </ScrollArea>
      )}
      {hasFooter ? (
        <DialogFooter className={cn(layout.footerClassName, footerClassName)}>
          {footer ?? (
            <>
              {footerMeta ? (
                <div className="min-w-0 flex-1 text-sm leading-5 text-[var(--emr-text-tertiary)]">
                  {footerMeta}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {secondaryAction}
                {primaryAction}
              </div>
            </>
          )}
        </DialogFooter>
      ) : null}
    </DialogContent>
  );
}
