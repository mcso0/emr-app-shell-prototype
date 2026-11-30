import type { Metadata } from "next";
import Link from "next/link";

import { ChevronRightIcon } from "@/components/icons";

import styles from "../site.module.css";
import { DocHeader, DocSection } from "./doc-parts";
import { DocsToc, type DocsTocItem } from "./docs-nav";

export const metadata: Metadata = {
  title: "디자인 시스템 문서",
  description: "CLAiR EMR 디자인 시스템의 소개와 원칙입니다.",
};

const principles = [
  {
    title: "표현보다 쓸모가 먼저입니다",
    body: "환자, 보호자, 담당자, 상태, 금액을 그 정보가 영향을 주는 동작 바로 옆에 둡니다.",
  },
  {
    title: "맥락을 유지합니다",
    body: "다른 화면으로 옮기지 않고, 밀도 있는 레이아웃 안에서 정보를 보여 줍니다.",
  },
  {
    title: "의미 색은 고정입니다",
    body: "완료, 진행, 경고, 위험, 보류의 색은 화면마다 바꾸지 않습니다.",
  },
  {
    title: "설명보다 데이터가 먼저입니다",
    body: "설명 문구를 늘리지 않고 표, 대기열, 폼으로 보여 줍니다.",
  },
  {
    title: "선택은 분명하게 보여 줍니다",
    body: "선택된 항목만 눈에 띄게 하고, 나머지 카드는 조용하게 둡니다.",
  },
  {
    title: "실패를 숨기지 않습니다",
    body: "로딩, 빈 상태, 오류, 권한 없음은 모양과 문구가 서로 다릅니다.",
  },
];

const sections = [
  {
    href: "/design-system/docs/foundations",
    title: "기초",
    body: "색, 글자, 간격과 밀도, 모양과 깊이, 글쓰기",
  },
  {
    href: "/design-system/docs/patterns",
    title: "업무 패턴",
    body: "업무 패턴 여섯 가지의 사용 규칙",
  },
  {
    href: "/design-system/docs/decisions",
    title: "결정 기록",
    body: "주요 결정 여섯 가지와 진행 순서",
  },
];

const toc: DocsTocItem[] = [
  { id: "principles", label: "원칙" },
  { id: "sections", label: "문서 구성" },
];

export default function DesignSystemDocsPage() {
  return (
    <>
      <DocHeader
        section="시작하기"
        title="소개와 원칙"
        lead="CLAiR EMR은 동물병원 외래 업무를 위한 밝은 업무용 작업 공간입니다. 오래 진료하는 동안에도 조용하고, 정확하고, 지치지 않는 화면을 목표로 합니다."
      />

      <DocSection id="principles" title="원칙">
        {principles.map((principle) => (
          <div key={principle.title} className={styles.docBlock}>
            <h3 className={styles.docSubheading}>{principle.title}</h3>
            <p className={styles.docText}>{principle.body}</p>
          </div>
        ))}
      </DocSection>

      <DocSection id="sections" title="문서 구성">
        <ul className="grid gap-3">
          {sections.map((section) => (
            <li key={section.href}>
              <Link
                href={section.href}
                className="flex items-center justify-between gap-4 rounded-[var(--ds-radius-4xl)] bg-[var(--emr-surface-muted)] px-6 py-5 outline-none transition-colors hover:bg-[var(--emr-state-hover)] focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[16px] font-semibold leading-6 text-foreground">{section.title}</span>
                  <span className="text-[14px] leading-5 text-[var(--emr-text-secondary)]">{section.body}</span>
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-[var(--emr-text-tertiary)]" />
              </Link>
            </li>
          ))}
        </ul>
      </DocSection>

      <DocsToc items={toc} />
    </>
  );
}
