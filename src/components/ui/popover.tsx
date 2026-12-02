"use client"

import { usePagePortalVisibility } from "@/components/emr/page-loading-boundary"

import * as React from "react"
import { useModuleSidePanel, useModuleSidePanelPopupActions } from "@/components/emr/module-side-panel-context"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { cn } from "@/lib/utils"

function Popover({ actionsRef, ...props }: PopoverPrimitive.Root.Props) {
  const panelActions = useModuleSidePanelPopupActions<PopoverPrimitive.Root.Actions>(actionsRef);
  return <PopoverPrimitive.Root actionsRef={panelActions} data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  const panel = useModuleSidePanel();
  const visibility = usePagePortalVisibility();
  return (
    <PopoverPrimitive.Portal {...visibility}>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="isolate z-[80]"
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          data-module-side-panel-owner={panel?.ownerId}
          className={cn(
            "z-50 type-dense flex w-72 max-w-(--available-width) origin-(--transform-origin) flex-col gap-2 rounded-(--radius-control) border border-line bg-surface-panel p-3 text-fg shadow-md outline-none transition-[opacity,scale] duration-(--motion-panel-enter) ease-(--ease-standard) data-ending-style:scale-95 data-ending-style:opacity-0 data-ending-style:duration-(--motion-panel-exit) data-starting-style:scale-95 data-starting-style:opacity-0",
            className
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-0.5", className)}
      {...props}
    />
  )
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn("type-body font-semibold", className)}
      {...props}
    />
  )
}

function PopoverDescription({
  className,
  ...props
}: PopoverPrimitive.Description.Props) {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn("text-fg-secondary", className)}
      {...props}
    />
  )
}

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
}
