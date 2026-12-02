"use client"

import * as React from "react"
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area"

import { cn } from "@/lib/utils"

type ScrollAreaProps = ScrollAreaPrimitive.Root.Props & {
  readonly viewportClassName?: string
  readonly viewportRef?: React.Ref<HTMLDivElement>
  readonly viewportStyle?: React.CSSProperties
}

function ScrollArea({
  className,
  viewportClassName,
  viewportRef,
  viewportStyle,
  children,
  ...props
}: ScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        data-slot="scroll-area-viewport"
        className={cn(
          "size-full rounded-[inherit] outline-none focus-visible:focus-ring-inset",
          viewportClassName
        )}
        style={viewportStyle}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      // The open source scroll area look: a 6px thumb 4px from the outer edge. The vertical bar lies over the
      // content and shows while the pointer is over the area, while it scrolls and while focus is inside, so the
      // content never shifts. The horizontal bar stays visible: in a wide table it shows that more columns exist.
      className={cn(
        "flex touch-none p-0.5 transition-[opacity,color] duration-(--motion-fast) select-none data-horizontal:h-3 data-horizontal:flex-col data-horizontal:pb-1 data-vertical:h-full data-vertical:w-3 data-vertical:pr-1 data-vertical:opacity-0 data-vertical:data-hovering:opacity-100 data-vertical:data-scrolling:opacity-100 data-vertical:[:focus-within>&]:opacity-100",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        // Light at rest, one step darker while the pointer is over the area or it scrolls.
        className="relative flex-1 rounded-full border-3 border-line-strong transition-colors duration-(--motion-fast) in-data-hovering:border-fg-disabled in-data-scrolling:border-fg-disabled"
      />
    </ScrollAreaPrimitive.Scrollbar>
  )
}

export { ScrollArea, ScrollBar }
