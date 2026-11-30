import Image from "next/image";
import Link from "next/link";

import { EmrPageHeader } from "@/components/emr/page-header";

const pageLinks = [
  { href: "/design-system", label: "홈" },
  { href: "/design-system/foundations", label: "기초" },
  { href: "/design-system/patterns", label: "업무 패턴" },
  { href: "/design-system/decisions", label: "결정 기록" },
];

export function DesignSystemSiteHeader({ currentHref }: { currentHref: string }) {
  return (
    <EmrPageHeader
      className="border-b border-[var(--emr-border-default)] pb-4"
      icon={
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--emr-radius-control)] bg-brand">
          <Image src="/clair-logo-mark.svg" alt="" width={15} height={19} />
        </span>
      }
      title="CLAiR EMR 디자인 시스템"
      actions={
        <nav aria-label="디자인 시스템 페이지" className="flex items-center gap-1">
          {pageLinks.map((link) => {
            const current = link.href === currentHref;

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? "page" : undefined}
                className="emr-text-body rounded-[var(--emr-radius-control)] px-2 py-1 text-[var(--emr-text-secondary)] outline-none transition-colors hover:bg-[var(--emr-state-hover)] focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-[var(--emr-state-selected)] aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      }
    />
  );
}
