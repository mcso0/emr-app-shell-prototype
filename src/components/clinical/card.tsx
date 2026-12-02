import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export type CardProps = ComponentProps<"div">;

/**
 * A flat, bordered container for one topic: today's vitals, the guardian's details.
 * It is drawn with a line and has no shadow, because it sits in the flow and is not a target.
 * A piece of work that is picked from a queue is a TaskQueueCard, not this.
 */
function Card({ className, ...props }: CardProps) {
  return (
    <div
      data-slot="card"
      className={cn(
        // The parts carry the side padding, so the footer line can run from edge to edge.
        "flex flex-col gap-3 rounded-(--radius-card) border border-line bg-surface-panel py-4 text-fg has-data-[slot=card-footer]:pb-3",
        className,
      )}
      {...props}
    />
  );
}

export type CardHeaderProps = ComponentProps<"div">;

/** Title, description and an optional action. The action keeps the top right corner while the title wraps. */
function CardHeader({ className, ...props }: CardHeaderProps) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] items-start gap-x-3 gap-y-0.5 px-4 has-data-[slot=card-action]:grid-cols-[minmax(0,1fr)_auto]",
        className,
      )}
      {...props}
    />
  );
}

export type CardTitleProps = ComponentProps<"h3">;

/** Names the topic. It is a heading, so the card can be found by its title. */
function CardTitle({ className, ...props }: CardTitleProps) {
  return <h3 data-slot="card-title" className={cn("type-title-sm font-semibold text-fg", className)} {...props} />;
}

export type CardDescriptionProps = ComponentProps<"p">;

/** One quiet line under the title: whose data this is, or when it was recorded. */
function CardDescription({ className, ...props }: CardDescriptionProps) {
  return <p data-slot="card-description" className={cn("type-dense text-fg-tertiary", className)} {...props} />;
}

export type CardActionProps = ComponentProps<"div">;

/** One or two small controls for the whole card, for example an edit button. */
function CardAction({ className, ...props }: CardActionProps) {
  return (
    <div
      data-slot="card-action"
      // A 28px button is taller than the title line. The negative margin lets it centre on that line.
      className={cn("col-start-2 row-span-2 row-start-1 -my-0.5 flex items-center gap-1 self-start", className)}
      {...props}
    />
  );
}

export type CardContentProps = ComponentProps<"div">;

/** The body. It lines up with the title. */
function CardContent({ className, ...props }: CardContentProps) {
  return <div data-slot="card-content" className={cn("px-4", className)} {...props} />;
}

export type CardFooterProps = ComponentProps<"div">;

/** A closing row under a line. It sticks to the bottom, so footers line up when cards share a row. */
function CardFooter({ className, ...props }: CardFooterProps) {
  return (
    <div
      data-slot="card-footer"
      className={cn("mt-auto flex flex-wrap items-center gap-2 border-t border-line px-4 pt-3", className)}
      {...props}
    />
  );
}

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
