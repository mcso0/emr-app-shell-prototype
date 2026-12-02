import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";

import { cn } from "@/lib/utils";

export type SeparatorProps = SeparatorPrimitive.Props;

/**
 * A 1px line between two groups of content or controls. Try spacing first and add a line only where groups still blur.
 * A vertical separator stretches to the height of its flex row. Add a vertical margin (`my-1`) to make it shorter.
 */
function Separator({ className, orientation = "horizontal", ...props }: SeparatorProps) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      // The line is a border, not a background, so it stays visible in forced-colors mode.
      className={cn(
        "shrink-0 border-line",
        orientation === "vertical" ? "self-stretch border-l" : "w-full border-t",
        className,
      )}
      {...props}
    />
  );
}

export { Separator };
