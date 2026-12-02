"use client";

import { useEffect, useState, type ComponentProps } from "react";
import {
  Combobox as SdkCombobox,
  createComboboxController,
  type ComboboxProps,
  ComboboxClear,
  ComboboxContent as SdkComboboxContent,
  ComboboxEmpty,
  ComboboxInput as SdkComboboxInput,
  ComboboxItem as SdkComboboxItem,
  ComboboxList,
  ComboboxStatus,
} from "@ui-sdk/react/combobox";
import { useModuleSidePanel } from "@/components/emr/module-side-panel-context";
import { usePagePortalVisibility } from "@/components/emr/page-loading-boundary";
import { inputClassName } from "@/components/clinical/input";
import { cn } from "@/lib/utils";

function Combobox<T = string>({ controller: providedController, ...props }: ComboboxProps<T, false>) {
  const [localController] = useState(() => createComboboxController<T, false>());
  const controller = providedController ?? localController;
  const panel = useModuleSidePanel();
  const visibility = usePagePortalVisibility();
  const hidden = panel?.visible === false || Boolean(visibility.hidden);
  useEffect(() => {
    if (hidden) controller.setOpen(false);
  }, [controller, hidden]);
  return <SdkCombobox<T, false> controller={controller} {...props} />;
}

function ComboboxInput({ className, ...props }: ComponentProps<typeof SdkComboboxInput>) {
  return <SdkComboboxInput data-ui-sdk-search-input="" className={cn(inputClassName, "h-(--control-md)", className)} {...props} />;
}

/** UI SDK owns positioning, dismissal and active-descendant navigation. No Base popup or input is nested here. */
function ComboboxContent({ className, ...props }: ComponentProps<typeof SdkComboboxContent>) {
  const panel = useModuleSidePanel();
  const visibility = usePagePortalVisibility();
  return (
    <SdkComboboxContent
      align="start"
      sideOffset={4}
      data-module-side-panel-owner={panel?.ownerId}
      className={cn("z-[80] grid w-[var(--anchor-width)] max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-none rounded-(--radius-control) border border-line bg-surface-panel p-1 text-fg shadow-md outline-none", className)}
      {...props}
      {...visibility}
    />
  );
}

function ComboboxItem({ className, ...props }: ComponentProps<typeof SdkComboboxItem<string>>) {
  return <SdkComboboxItem className={cn("type-dense grid cursor-default gap-0.5 rounded-(--radius-chip) px-2 py-1.5 text-left text-fg outline-none transition-colors hover:bg-state-hover data-highlighted:bg-state-hover data-selected:bg-state-selected data-disabled:pointer-events-none data-disabled:opacity-50", className)} {...props} />;
}

export { Combobox, ComboboxClear, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxStatus };
