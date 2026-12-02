"use client";

import type { ReactNode } from "react";

import { Tabs, TabsList, TabsTab } from "@/components/clinical/tabs";
import { cn } from "@/lib/utils";

export type LineTabItem<TValue extends string> = {
  value: TValue;
  label: ReactNode;
  count?: number;
  disabled?: boolean;
};

type LineTabsProps<TValue extends string> = {
  value: TValue;
  items: Array<LineTabItem<TValue>>;
  "aria-label": string;
  className?: string;
  onValueChange: (value: TValue) => void;
};

/**
 * Underline tabs that filter the list below them, built from a list of items.
 * Pressing the active tab again calls `onValueChange`, which callers use to reopen a collapsed group.
 */
export function LineTabs<TValue extends string>({
  value,
  items,
  "aria-label": ariaLabel,
  className,
  onValueChange,
}: LineTabsProps<TValue>) {
  const activeValue = items.some((item) => item.value === value && !item.disabled) ? value : null;

  return (
    <Tabs value={activeValue} onValueChange={(next) => onValueChange(next as TValue)} className="gap-0">
      <TabsList aria-label={ariaLabel} className={className}>
        {items.map((item) => (
          <TabsTab
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            onClick={() => {
              if (item.value === activeValue) onValueChange(item.value);
            }}
          >
            {item.label}
            {typeof item.count === "number" ? <span className="tabular-nums">{item.count}</span> : null}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  );
}
