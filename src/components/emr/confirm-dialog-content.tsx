"use client";

import { Children, type ComponentProps, type ReactNode } from "react";
import { CdsActionsXIcon } from "@/components/cds-icons/actions-and-controls";
import { Button } from "@/components/clinical/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type EmrConfirmDialogPresentationProps = Pick<
  ComponentProps<typeof DialogContent>,
  "finalFocus" | "motion" | "overlayClassName"
>;

type EmrConfirmDialogContentProps = {
  cancelLabel: string;
  /** Extra content between the description and the footer, such as a short list the decision depends on. */
  children?: ReactNode;
  confirmLabel: string;
  description: ReactNode;
  title: ReactNode;
  className?: string;
  closeAriaLabel?: string;
  confirmDisabled?: boolean;
  /** The confirm action is running: the button is disabled and shows a spinner after its label. */
  confirmPending?: boolean;
  confirmButtonVariant?: ComponentProps<typeof Button>["variant"];
  onCancel: () => void;
  onConfirm: () => void;
  /** A third choice between cancel and confirm. It is an outline button, like cancel. */
  secondaryAction?: { label: string; onClick: () => void };
} & EmrConfirmDialogPresentationProps;

export function EmrConfirmDialogContent({
  cancelLabel,
  children,
  className,
  closeAriaLabel = "확인 다이얼로그 닫기",
  confirmDisabled = false,
  confirmPending = false,
  confirmButtonVariant,
  confirmLabel,
  description,
  finalFocus,
  motion,
  onCancel,
  onConfirm,
  overlayClassName,
  secondaryAction,
  title,
}: EmrConfirmDialogContentProps) {
  // Without extra content this is the small S dialog (title and note, buttons right under it). With content the
  // decision needs to read, it is the M dialog: dividers around a body that scrolls on its own.
  const hasContent = Children.toArray(children).length > 0;
  return (
    <DialogContent
      data-size={hasContent ? "m" : "s"}
      className={cn(
        hasContent
          ? "grid max-h-[calc(100vh-5rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[560px]"
          : "gap-0 overflow-hidden p-0 sm:max-w-[420px]",
        className,
      )}
      finalFocus={finalFocus}
      motion={motion}
      overlayClassName={overlayClassName}
      showCloseButton={false}
    >
      <DialogHeader
        className={hasContent ? "border-b border-[var(--emr-border-default)] px-6 pb-4 pt-6" : "px-6 pb-0 pt-6"}
      >
        <div className="min-w-0 pr-10">
          <DialogTitle className="emr-text-dialog-title font-semibold text-[var(--emr-text-primary)]">
            {title}
          </DialogTitle>
        </div>
        <DialogDescription className="mt-0 break-keep leading-5 text-[var(--emr-text-tertiary)]">
          {description}
        </DialogDescription>
      </DialogHeader>
      {hasContent ? <div className="min-h-0 overflow-y-auto px-6 py-5">{children}</div> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute right-[var(--emr-dialog-close-offset)] top-[var(--emr-dialog-close-offset)] size-8 text-[var(--emr-text-secondary)] hover:bg-[var(--emr-state-hover)]"
        aria-label={closeAriaLabel}
        onClick={onCancel}
      >
        <CdsActionsXIcon className="size-4" />
      </Button>
      <DialogFooter
        className={cn(
          "-mx-0 -mb-0 items-center justify-end rounded-none sm:justify-end",
          hasContent ? "border-t bg-[var(--emr-surface-panel)] px-6 py-4" : "border-0 bg-transparent p-6",
        )}
      >
        <Button variant="outline" onClick={onCancel}>
          {cancelLabel}
        </Button>
        {secondaryAction ? (
          <Button variant="outline" onClick={secondaryAction.onClick}>
            {secondaryAction.label}
          </Button>
        ) : null}
        <Button
          variant={confirmButtonVariant}
          disabled={confirmDisabled}
          pending={confirmPending}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
