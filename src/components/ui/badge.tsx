import { Badge as BaseBadge } from "@/components/clinical/badge";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

/**
 * CLAiR badge on the open source badge.
 *
 * The open source badge has no tone on purpose. CLAiR still marks a few facts
 * with emphasis (`default`) or danger (`destructive`), such as an urgent request
 * or an unpaid bill, so this wrapper maps those variants to the open source
 * command and danger tokens. Workflow status belongs in `EmrStatusBadge`.
 */
const variantMap = {
  default: { variant: "neutral", className: "bg-command text-command-fg" },
  secondary: { variant: "neutral", className: "" },
  destructive: { variant: "neutral", className: "bg-status-danger text-status-danger-fg" },
  outline: { variant: "outline", className: "" },
  ghost: { variant: "neutral", className: "bg-transparent" },
  link: { variant: "neutral", className: "bg-transparent text-fg-link underline-offset-4 hover:underline" },
} as const;

export type BadgeProps = Omit<ComponentProps<"span">, "className"> & {
  /** Visual emphasis. Domain status belongs in `EmrStatusBadge`. */
  variant?: keyof typeof variantMap;
  /** `count` is the round pill for a number. `sm` and `md` are the 20px badge. */
  size?: "sm" | "md" | "count";
  className?: string;
};

function Badge({ className, size = "sm", variant = "default", ...props }: BadgeProps) {
  const mapped = variantMap[variant];
  return (
    <BaseBadge
      variant={size === "count" ? "count" : mapped.variant}
      className={cn(mapped.className, className)}
      {...props}
    />
  );
}

export { Badge };
