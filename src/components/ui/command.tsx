"use client";

import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { SearchIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn("flex size-full min-w-0 flex-col overflow-hidden rounded-(--radius-card) bg-surface-panel text-fg", className)}
      {...props}
    />
  );
}

function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div className="p-1 pb-0" data-slot="command-input-wrapper">
      {/* The open source command input box: it takes the focus outline, because the input inside has no border. */}
      <div className="flex h-(--control-md) shrink-0 items-center gap-1.5 rounded-(--radius-control) border border-line-control bg-surface-panel px-2.5 transition-colors duration-(--motion-fast) has-focus-visible:border-focus has-focus-visible:focus-ring-inset has-disabled:bg-surface-disabled">
        <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-fg-tertiary" />
        <CommandPrimitive.Input
          data-slot="command-input"
          className={cn(
            "type-body h-full w-full min-w-0 bg-transparent text-fg outline-none placeholder:text-fg-placeholder disabled:cursor-not-allowed disabled:text-fg-disabled",
            className
          )}
          {...props}
        />
      </div>
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn("max-h-96 scroll-py-1 overflow-x-hidden overflow-y-auto overscroll-contain p-1 outline-none", className)}
      {...props}
    />
  );
}

function CommandEmpty({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn("type-dense px-2 py-6 text-center text-fg-tertiary", className)}
      {...props}
    />
  );
}

function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "overflow-hidden text-fg [&_[cmdk-group-heading]]:type-meta [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-tertiary",
        className
      )}
      {...props}
    />
  );
}

function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("mx-1 my-1 h-px bg-line", className)}
      {...props}
    />
  );
}

function CommandItem({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "type-dense relative flex cursor-default items-center gap-1.5 rounded-(--radius-chip) px-2 py-1.5 font-medium text-fg outline-none select-none data-[disabled=true]:pointer-events-none data-[selected=true]:bg-state-hover data-[disabled=true]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function CommandShortcut({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn("type-meta ml-auto pl-3 font-normal text-fg-tertiary", className)}
      {...props}
    />
  );
}

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
  CommandShortcut,
};
