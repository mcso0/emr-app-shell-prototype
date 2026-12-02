import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * Loading placeholder. Match the size of the content it stands for, so the layout does not jump.
 * Mark the loading region with `aria-busy` and give it a status text for screen readers.
 */
function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        "animate-pulse rounded-(--radius-chip) bg-state-active motion-reduce:animate-none forced-colors:outline-1 forced-colors:-outline-offset-1",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
