import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";
import { inputClassName } from "@/components/clinical/input";

/** Multi-line text input for notes and records. It grows with its content. */
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(inputClassName, "field-sizing-content min-h-18 py-2", className)}
      {...props}
    />
  );
}

export { Textarea };
