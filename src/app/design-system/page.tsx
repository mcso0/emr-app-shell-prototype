import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmrStatusBadge } from "@/components/emr/status-badge";
import {
  EmrTableCellText,
  EmrTableHeaderCell,
} from "@/components/emr/table-primitives";
import { ChevronRightIcon } from "@/components/icons";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { ClinicalWorkspaceDemo } from "./clinical-workspace-demo";
import {
  QueueCardPreview,
  SaveRecoveryPreview,
  TablePatternPreview,
} from "./pattern-previews";
import { DesignSystemSiteHeader } from "./site-header";

export const metadata: Metadata = {
  title: "디자인 시스템",
  description:
    "동물병원 외래 업무를 위한 CLAiR EMR 디자인 시스템입니다. 제품에서 실제로 쓰는 부품과 업무 패턴을 보여 줍니다.",
};

const repositoryUrl = "https://github.com/mcso0/emr-app-shell-prototype";

const sectionLinks = [
  { href: "#principles", label: "원칙" },
  { href: "#status", label: "상태 체계" },
  { href: "#patterns", label: "업무 패턴" },
  { href: "#process", label: "만든 과정" },
];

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

const statusFlow = ["요청", "대기중", "진행중", "완료"];

const statusTones = [
  { tone: "중립", labels: ["요청", "대기중"], usage: "아직 시작하지 않은 업무" },
  { tone: "정보", labels: ["진행중", "조제중"], usage: "지금 처리하고 있는 업무" },
  { tone: "보류", labels: ["일시중지"], usage: "잠시 멈춰 둔 업무" },
  { tone: "경고", labels: ["재요청"], usage: "다시 확인해야 하는 업무" },
  { tone: "성공", labels: ["완료"], usage: "끝난 업무" },
  { tone: "위험", labels: ["취소"], usage: "취소된 업무" },
];

const patterns = [
  {
    title: "대기열 카드",
    body: "환자, 보호자, 요청 시점, 담당자를 카드 한 장의 고정된 자리에 보여 줍니다. 재요청과 경과 시간은 같은 자리에서 표시만 바뀝니다.",
    preview: <QueueCardPreview />,
  },
  {
    title: "표의 행 동작",
    body: "행 동작은 짧은 메뉴로 묶습니다. 위험한 동작은 따로 떼어 두고 실행 전에 확인을 받습니다.",
    preview: <TablePatternPreview />,
  },
  {
    title: "저장 실패 복구",
    body: "저장에 실패해도 입력한 내용을 지킵니다. 같은 자리에서 다시 시도할 수 있습니다.",
    preview: <SaveRecoveryPreview />,
  },
];

const processNotes = [
  {
    title: "결정은 작업 기록으로 남깁니다",
    body: "디자인 시스템 작업 기록이 114건 있습니다. 무엇을 왜 정했는지, 어떻게 확인했는지를 적습니다.",
  },
  {
    title: "부품의 상태는 Storybook에서 확인합니다",
    body: "스토리 파일 160개가 부품의 상태를 보여 줍니다. 키보드와 포커스 동작은 스토리의 상호작용 테스트로 확인합니다.",
  },
  {
    title: "문구는 자동으로 검사합니다",
    body: "제품 문구는 합니다체로 통일합니다. 검사 명령이 규칙에 맞지 않는 문구를 막습니다.",
  },
  {
    title: "AI는 기존 부품을 먼저 읽습니다",
    body: "AI가 부품 문서를 읽고 이미 있는 부품을 다시 쓰도록 Storybook 문서를 연결했습니다.",
  },
];

const linkClassName =
  "rounded-sm text-[var(--emr-text-link)] underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

const sectionTitleClassName = "emr-text-dialog-title font-semibold text-foreground";

