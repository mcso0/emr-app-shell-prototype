"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Check, Minus } from "lucide-react";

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
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="flex items-center justify-center">
        {indeterminate ? (
          <Minus aria-hidden="true" className="size-3" strokeWidth={3} />
        ) : (
          <Check aria-hidden="true" className="size-3" strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
