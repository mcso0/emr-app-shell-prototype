"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SegmentedControlItem<Value extends string = string> = {
  value: Value;
  label: ReactNode;
  /** Number of items behind this choice. Shown after the label. */
  count?: number;
  disabled?: boolean;
  /** Accessible name when the label alone does not say it, such as an icon-only segment. */
  "aria-label"?: string;
};

export type SegmentedControlProps<Value extends string = string> = {
  items: readonly SegmentedControlItem<Value>[];
  value: Value;
  onValueChange: (value: Value) => void;
  /** Names what this control filters or switches. */
  "aria-label": string;
  /** `xs` is the compact size for tight rows, such as a side panel list header with icon buttons beside it. */
  size?: "xs" | "sm" | "md";
  /** Disables every segment, for example while the data behind it loads. */
  disabled?: boolean;
  className?: string;
};

/**
 * One choice out of a few. Use it to narrow data or to switch a view.
 * It is not navigation: do not use it to move between pages.
 */
function SegmentedControl<Value extends string = string>({
  items,
  value,
  onValueChange,
  size = "md",
  disabled = false,
  className,
  ...props
}: SegmentedControlProps<Value>) {
  const groupRef = useRef<HTMLDivElement>(null);

  function moveSelection(event: KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();

    const enabled = disabled ? [] : items.filter((item) => !item.disabled);
    const current = enabled.findIndex((item) => item.value === value);
    const next = enabled[(current + step + enabled.length) % enabled.length];
    if (!next) return;

    onValueChange(next.value);
    groupRef.current?.querySelector<HTMLButtonElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus();
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      data-slot="segmented-control"
      // Forced colors remove backgrounds: the track gets an outline and the selected segment the system highlight.
      className={cn(
        "inline-flex w-fit items-center gap-0.5 rounded-(--radius-control) bg-state-hover p-0.5 forced-colors:outline-1",
        className,
      )}
      onKeyDown={moveSelection}
      {...props}
    >
      {items.map((item) => {
        const selected = item.value === value;

        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-value={item.value}
            aria-label={item["aria-label"]}
            disabled={disabled || item.disabled}
            // Arrow keys move inside the group, Tab leaves it.
            tabIndex={selected ? 0 : -1}
            className={cn(
              "type-meta inline-flex items-center gap-1 rounded-(--radius-chip) font-medium whitespace-nowrap text-fg-secondary outline-none transition-colors duration-(--motion-fast) hover:text-fg focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 aria-checked:bg-surface-panel aria-checked:text-fg aria-checked:shadow-xs forced-colors:aria-checked:forced-color-adjust-none forced-colors:aria-checked:bg-[Highlight] forced-colors:aria-checked:text-[HighlightText]",
              size === "md" ? "h-(--control-sm) px-2.5" : size === "sm" ? "h-(--control-xs) px-2.5" : "h-5 px-1.5",
            )}
            onClick={() => onValueChange(item.value)}
          >
            {item.label}
            {item.count === undefined ? null : (
              <span className="tabular-nums text-fg-tertiary forced-colors:text-inherit">{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export { SegmentedControl };
