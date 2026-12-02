import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** The group needs a name: either its own label or the id of a visible one. */
type GroupName =
  | { "aria-label": string; "aria-labelledby"?: undefined }
  | { "aria-label"?: undefined; "aria-labelledby": string };

export type ButtonGroupProps = Omit<ComponentProps<"div">, "role" | "aria-label" | "aria-labelledby"> & GroupName;

/**
 * Joins related buttons into one shape: previous and next, or a main action with a narrow menu button.
 * It only draws the join. Variant and size stay on each Button, and every button in a group uses the same ones.
 */
function ButtonGroup({ className, ...props }: ButtonGroupProps) {
  return (
    <div
      role="group"
      data-slot="button-group"
      className={cn(
        // Inner corners are squared and every part after the first drops its left border, so two borders never meet.
        // A focused part is raised, or the next part would cover its ring.
        // Parts are found by `data-slot`, which every component here sets. `:first-child` and `:last-child` would
        // change while a menu is open, because Base UI puts hidden focus guards around the menu button.
        "isolate inline-flex w-fit items-stretch [&>*:focus-visible]:z-10 [&>[data-slot]:has(~[data-slot])]:rounded-r-none [&>[data-slot]~[data-slot]]:rounded-l-none [&>[data-slot]~[data-slot]]:border-l-0",
        className,
      )}
      {...props}
    />
  );
}

export type ButtonGroupSeparatorProps = ComponentProps<"span">;

/**
 * A hairline between two buttons that have no visible border, such as the default, secondary and ghost variants.
 * Outline buttons already share a border and do not need it.
 */
function ButtonGroupSeparator({ className, ...props }: ButtonGroupSeparatorProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="button-group-separator"
      // A right border, because the group removes the left border of every part after the first.
      // In forced colors every button shows its own border, so the line would double there.
      className={cn("self-stretch border-r border-line forced-colors:hidden", className)}
      {...props}
    />
  );
}

export { ButtonGroup, ButtonGroupSeparator };
