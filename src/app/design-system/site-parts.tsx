import type { ReactNode } from "react";
import Link from "next/link";

import { ChevronRightIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

import { FitStage } from "./site-interactions";
import styles from "./site.module.css";

export const designSystemRepositoryUrl = "https://github.com/mcso0/emr-app-shell-prototype";

type PillVariant = "primary" | "secondary" | "ghost" | "text";
type PillSize = "default" | "medium" | "large";

const pillVariantClassNames: Record<PillVariant, string> = {
  primary: styles.pillPrimary,
  secondary: styles.pillSecondary,
  ghost: styles.pillGhost,
  text: styles.pillText,
};

const pillSizeClassNames: Record<PillSize, string | undefined> = {
  default: undefined,
  medium: styles.pillMedium,
  large: styles.pillLarge,
};

/** Class names for the site frame's pill controls. Navigation uses links, so this styles a link too. */
export function pillClassName({
  variant = "primary",
  size = "default",
  className,
}: {
  variant?: PillVariant;
  size?: PillSize;
  className?: string;
} = {}) {
  return cn(styles.pill, pillVariantClassNames[variant], pillSizeClassNames[size], className);
}

export function PillLink({
  href,
  variant,
  size,
  className,
  children,
}: {
  href: string;
  variant?: PillVariant;
  size?: PillSize;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} data-ds-ripple="" className={pillClassName({ variant, size, className })}>
      {children}
    </Link>
  );
}

export function SectionHeader({
  id,
  eyebrow,
  title,
  lead,
  align = "center",
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "center" | "start";
}) {
  return (
    <header className={cn(styles.sectionHeader, align === "center" && styles.sectionHeaderCenter)}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {lead ? <p className={styles.sectionLead}>{lead}</p> : null}
    </header>
  );
}

/**
 * A live component on a 3:2 stage with a label row that links to the gallery. The component
 * is laid out at `width` and scaled to the stage, so a small control still fills the card.
 */
export function PreviewCard({
  name,
  href,
  width = 224,
  children,
}: {
  name: string;
  href: string;
  width?: number;
  children: ReactNode;
}) {
  return (
    <div className={cn(styles.panelCard, styles.previewCard)}>
      <div className={styles.previewCardStage}>
        <div className="flex min-w-0 flex-1 self-stretch p-3">
          <FitStage contain width={width} maxScale={1.4}>
            <div className="flex justify-center *:min-w-0">{children}</div>
          </FitStage>
        </div>
      </div>
      <div className={styles.previewCardLabel}>
        <Link href={href} className={styles.previewCardLink}>
          {name}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
