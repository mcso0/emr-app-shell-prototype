import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  // 12px icons sit 4px from the label.
  "type-meta inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 font-medium whitespace-nowrap text-fg-secondary [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // A quiet fill for a category word: visit type, role.
        neutral: "rounded-(--radius-chip) bg-state-hover px-1.5",
        // A hairline for listed facts: breed, sex, age.
        outline: "rounded-(--radius-chip) border border-line px-1.5",
        // A pill for a number. Digits keep one width, so the pill does not jump.
        count: "min-w-5 rounded-full bg-state-active px-1.5 tabular-nums",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

/**
 * Short label or count for metadata that is not a status: a visit type, a breed, a number of items.
 * It has no tone on purpose. Workflow status always uses StatusBadge, with its fixed color, icon and label.
 */
function Badge({ className, variant = "neutral", ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
