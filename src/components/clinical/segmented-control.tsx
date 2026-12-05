"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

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
  // Where the selected segment sits inside the track. Null until it is measured, and while nothing is selected.
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  // The indicator slides only between two measured places, so it does not fly in from the edge on the first paint.
  const [indicatorSlides, setIndicatorSlides] = useState(false);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;

    function measure() {
      const selected = group?.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]');
      // A hidden control measures as zero wide: the selected segment then keeps its own background.
      const next = selected && selected.offsetWidth > 0 ? { left: selected.offsetLeft, width: selected.offsetWidth } : null;
      setIndicator((current) =>
        current?.left === next?.left && current?.width === next?.width ? current : next,
      );
    }

    measure();
    // A count or a label can change the width of a segment without a new value.
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    for (const segment of group.querySelectorAll('[role="radio"]')) observer.observe(segment);
    return () => observer.disconnect();
  }, [items, value, size]);

  useLayoutEffect(() => {
    if (!indicator) {
      setIndicatorSlides(false);
      return;
    }
    const frame = requestAnimationFrame(() => setIndicatorSlides(true));
    return () => cancelAnimationFrame(frame);
  }, [indicator === null]);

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
        "relative inline-flex w-fit items-center gap-0.5 rounded-(--radius-control) bg-state-hover p-0.5 forced-colors:outline-1",
        className,
      )}
      onKeyDown={moveSelection}
      {...props}
    >
      {indicator ? (
        // The raised surface of the selected segment. It slides to the next segment on a change.
        <span
          aria-hidden="true"
          data-slot="segmented-control-indicator"
          className={cn(
            "pointer-events-none absolute inset-y-0.5 left-0 rounded-(--radius-chip) bg-surface-panel shadow-xs forced-colors:bg-[Highlight]",
            indicatorSlides &&
              "transition-[translate,width] duration-(--motion-panel-enter) ease-(--ease-standard) motion-reduce:transition-none",
          )}
          style={{ width: indicator.width, translate: `${indicator.left}px` }}
        />
      ) : null}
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
              "type-meta relative inline-flex items-center gap-1 rounded-(--radius-chip) font-medium whitespace-nowrap text-fg-secondary outline-none transition-colors duration-(--motion-fast) hover:text-fg focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 aria-checked:text-fg forced-colors:aria-checked:forced-color-adjust-none forced-colors:aria-checked:text-[HighlightText]",
              // Until the indicator is measured, the selected segment carries the raised surface itself.
              !indicator && "aria-checked:bg-surface-panel aria-checked:shadow-xs forced-colors:aria-checked:bg-[Highlight]",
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
