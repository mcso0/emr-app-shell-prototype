import type { ReactNode } from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import styles from "../site.module.css";

/** Breadcrumb, page title and one lead paragraph at the top of a document page. */
export function DocHeader({ section, title, lead }: { section?: string; title: string; lead: ReactNode }) {
  return (
    <div>
      <nav aria-label="현재 위치">
        <ol className={styles.docCrumbs}>
          <li>
            <Link href="/design-system/docs">문서</Link>
          </li>
          {section ? (
            <>
              <li aria-hidden="true">/</li>
              <li>{section}</li>
            </>
          ) : null}
          <li aria-hidden="true">/</li>
          <li aria-current="page">{title}</li>
        </ol>
      </nav>
      <h1 className={styles.docTitle}>{title}</h1>
      <p className={styles.docLead}>{lead}</p>
    </div>
  );
}

export function DocSection({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.docSection}>
      <h2 id={`${id}-title`} className={styles.docHeading}>
        {title}
      </h2>
      <div className={styles.docBody}>
        {lead ? <p className={styles.docText}>{lead}</p> : null}
        {children}
      </div>
    </section>
  );
}

/** A framed stage for a live example inside a document. Wide examples scroll inside the frame. */
export function DocPreview({ fit = false, children }: { fit?: boolean; children: ReactNode }) {
  return <div className={cn(styles.docPreview, fit && styles.docPreviewFit)}>{children}</div>;
}
