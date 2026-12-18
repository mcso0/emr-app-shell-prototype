import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-(--radius-control) border border-transparent font-medium whitespace-nowrap outline-none select-none transition-[background-color,border-color,box-shadow,color,scale] duration-(--motion-fast) ease-(--ease-standard) motion-safe:active:scale-[0.97] focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 data-disabled:opacity-50 disabled:shadow-none data-disabled:shadow-none aria-invalid:border-fg-danger [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // The main command is near-black ink. Color is kept for status.
        default: "bg-command text-command-fg shadow-xs hover:bg-command-hover aria-expanded:bg-command-hover",
        outline:
          "border-line bg-surface-panel text-fg shadow-xs hover:bg-surface-muted aria-expanded:bg-surface-muted",
        secondary: "bg-state-hover text-fg hover:bg-state-active aria-expanded:bg-state-active",
        ghost: "text-fg hover:bg-state-hover aria-expanded:bg-state-hover",
        destructive:
          "border-status-danger-border bg-status-danger text-status-danger-fg hover:bg-status-danger-hover aria-expanded:bg-status-danger-hover",
        // A finished work state shown as a control: the completed row button and the "완료" header status.
        success:
          "border-status-success-border bg-status-success text-status-success-fg hover:bg-status-success-hover aria-expanded:bg-status-success-hover",
      },
      size: {
        // 16px icons sit 6px from the label, 12px icons sit 4px from it.
        default: "type-body h-(--control-md) gap-1.5 px-3 [&_svg:not([class*='size-'])]:size-4",
        xs: "type-meta h-(--control-xs) gap-1 px-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "type-meta h-(--control-sm) gap-1 px-2.5 [&_svg:not([class*='size-'])]:size-3",
        lg: "type-body h-(--control-lg) gap-1.5 px-4 [&_svg:not([class*='size-'])]:size-4",
        xl: "type-body h-(--control-xl) gap-1.5 px-4 [&_svg:not([class*='size-'])]:size-4",
        icon: "size-(--control-md) [&_svg:not([class*='size-'])]:size-4",
        "icon-xs": "size-(--control-xs) [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-(--control-sm) [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    /**
     * The action was sent and its result has not come back. The button is disabled and a spinner turns after the label.
     * Change the label to say what is happening, such as "저장 중", without an ellipsis.
     */
    pending?: boolean;
  };

/**
 * Command button. Use it for save, retry, cancel and other explicit actions, not for navigation.
 * An icon-only button needs an `aria-label`.
 */
function Button({ className, variant, size, pending = false, disabled, children, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-pending={pending ? "" : undefined}
      aria-busy={pending || undefined}
      disabled={pending || disabled}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {children}
      {/* The spinner keeps turning with reduced motion: it is the only sign that work is going on. */}
      {pending ? <LoaderCircle aria-hidden="true" data-slot="button-spinner" className="animate-spin" /> : null}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
