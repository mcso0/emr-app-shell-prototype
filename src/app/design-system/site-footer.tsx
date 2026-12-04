import Image from "next/image";
import Link from "next/link";

import { FooterWordmark } from "./site-interactions";
import { designSystemRepositoryUrl } from "./site-parts";
import styles from "./site.module.css";

const footerGroups = [
  {
    id: "footer-browse",
    title: "둘러보기",
    links: [
      { href: "/design-system/components", label: "컴포넌트" },
      { href: "/design-system/patterns", label: "패턴" },
      { href: "/design-system/docs", label: "문서" },
    ],
  },
  {
    id: "footer-docs",
    title: "문서",
    links: [
      { href: "/design-system/docs", label: "소개와 원칙" },
      { href: "/design-system/docs/foundations", label: "기초" },
      { href: "/design-system/docs/patterns", label: "업무 패턴 규칙" },
      { href: "/design-system/docs/decisions", label: "결정 기록" },
    ],
  },
  {
    id: "footer-foundations",
    title: "기초",
    links: [
      { href: "/design-system/docs/foundations#color", label: "색" },
      { href: "/design-system/docs/foundations#type", label: "글자" },
      { href: "/design-system/docs/foundations#density", label: "밀도" },
      { href: "/design-system/docs/foundations#shape", label: "모양" },
      { href: "/design-system/docs/foundations#writing", label: "글쓰기" },
    ],
  },
  {
    id: "footer-patterns",
    title: "업무 패턴",
    links: [
      { href: "/design-system/docs/patterns#patient-context-bar", label: "환자 정보 바" },
      { href: "/design-system/docs/patterns#queue-card", label: "대기열 카드" },
      { href: "/design-system/docs/patterns#status-badge", label: "상태 표시" },
      { href: "/design-system/docs/patterns#table-patterns", label: "표와 대기열 조합" },
      { href: "/design-system/docs/patterns#save-recovery", label: "저장 실패 복구" },
    ],
  },
];

export function DesignSystemSiteFooter() {
  return (
    <div className={styles.footerWrap}>
      <footer className={styles.footer}>
        <div className={styles.footerGrid}>
          <div className={styles.footerBrand}>
            <Link href="/design-system" aria-label="CLAiR Design System 홈" className={styles.footerMark}>
              <Image src="/rounds-logo-mark.svg" alt="" width={28} height={28} />
            </Link>
            <p className={styles.footerNote}>모든 예시는 합성 데이터입니다</p>
            <p className={styles.footerNote}>2026년 11월 30일 기준</p>
          </div>
          {footerGroups.map((group) => (
            <nav key={group.id} aria-labelledby={group.id} className="min-w-0">
              <h3 id={group.id} className={styles.footerHeading}>
                {group.title}
              </h3>
              <ul className={styles.footerLinks}>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={styles.footerLink}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <div className={styles.footerEnd}>
            <a href={designSystemRepositoryUrl} target="_blank" rel="noreferrer" className={styles.footerLink}>
              GitHub
            </a>
          </div>
        </div>
        <div className={styles.footerWordmarkBox}>
          <FooterWordmark text="CLAiR Design System" />
        </div>
      </footer>
    </div>
  );
}
