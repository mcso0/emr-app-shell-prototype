import type { Metadata } from "next";
import type { ReactNode } from "react";

import { APP_ICON_URLS } from "@/lib/app-icons";
import { cn } from "@/lib/utils";

import { DesignSystemSiteHeader } from "./site-header";
import { SiteInteractions } from "./site-interactions";
import styles from "./site.module.css";

// The design system site carries the Rounds DS mark. `icons` replaces the parent set, so keep the app's apple icon.
export const metadata: Metadata = {
  icons: {
    icon: { url: "/rounds-icon.svg", type: "image/svg+xml" },
    apple: { url: APP_ICON_URLS.apple, sizes: "180x180", type: "image/png" },
  },
};

export default function DesignSystemLayout({ children }: { children: ReactNode }) {
  return (
    <div className={cn(styles.tokens, styles.site)}>
      <DesignSystemSiteHeader />
      {children}
      <SiteInteractions />
    </div>
  );
}
