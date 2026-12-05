"use client"

import { usePagePortalVisibility } from "@/components/emr/page-loading-boundary"

import * as React from "react"
import { useModuleSidePanel, useModuleSidePanelPopupActions } from "@/components/emr/module-side-panel-context"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/clinical/button"
import { CloseIcon } from "@/components/icons"

type DialogMotion = "default" | "none"

function Dialog({ actionsRef, onOpenChange, ...props }: DialogPrimitive.Root.Props) {
  const panelActions = useModuleSidePanelPopupActions<DialogPrimitive.Root.Actions>(actionsRef);
  const handleOpenChange: NonNullable<DialogPrimitive.Root.Props["onOpenChange"]> = (open, details) => {
    const target = details.event.target;
    if (!open && details.reason === "escape-key" && target instanceof Element && target.matches('[data-ui-sdk-search-input][aria-expanded="true"]')) {
      // SDK suggestions are outside Base's popup tree. Let their own Escape
      // listener run before a later Escape can dismiss the enclosing dialog.
      details.cancel();
      details.allowPropagation();
      return;
    }
    onOpenChange?.(open, details);
  };
  return <DialogPrimitive.Root actionsRef={panelActions} onOpenChange={handleOpenChange} data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  const visibility = usePagePortalVisibility();
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} {...visibility} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  motion = "default",
  ...props
}: DialogPrimitive.Backdrop.Props & {
  motion?: DialogMotion
}) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-scrim",
        // Transitions, not keyframes: a dialog closed while it opens turns back from where it is.
        motion === "none"
          ? "transition-none"
          : "transition-opacity duration-(--motion-panel-enter) ease-(--ease-standard) data-ending-style:opacity-0 data-ending-style:duration-(--motion-panel-exit) data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  motion = "default",
  overlayClassName,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  motion?: DialogMotion
  overlayClassName?: string
  showCloseButton?: boolean
}) {
  const panel = useModuleSidePanel();
  return (
    <DialogPortal>
      <DialogOverlay className={overlayClassName} motion={motion} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        data-module-side-panel-owner={panel?.ownerId}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-(--radius-panel) border border-line bg-surface-panel p-5 type-body text-fg shadow-xl outline-none sm:max-w-sm",
          // The dialog grows from the middle of the screen, because no trigger anchors it.
          motion === "none"
            ? "transition-none"
            : "transition-[opacity,scale] duration-(--motion-panel-enter) ease-(--ease-standard) data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-(--motion-panel-exit) data-starting-style:scale-[0.98] data-starting-style:opacity-0",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2"
                size="icon-sm"
              />
            }
          >
            <CloseIcon
            />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "type-title-sm font-semibold",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "type-body text-fg-secondary *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-fg",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
