"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "../site.module.css";

const groups = [
  {
    title: "시작하기",
    links: [{ href: "/design-system/docs", label: "소개와 원칙" }],
  },
  {
    title: "규칙",
    links: [
      { href: "/design-system/docs/foundations", label: "기초" },
      { href: "/design-system/docs/patterns", label: "업무 패턴" },
    ],
  },
  {
    title: "기록",
    links: [{ href: "/design-system/docs/decisions", label: "결정 기록" }],
  },
  {
    title: "갤러리",
    links: [
      { href: "/design-system/components", label: "컴포넌트" },
      { href: "/design-system/patterns", label: "패턴" },
    ],
  },
];

export function DocsNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="문서 목록" className={styles.docsAsideScroll}>
      {groups.map((group) => (
        <div key={group.title} className={styles.docsNavGroup}>
          <p className={styles.docsNavLabel}>{group.title}</p>
          <ul className={styles.docsNavList}>
            {group.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={link.href === pathname ? "page" : undefined}
                  className={styles.docsNavLink}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export type DocsTocItem = { id: string; label: string; depth?: 2 | 3 };

/** The contents list of the current page. It marks the section that is being read. */
export function DocsToc({ items }: { items: DocsTocItem[] }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;

    const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>("a[data-toc-id]"));
    let frame = 0;

    // The section being read is the last one whose top has passed under the header.
    function mark() {
      frame = 0;
      let current: string | undefined;

      for (const item of items) {
        const target = document.getElementById(item.id);
        if (target && target.getBoundingClientRect().top <= 120) current = item.id;
      }

      for (const link of links) {
        if (link.dataset.tocId === current) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(mark);
    }

    mark();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [items]);

  return (
    <aside className={styles.docsToc}>
      <nav ref={ref} aria-label="이 페이지의 내용" className={styles.docsTocInner}>
        {items.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            data-toc-id={item.id}
            data-depth={item.depth ?? 2}
            className={styles.docsTocLink}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </aside>
  );
}
