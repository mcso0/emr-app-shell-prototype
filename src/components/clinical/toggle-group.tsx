"use client";

import { createContext, useContext } from "react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";

import { cn } from "@/lib/utils";
import { toggleVariants, type ToggleProps } from "@/components/clinical/toggle";

type ToggleGroupSize = NonNullable<ToggleProps["size"]>;

type ToggleGroupVariant = "default" | "filled";

const ToggleGroupContext = createContext<{ size: ToggleGroupSize; variant: ToggleGroupVariant }>({
  size: "default",
  variant: "default",
});

/** The group needs a name: either its own label or the id of a visible one. */
type GroupName =
  | { "aria-label": string; "aria-labelledby"?: undefined }
  | { "aria-label"?: undefined; "aria-labelledby": string };

/** The items sit in one row. A column would need other borders and corners, so it is left out. */
export type ToggleGroupProps<Value extends string = string> = Omit<
  ToggleGroupPrimitive.Props<Value>,
  "orientation" | "aria-label" | "aria-labelledby"
> &
  GroupName & {
    /** One size for every item. */
    size?: ToggleGroupSize;
    /**
     * `default` joins the items into one outlined row. `filled` puts separate items in a grey track and fills
     * the pressed ones with ink and light text: use it for a set of on/off days or slots, such as opening days,
     * where several are pressed at once and the pressed set must read at a glance.
     */
    variant?: ToggleGroupVariant;
  };

/**
 * A row of independent on/off options: none, one or several may be pressed.
 * `value` is always an array. Without `multiple`, pressing one item releases the others.
 * For a choice that always has exactly one answer, use SegmentedControl.
 */
function ToggleGroup<Value extends string = string>({
  className,
  size = "default",
  variant = "default",
  ...props
}: ToggleGroupProps<Value>) {
  return (
    <ToggleGroupContext value={{ size, variant }}>
      <ToggleGroupPrimitive
        data-slot="toggle-group"
        data-variant={variant}
        // `isolate` keeps the raised items below from covering anything outside the group.
        className={cn(
          "isolate inline-flex w-fit",
          variant === "filled" && "gap-1 rounded-[calc(var(--radius-control)+0.25rem)] bg-state-hover p-1",
          className,
        )}
        {...props}
      />
    </ToggleGroupContext>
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
  const { size, variant } = useContext(ToggleGroupContext);

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn(
        toggleVariants({ size }),
        variant === "filled"
          ? // Separate items in the track: off is a raised white item, on is ink with light text.
            "rounded-(--radius-chip) border-transparent text-fg data-pressed:bg-command data-pressed:text-command-fg hover:data-pressed:bg-command hover:data-pressed:text-command-fg"
          : // Neighbours share one border. A focused item is raised so its ring is not cut.
            "rounded-none not-first:-ml-px first:rounded-l-(--radius-control) last:rounded-r-(--radius-control) focus-visible:z-20",
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
