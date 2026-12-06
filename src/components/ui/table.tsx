"use client"

import * as React from "react"

import {
  defaultEmrTableDensity,
  defaultEmrTableLayout,
  type EmrTableDensity,
  type EmrTableLayout,
} from "@/components/emr/table-density"
import { cn } from "@/lib/utils"

export type TablePinningMode = "none" | "columns"
export type TablePinnedSide = "left" | "right"
export type TableOverscrollAxes = "none" | "horizontal" | "vertical" | "both"

export type TablePinnedCellOptions = {
  pinned?: TablePinnedSide
  pinnedEdge?: boolean
  pinnedOffset?: number | string
}

type TableProps = React.ComponentProps<"table"> & {
  containerClassName?: string
  containerStyle?: React.CSSProperties
  density?: EmrTableDensity
  layout?: EmrTableLayout
  minWidth?: number | string
  overscrollAxes?: TableOverscrollAxes
  pinning?: TablePinningMode
}

type TableHeadProps = React.ComponentProps<"th"> & TablePinnedCellOptions
type TableCellProps = React.ComponentProps<"td"> & TablePinnedCellOptions

function toTableWidth(value: number | string | undefined) {
  if (typeof value === "number") {
    return `${value}px`
  }

  return value
}

function getPinnedCellStyle(
  pinned: TablePinnedSide | undefined,
  pinnedOffset: number | string | undefined,
  style: React.CSSProperties | undefined
) {
  if (!pinned) return style

  const offset = toTableWidth(pinnedOffset ?? 0)

  return {
    ...style,
    ...(pinned === "left" ? { left: offset } : { right: offset }),
  }
}

function Table({
  className,
  containerClassName,
  containerStyle,
  density = defaultEmrTableDensity,
  layout = defaultEmrTableLayout,
  minWidth,
  overscrollAxes,
  pinning = "none",
  style,
  ...props
}: TableProps) {
  const tableMinWidth = toTableWidth(minWidth)
  const resolvedOverscrollAxes =
    overscrollAxes ?? (layout === "scroll" ? "horizontal" : "none")
  const overscrollClassName = cn(
    (resolvedOverscrollAxes === "horizontal" ||
      resolvedOverscrollAxes === "both") &&
      "overscroll-x-none",
    (resolvedOverscrollAxes === "vertical" ||
      resolvedOverscrollAxes === "both") &&
      "overscroll-y-none",
  )

  return (
    <div
      data-slot="table-container"
      data-emr-layout={layout}
      className={cn(
        "relative w-full",
        layout === "scroll" ? "emr-table-scroll-container overflow-x-auto" : "overflow-x-auto",
        overscrollClassName,
        containerClassName
      )}
      style={containerStyle}
    >
      <table
        data-slot="table"
        data-emr-density={density}
        data-emr-layout={layout}
        data-emr-pinning={pinning}
        className={cn("emr-table-surface type-dense w-full caption-bottom text-fg", className)}
        style={{
          minWidth: tableMinWidth,
          ...style,
        }}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-surface-muted [&_tr]:border-b [&_tr]:border-line [&_tr]:hover:bg-transparent", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-b-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t border-line bg-surface-muted font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-line hover:bg-state-hover has-[[aria-haspopup][aria-expanded=true]]:bg-state-hover data-[state=selected]:bg-state-selected",
        className
      )}
      {...props}
    />
  )
}

function TableHead({
  className,
  pinned,
  pinnedEdge,
  pinnedOffset,
  style,
  ...props
}: TableHeadProps) {
  return (
    <th
      data-slot="table-head"
      data-emr-column-pinned={pinned}
      data-emr-pinned-edge={pinnedEdge ? "true" : undefined}
      className={cn(
        "type-meta h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-fg-secondary [&:has([role=checkbox])]:pr-0",
        className
      )}
      style={getPinnedCellStyle(pinned, pinnedOffset, style)}
      {...props}
    />
  )
}

function TableCell({
  className,
  pinned,
  pinnedEdge,
  pinnedOffset,
  style,
  ...props
}: TableCellProps) {
  return (
    <td
      data-slot="table-cell"
      data-emr-column-pinned={pinned}
      data-emr-pinned-edge={pinnedEdge ? "true" : undefined}
      className={cn(
        // Buttons inside a cell do not shrink when pressed: the rows around them are being read.
        "p-2 align-middle whitespace-nowrap [&_[data-slot=button]:active]:scale-100 [&:has([role=checkbox])]:pr-0",
        className
      )}
      style={getPinnedCellStyle(pinned, pinnedOffset, style)}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 type-dense text-fg-tertiary", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
