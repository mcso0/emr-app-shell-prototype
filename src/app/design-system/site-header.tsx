"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { CloseIcon, MenuIcon } from "@/components/icons";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { brandFont } from "./brand-font";
import { designSystemRepositoryUrl, pillClassName } from "./site-parts";
import styles from "./site.module.css";

const pageLinks = [
  { href: "/design-system/components", label: "컴포넌트" },
  { href: "/design-system/patterns", label: "패턴" },
  { href: "/design-system/docs", label: "문서" },
];

const docLinks = [
  { href: "/design-system/docs/foundations", label: "기초" },
  { href: "/design-system/docs/patterns", label: "업무 패턴 규칙" },
  { href: "/design-system/docs/decisions", label: "결정 기록" },
];

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/design-system" className={cn(styles.brand, brandFont.className)} onClick={onNavigate}>
      <span className={styles.brandMark}>
        <Image src="/rounds-logo-mark.svg" alt="" width={20} height={20} />
      </span>
      <span>
        Rounds <span className={styles.brandSuffix}>DS</span>
      </span>
    </Link>
  );
}

export function DesignSystemSiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={styles.header}>
      <div aria-hidden="true" className={styles.headerBlur}>
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className={styles.headerRow}>
        <Brand />
        <nav aria-label="디자인 시스템 페이지" className={styles.nav}>
          {pageLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              data-ds-ripple=""
              aria-current={pathname.startsWith(link.href) ? "page" : undefined}
              className={pillClassName({ variant: "ghost" })}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className={styles.headerEnd}>
          <a
            href={designSystemRepositoryUrl}
            target="_blank"
            rel="noreferrer"
            data-ds-ripple=""
            className={pillClassName({ variant: "ghost", className: styles.pillStrong })}
          >
            GitHub
          </a>
        </div>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            render={
              <button
                type="button"
                aria-label="메뉴 열기"
                data-ds-ripple=""
                className={pillClassName({
                  variant: "ghost",
                  className: cn(styles.pillIcon, styles.menuButton),
                })}
              />
            }
          >
            <MenuIcon aria-hidden="true" size={20} />
          </SheetTrigger>
          <SheetContent
            side="top"
            showCloseButton={false}
            className={cn(
              styles.tokens,
              "gap-0 bg-background text-base shadow-none duration-[360ms] data-[side=top]:h-dvh data-[side=top]:border-b-0 data-[side=top]:data-ending-style:translate-y-[-12px] data-[side=top]:data-starting-style:translate-y-[-12px]"
            )}
          >
            <div className={styles.headerRow}>
              <SheetTitle className="sr-only">메뉴</SheetTitle>
              <Brand onNavigate={closeMenu} />
              <SheetClose
                render={
                  <button
                    type="button"
                    aria-label="메뉴 닫기"
                    data-ds-ripple=""
                    className={pillClassName({
                      variant: "ghost",
                      className: cn(styles.pillIcon, styles.menuClose),
                    })}
                  />
                }
              >
                <CloseIcon aria-hidden="true" size={20} />
              </SheetClose>
            </div>
            <nav aria-label="디자인 시스템 페이지" className="overflow-y-auto px-2 pb-8">
              <div className={styles.menuLinks}>
                {pageLinks.map((link) => (
                  <Link key={link.href} href={link.href} className={styles.menuLink} onClick={closeMenu}>
                    {link.label}
                  </Link>
                ))}
                <a
                  href={designSystemRepositoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.menuLink}
                >
                  GitHub
                </a>
                <p className={styles.menuGroupLabel}>문서</p>
                {docLinks.map((link) => (
                  <Link key={link.href} href={link.href} className={styles.menuLink} onClick={closeMenu}>
                    {link.label}
                  </Link>
                ))}
              </div>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
