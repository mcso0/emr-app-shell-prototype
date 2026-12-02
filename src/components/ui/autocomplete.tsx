"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Autocomplete as SdkAutocomplete, AutocompleteContent as SdkAutocompleteContent, AutocompleteInput as SdkAutocompleteInput, AutocompleteItem as SdkAutocompleteItem, AutocompleteList, createAutocompleteController } from "@ui-sdk/react/autocomplete";
import { useModuleSidePanel } from "@/components/emr/module-side-panel-context";
import { usePagePortalVisibility } from "@/components/emr/page-loading-boundary";
import { inputClassName } from "@/components/clinical/input";
import { cn } from "@/lib/utils";

function Autocomplete({ controller: providedController, ...props }: ComponentProps<typeof SdkAutocomplete>) {
  const [localController] = useState(createAutocompleteController);
  const controller = providedController ?? localController;
  const panel = useModuleSidePanel();
  const visibility = usePagePortalVisibility();
  const hidden = panel?.visible === false || Boolean(visibility.hidden);
  useEffect(() => { if (hidden) controller.setOpen(false); }, [controller, hidden]);
  return <SdkAutocomplete controller={controller} {...props} />;
}
function AutocompleteInput({ className, ...props }: ComponentProps<typeof SdkAutocompleteInput>) {
  return <SdkAutocompleteInput data-ui-sdk-search-input="" className={cn(inputClassName, "h-(--control-md)", className)} {...props} />;
}
function AutocompleteContent({ className, ...props }: ComponentProps<typeof SdkAutocompleteContent>) {
  const panel = useModuleSidePanel();
  const visibility = usePagePortalVisibility();
  return <SdkAutocompleteContent align="start" sideOffset={4} data-module-side-panel-owner={panel?.ownerId} className={cn("z-[80] grid w-[var(--anchor-width)] max-h-[min(14rem,var(--available-height))] overflow-y-auto overscroll-none rounded-(--radius-control) border border-line bg-surface-panel p-1 text-fg shadow-md outline-none", className)} {...props} {...visibility} />;
}
function AutocompleteItem({ className, ...props }: ComponentProps<typeof SdkAutocompleteItem>) {
  return <SdkAutocompleteItem className={cn("type-dense cursor-default rounded-(--radius-chip) px-2 py-1.5 text-left font-medium text-fg-secondary outline-none transition-colors hover:bg-state-hover data-highlighted:bg-state-hover data-disabled:pointer-events-none data-disabled:opacity-50", className)} {...props} />;
}
export { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem, AutocompleteList };
