"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

export type SwitchProps = SwitchPrimitive.Root.Props;

/**
 * On and off for a setting that applies at once, with no save button.
 * Give it a label or an `aria-label`. For a choice that is saved with a form, use Checkbox.
 */
function Switch({ className, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // The hit area is larger than the 36x20px track. On is command ink, off is an outline.
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-fg-placeholder bg-surface-panel p-0.5 outline-none transition-colors duration-(--motion-fast) after:absolute after:-inset-2 focus-visible:focus-ring data-checked:border-command data-checked:bg-command data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        // The thumb position tells on from off, so the state does not rely on color.
        // It is drawn with a border, not a background, so it stays visible in forced-colors mode.
        className="size-3.5 rounded-full border-7 border-fg-placeholder transition-[translate,border-color] duration-(--motion-fast) ease-(--ease-standard) motion-reduce:transition-[border-color] data-checked:translate-x-4 data-checked:border-command-fg"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
