import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { DesignSystemSiteHeader } from "./site-header";
import { SiteInteractions } from "./site-interactions";
import styles from "./site.module.css";

export default function DesignSystemLayout({ children }: { children: ReactNode }) {
  return (
    <div className={cn(styles.tokens, styles.site)}>
      <DesignSystemSiteHeader />
      {children}
      <SiteInteractions />
    </div>
  );
}
