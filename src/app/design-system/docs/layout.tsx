import type { ReactNode } from "react";

import styles from "../site.module.css";
import { DocsNav } from "./docs-nav";

/** Fixed page list on the left, a 640px reading column, and each page's own contents list on the right. */
export default function DesignSystemDocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.docs}>
      <aside className={styles.docsAside}>
        <DocsNav />
      </aside>
      <main className={styles.docsContent}>
        <div>{children}</div>
      </main>
    </div>
  );
}
