"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import styles from "./sonner.module.css"
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react"
import { LoaderIcon } from "@/components/icons"

const Toaster = ({ ...props }: ToasterProps) => {
  // Match the app's light surfaces independently of the operating system.
  return (
    <Sonner
      theme="light"
      className={`toaster group ${styles.toaster}`}
      icons={{
        // The open source toast icons, in the status text colours.
        success: <CircleCheck aria-hidden="true" className="size-4 text-status-success-fg" />,
        info: <Info aria-hidden="true" className="size-4 text-status-info-fg" />,
        warning: <TriangleAlert aria-hidden="true" className="size-4 text-status-warning-fg" />,
        error: <CircleAlert aria-hidden="true" className="size-4 text-status-danger-fg" />,
        loading: (
          <LoaderIcon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--surface-panel)",
          "--normal-text": "var(--fg)",
          "--normal-border": "var(--line)",
          "--border-radius": "var(--radius-control)",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButton: true,
        closeButtonAriaLabel: "토스트 닫기",
        style: {
          // Tailwind shadow-md, as on the open source toast.
          boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
          // Sonner's own stylesheet sets 13px; the open source toast uses 14px body type.
          fontSize: "0.875rem",
          lineHeight: "1.25rem",
          paddingRight: "44px",
        },
        classNames: {
          toast: "cn-toast type-body",
          title: "font-medium",
          description: "type-dense text-fg-secondary",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