export default function DesignSystemHomePage() {
  return (
    <main className="min-h-screen break-keep bg-background px-4 py-6 text-foreground sm:px-8">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12">
        <DesignSystemSiteHeader currentHref="/design-system" />

        <section aria-labelledby="workspace-title" className="flex flex-col gap-5">
          <div className="flex flex-col gap-4">
            <div className="max-w-[720px]">
              <h2 id="workspace-title" className="text-[24px] font-semibold leading-8">
                오래 진료해도 조용하고 정확한 화면
              </h2>
              <p className="emr-text-body mt-2 text-[var(--emr-text-secondary)]">
                CLAiR EMR은 동물병원 외래 업무를 위한 작업 공간입니다. 아래 화면은 제품에서
                실제로 쓰는 부품으로 만들었습니다. 대기열에서 환자를 고르고 조제를 진행해
                보실 수 있습니다.
              </p>
            </div>
            <nav aria-label="이 페이지의 섹션" className="flex flex-wrap items-center gap-1">
              {sectionLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="emr-text-body rounded-[var(--emr-radius-control)] px-2 py-1 text-[var(--emr-text-secondary)] outline-none transition-colors hover:bg-[var(--emr-state-hover)] focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>
          <ClinicalWorkspaceDemo />
        </section>

        <section id="principles" aria-labelledby="principles-title" className="flex flex-col gap-4">
          <h2 id="principles-title" className={sectionTitleClassName}>
            원칙
          </h2>
          <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {principles.map((principle) => (
              <li
                key={principle.title}
                className="border-t border-[var(--emr-border-default)] pt-3"
              >
                <h3 className="emr-text-body font-semibold text-foreground">
                  {principle.title}
                </h3>
                <p className="emr-text-body mt-1 text-[var(--emr-text-secondary)]">
                  {principle.body}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section id="status" aria-labelledby="status-title" className="flex flex-col gap-4">
          <div className="max-w-[720px]">
            <h2 id="status-title" className={sectionTitleClassName}>
              상태 체계
            </h2>
            <p className="emr-text-body mt-2 text-[var(--emr-text-secondary)]">
              업무 상태는 여덟 가지 이름과 여섯 가지 의미 색으로 고정합니다. 색만으로
              구분하지 않도록 아이콘과 글자를 함께 씁니다. 모든 상태의 글자는 자기 바탕
              위에서 대비 6:1 이상입니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2" aria-label="기본 업무 흐름">
            {statusFlow.map((label, index) => (
              <Fragment key={label}>
                {index > 0 ? (
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-[var(--emr-text-tertiary)]"
                  />
                ) : null}
                <EmrStatusBadge label={label} />
              </Fragment>
            ))}
          </div>
          <div className="overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]">
            <Table density="standard" layout="fill" minWidth={560}>
              <TableHeader>
                <TableRow>
                  <EmrTableHeaderCell>의미</EmrTableHeaderCell>
                  <EmrTableHeaderCell>상태 이름</EmrTableHeaderCell>
                  <EmrTableHeaderCell>쓰는 곳</EmrTableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statusTones.map((row) => (
                  <TableRow key={row.tone}>
                    <TableCell>
                      <EmrTableCellText>{row.tone}</EmrTableCellText>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        {row.labels.map((label) => (
                          <EmrStatusBadge key={label} label={label} />
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <EmrTableCellText>{row.usage}</EmrTableCellText>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        <section id="patterns" aria-labelledby="patterns-title" className="flex flex-col gap-4">
          <div className="max-w-[720px]">
            <h2 id="patterns-title" className={sectionTitleClassName}>
              업무 패턴
            </h2>
            <p className="emr-text-body mt-2 text-[var(--emr-text-secondary)]">
              화면마다 새로 만들지 않고 같은 조합을 다시 씁니다. 아래 예시는 모두 직접 눌러
              보실 수 있습니다.{" "}
              <Link className={linkClassName} href="/design-system/patterns">
                여섯 가지 패턴 모두 보기
              </Link>
            </p>
          </div>
          <div className="flex flex-col">
            {patterns.map((pattern) => (
              <article
                key={pattern.title}
                className="grid gap-4 border-t border-[var(--emr-border-default)] py-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8"
              >
                <div>
                  <h3 className="emr-text-panel-title font-semibold text-foreground">
                    {pattern.title}
                  </h3>
                  <p className="emr-text-body mt-1 text-[var(--emr-text-secondary)]">
                    {pattern.body}
                  </p>
                </div>
                <div className="min-w-0 overflow-x-auto overscroll-none">{pattern.preview}</div>
              </article>
            ))}
          </div>
        </section>

        <section id="process" aria-labelledby="process-title" className="flex flex-col gap-4">
          <div className="max-w-[720px]">
            <h2 id="process-title" className={sectionTitleClassName}>
              만든 과정
            </h2>
            <p className="emr-text-body mt-2 text-[var(--emr-text-secondary)]">
              이 시스템은 화면을 먼저 그리고 규칙을 붙인 것이 아닙니다. 실제 업무 화면을
              만들면서 반복되는 판단을 규칙으로 옮겼습니다. 아래 숫자는 2026년 11월 30일
              기준입니다.
            </p>
          </div>
          <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {processNotes.map((note) => (
              <li key={note.title} className="border-t border-[var(--emr-border-default)] pt-3">
                <h3 className="emr-text-body font-semibold text-foreground">{note.title}</h3>
                <p className="emr-text-body mt-1 text-[var(--emr-text-secondary)]">{note.body}</p>
              </li>
            ))}
          </ul>
          <p className="emr-text-body flex flex-wrap gap-x-4 gap-y-1">
            <Link className={linkClassName} href="/design-system/decisions">
              주요 결정 여섯 가지 보기
            </Link>
            <a
              className={linkClassName}
              href={`${repositoryUrl}/tree/main/docs/work/design-system`}
              target="_blank"
              rel="noreferrer"
            >
              작업 기록 보기
            </a>
            <a
              className={linkClassName}
              href={`${repositoryUrl}/blob/main/docs/design/system/DESIGN.md`}
              target="_blank"
              rel="noreferrer"
            >
              디자인 문서 보기
            </a>
            <a className={linkClassName} href={repositoryUrl} target="_blank" rel="noreferrer">
              저장소 보기
            </a>
          </p>
        </section>

        <footer className="border-t border-[var(--emr-border-default)] pt-4">
          <p className="emr-text-metadata text-[var(--emr-text-tertiary)]">
            이 페이지의 환자, 보호자, 직원, 진료 정보는 모두 합성 데이터입니다. 화면의 동작은
            이 브라우저 안에서만 유지되며 실제로 저장하지 않습니다.
          </p>
        </footer>
      </div>
    </main>
  );
}
