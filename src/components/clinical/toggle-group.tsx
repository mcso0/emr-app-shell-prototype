"use client";

import { createContext, useContext } from "react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";

import { cn } from "@/lib/utils";
import { toggleVariants, type ToggleProps } from "@/components/clinical/toggle";

type ToggleGroupSize = NonNullable<ToggleProps["size"]>;

const ToggleGroupSizeContext = createContext<ToggleGroupSize>("default");

/** The group needs a name: either its own label or the id of a visible one. */
type GroupName =
  | { "aria-label": string; "aria-labelledby"?: undefined }
  | { "aria-label"?: undefined; "aria-labelledby": string };

/** The items sit in one joined row. A column would need other borders and corners, so it is left out. */
export type ToggleGroupProps<Value extends string = string> = Omit<
  ToggleGroupPrimitive.Props<Value>,
  "orientation" | "aria-label" | "aria-labelledby"
> &
  GroupName & {
    /** One size for every item. */
    size?: ToggleGroupSize;
  };

/**
 * A row of independent on/off options: none, one or several may be pressed.
 * `value` is always an array. Without `multiple`, pressing one item releases the others.
 * For a choice that always has exactly one answer, use SegmentedControl.
 */
function ToggleGroup<Value extends string = string>({
  className,
  size = "default",
  ...props
}: ToggleGroupProps<Value>) {
  return (
    <ToggleGroupSizeContext value={size}>
      <ToggleGroupPrimitive
        data-slot="toggle-group"
        // `isolate` keeps the raised items below from covering anything outside the group.
        className={cn("isolate inline-flex w-fit", className)}
        {...props}
      />
    </ToggleGroupSizeContext>
  );
}

export type ToggleGroupItemProps<Value extends string = string> = Omit<
  TogglePrimitive.Props<Value>,
  "value" | "pressed" | "defaultPressed"
> & {
  /** The name of this item in the `value` array of the group. */
  value: Value;
};

/** One toggle of the group. The group holds its state. An icon-only item needs an `aria-label`. */
function ToggleGroupItem<Value extends string = string>({ className, ...props }: ToggleGroupItemProps<Value>) {
  const size = useContext(ToggleGroupSizeContext);

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn(
        toggleVariants({ size }),
        // Neighbours share one border. A pressed item is raised so its ink border shows on both sides,
        // and a focused item is raised above that so its ring is not cut.
        "rounded-none not-first:-ml-px first:rounded-l-(--radius-control) last:rounded-r-(--radius-control) focus-visible:z-20 data-pressed:z-10",
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
