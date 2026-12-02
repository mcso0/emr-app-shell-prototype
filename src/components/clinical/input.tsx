import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export const inputClassName =
  "type-body w-full min-w-0 rounded-(--radius-control) border border-line-control bg-surface-panel px-2.5 text-fg outline-none transition-colors duration-(--motion-fast) placeholder:text-fg-placeholder focus-visible:border-focus focus-visible:focus-ring-inset read-only:bg-surface-muted disabled:cursor-not-allowed disabled:bg-surface-disabled disabled:text-fg-disabled aria-invalid:border-fg-danger";

/**
 * Compact text input. Keep a visible label next to it (see Field).
 * A placeholder is a hint, never the only label.
 */
function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(inputClassName, "h-(--control-md)", className)}
      {...props}
    />
  );
}

export { Input };
