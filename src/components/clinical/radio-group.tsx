"use client";

import type { ReactNode } from "react";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";

import { cn } from "@/lib/utils";

export type RadioGroupProps<Value = string> = Omit<RadioGroupPrimitive.Props<Value>, "className"> & {
  /** Stacks the options, or puts short options on one line. */
  orientation?: "vertical" | "horizontal";
  className?: string;
};

/**
 * One choice out of a few options that all stay visible, inside a form.
 * Name the group with `aria-labelledby` or `aria-label`.
 */
function RadioGroup<Value = string>({ orientation = "vertical", className, ...props }: RadioGroupProps<Value>) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      data-orientation={orientation}
      className={cn(
        "flex",
        orientation === "vertical" ? "flex-col gap-2" : "flex-row flex-wrap gap-x-4 gap-y-2",
        className,
      )}
      {...props}
    />
  );
}

export type RadioGroupItemProps<Value = string> = Omit<RadioPrimitive.Root.Props<Value>, "children" | "className"> & {
  /** The visible label of this option. */
  children: ReactNode;
  className?: string;
};

/** One option with its label. The label is part of the click target. */
function RadioGroupItem<Value = string>({ className, children, ...props }: RadioGroupItemProps<Value>) {
  return (
    <label
      data-slot="radio-group-item"
      className={cn(
        "type-dense relative flex w-fit items-start gap-2 text-fg has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
        className,
      )}
    >
      <RadioPrimitive.Root
        data-slot="radio"
        // The 16px circle sits on the first line of the label.
        className="mt-px flex size-4 shrink-0 items-center justify-center rounded-full border border-fg-placeholder bg-surface-panel outline-none transition-colors duration-(--motion-fast) focus-visible:focus-ring data-checked:border-command data-checked:bg-command aria-invalid:border-fg-danger"
        {...props}
      >
        {/* The dot is a border, not a background, so it stays visible in forced-colors mode. */}
        {/* It stays mounted so that it can grow in when its option is picked. */}
        <RadioPrimitive.Indicator
          keepMounted
          className="size-1.5 rounded-full border-3 border-command-fg transition-[scale,opacity] duration-(--motion-fast) ease-(--ease-standard) data-unchecked:scale-50 data-unchecked:opacity-0 motion-reduce:transition-none"
        />
      </RadioPrimitive.Root>
      {children}
    </label>
  );
}

export { RadioGroup, RadioGroupItem };
