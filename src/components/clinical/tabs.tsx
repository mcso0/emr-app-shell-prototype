"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";

import { cn } from "@/lib/utils";

/** Line tabs run in a row only. A vertical list would need a side stripe, which this system does not use. */
export type TabsProps = Omit<TabsPrimitive.Root.Props, "orientation">;

/**
 * Section tabs: they switch between peer panels inside one screen.
 * They do not narrow data (use SegmentedControl) and they do not move between pages (use links).
 */
function Tabs({ className, ...props }: TabsProps) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-3", className)} {...props} />;
}

export type TabsListProps = TabsPrimitive.List.Props;

/** The row of tabs on one baseline. Give it an `aria-label` that names what the tabs divide. */
function TabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("flex items-center gap-4 border-b border-line", className)}
      {...props}
    />
  );
}

export type TabsTabProps = TabsPrimitive.Tab.Props;

/** One tab. The active tab keeps a 2px ink underline, so it shows without hover. */
function TabsTab({ className, ...props }: TabsTabProps) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-tab"
      className={cn(
        // The underline is a pseudo-element on the baseline of the list, so the focus ring keeps its rounded corners.
        // It is a border, not a background, so it stays visible in forced-colors mode.
        "type-body relative inline-flex h-(--control-lg) shrink-0 items-center gap-1.5 rounded-(--radius-chip) px-0.5 font-medium whitespace-nowrap text-fg-tertiary outline-none transition-colors duration-(--motion-fast) after:absolute after:inset-x-0 after:-bottom-px not-data-disabled:hover:text-fg focus-visible:focus-ring data-active:text-fg data-active:after:border-b-2 data-active:after:border-fg data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export type TabsPanelProps = TabsPrimitive.Panel.Props;

/**
 * The content of one tab. Only the active panel is rendered.
 * Add `keepMounted` when a panel holds input that must survive a tab change.
 */
function TabsPanel({ className, ...props }: TabsPanelProps) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-panel"
      className={cn("rounded-(--radius-chip) outline-none focus-visible:focus-ring", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsPanel, TabsTab };
