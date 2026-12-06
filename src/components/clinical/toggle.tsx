"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const toggleVariants = cva(
  // Off looks like an outline button. On keeps the same border, takes a 12% fill and full-strength text, and drops
  // the lift, so a row of toggles stays calm and the pressed item is still found at a glance.
  // Forced colors remove fills: there, on takes the system highlight.
  "inline-flex shrink-0 items-center justify-center rounded-(--radius-control) border border-line bg-surface-panel font-medium whitespace-nowrap text-fg-secondary shadow-xs outline-none select-none transition-[background-color,border-color,box-shadow,color,scale] duration-(--motion-fast) ease-(--ease-standard) motion-safe:active:scale-[0.97] hover:bg-surface-muted hover:text-fg focus-visible:focus-ring data-disabled:pointer-events-none data-disabled:opacity-50 data-disabled:shadow-none data-pressed:bg-state-pressed data-pressed:text-fg data-pressed:shadow-none forced-colors:data-pressed:forced-color-adjust-none forced-colors:data-pressed:border-[Highlight] forced-colors:data-pressed:bg-[Highlight] forced-colors:data-pressed:text-[HighlightText] [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      size: {
        // The same heights, paddings and icon gaps as Button.
        default: "type-body h-(--control-md) gap-1.5 px-3 [&_svg:not([class*='size-'])]:size-4",
        sm: "type-meta h-(--control-sm) gap-1 px-2.5 [&_svg:not([class*='size-'])]:size-3",
        icon: "size-(--control-md) [&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-(--control-sm) [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

export type ToggleProps = TogglePrimitive.Props & VariantProps<typeof toggleVariants>;

/**
 * A button that stays pressed: a filter such as "urgent only", or a formatting option.
 * The label says what is on while it is pressed and does not change with the state.
 * An icon-only toggle needs an `aria-label`. For a setting that applies at once, use Switch.
 */
function Toggle({ className, size, ...props }: ToggleProps) {
  return <TogglePrimitive data-slot="toggle" className={cn(toggleVariants({ size }), className)} {...props} />;
}

export { Toggle, toggleVariants };
