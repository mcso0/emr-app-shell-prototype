"use client"

import { usePagePortalVisibility } from "@/components/emr/page-loading-boundary"

import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"

import { cn } from "@/lib/utils"
import { ChevronDownIcon, ChevronUpIcon } from "@/components/icons"
import { Check, ChevronDown } from "lucide-react"

const Select = SelectPrimitive.Root

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1", className)}
      {...props}
    />
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex flex-1 text-left", className)}
      {...props}
    />
  )
}

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: "sm" | "default" | "lg" | "xl"
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        // The open source select trigger look. CLAiR keeps the composable parts and the width of the caller.
        "flex w-fit items-center justify-between rounded-(--radius-control) border border-line-control bg-surface-panel text-left text-fg whitespace-nowrap outline-none select-none transition-colors duration-(--motion-fast) focus-visible:border-focus focus-visible:focus-ring-inset aria-expanded:border-focus aria-invalid:border-fg-danger disabled:cursor-not-allowed disabled:bg-surface-disabled disabled:text-fg-disabled data-disabled:cursor-not-allowed data-disabled:bg-surface-disabled data-disabled:text-fg-disabled data-placeholder:text-fg-placeholder *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        size === "sm"
          ? "type-dense h-(--control-sm) gap-1 px-2 [&_svg:not([class*='size-'])]:size-3"
          : "type-body gap-1.5 px-2.5 [&_svg:not([class*='size-'])]:size-4",
        size === "default" && "h-(--control-md)",
        size === "lg" && "h-(--control-lg)",
        size === "xl" && "h-(--control-xl)",
        className
      )}
      {...props}
    >
      {children}
      {/* The chevron turns over while the list is open. */}
      <SelectPrimitive.Icon className="pointer-events-none shrink-0 text-fg-tertiary transition-[rotate] duration-(--motion-panel-enter) ease-(--ease-standard) in-aria-expanded:rotate-180 motion-reduce:transition-none">
        <ChevronDown aria-hidden="true" className={size === "sm" ? "size-3" : "size-4"} />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  const visibility = usePagePortalVisibility();
  return (
    <SelectPrimitive.Portal {...visibility}>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="isolate z-[90]"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          data-align-trigger={alignItemWithTrigger}
          className={cn("relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-36 origin-(--transform-origin) overflow-x-hidden overflow-y-auto overscroll-none rounded-(--radius-control) border border-line bg-surface-panel p-1 text-fg shadow-md outline-none transition-[opacity,scale] duration-(--motion-panel-enter) ease-(--ease-standard) data-ending-style:scale-95 data-ending-style:opacity-0 data-ending-style:duration-(--motion-panel-exit) data-starting-style:scale-95 data-starting-style:opacity-0", className )}
          {...props}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn("type-meta px-2 py-1 text-fg-tertiary", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "type-dense relative flex w-full cursor-default items-center justify-between gap-3 rounded-(--radius-chip) px-2 py-1.5 outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-state-hover data-highlighted:outline-hidden [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 shrink-0 gap-1.5 whitespace-nowrap has-[>svg.size-3]:gap-1">
        {children}
      </SelectPrimitive.ItemText>
      {/* The check marks the chosen option without hover and without color. */}
      <SelectPrimitive.ItemIndicator>
        <Check aria-hidden="true" className="size-3.5" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-line", className)}
      {...props}
    />
  )
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        "top-0 z-10 flex w-full cursor-default items-center justify-center bg-surface-panel py-1 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <ChevronUpIcon
      />
    </SelectPrimitive.ScrollUpArrow>
  )
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        "bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-surface-panel py-1 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <ChevronDownIcon
      />
    </SelectPrimitive.ScrollDownArrow>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
