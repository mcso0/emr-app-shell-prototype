"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Minus } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Checkbox for row selection and form options. Give it a label or an `aria-label`.
 * A checked box means "selected". It is never a server permission check.
 */
function Checkbox({ className, indeterminate, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      indeterminate={indeterminate}
      className={cn(
        // The hit area is larger than the 16px box.
        "relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-fg-placeholder bg-surface-panel text-command-fg outline-none transition-colors duration-(--motion-fast) after:absolute after:-inset-2 focus-visible:focus-ring data-checked:border-command data-checked:bg-command data-indeterminate:border-command data-indeterminate:bg-command data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:border-fg-danger",
        className,
      )}
      {...props}
    >
      {/* The indicator stays mounted so that the check mark can draw itself when the box is checked. */}
      <CheckboxPrimitive.Indicator
        keepMounted
        data-slot="checkbox-indicator"
        className="flex items-center justify-center not-data-indeterminate:data-unchecked:invisible"
      >
        {indeterminate ? (
          <Minus aria-hidden="true" className="size-3" strokeWidth={3} />
        ) : (
          // The same shape as the lucide check, drawn from its short stroke so that it reads as handwriting.
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3"
          >
            <path
              d="M4 12l5 5L20 6"
              pathLength={1}
              className="[stroke-dasharray:1] [stroke-dashoffset:1] in-data-checked:[stroke-dashoffset:0] in-data-checked:transition-[stroke-dashoffset] in-data-checked:duration-(--motion-panel-enter) in-data-checked:ease-(--ease-standard) motion-reduce:transition-none"
            />
          </svg>
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
