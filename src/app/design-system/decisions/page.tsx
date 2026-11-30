import type { Metadata } from "next";
import Link from "next/link";

import {
  EmrTableCellText,
  EmrTableHeaderCell,
} from "@/components/emr/table-primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { renderInlineCode as renderCode } from "../inline-code";
import { DesignSystemSiteHeader } from "../site-header";

export const metadata: Metadata = {
  title: "디자인 시스템 결정 기록",
  description:
    "CLAiR EMR 디자인 시스템의 주요 결정입니다. 배경, 결정, 확인한 방법을 저장소의 기록과 함께 보여 줍니다.",
};

const repositoryUrl = "https://github.com/mcso0/emr-app-shell-prototype";

const decisions = [
  {
    id: "patient-context",
    title: "환자 정보 바는 읽지 못한 값을 없는 값처럼 보여 주지 않습니다",
    background:
      "조제, 검사, 영상 화면에 바로 들어오거나 새로 고치면 환자 정보 바가 아직 읽지 못한 값을 `미상`으로 표시하는 경우가 있었습니다.",
    decision:
      "환자 정보 바는 차트, 조제, 검사, 영상이 함께 쓰는 공용 부품 하나로 둡니다. 없는 값, 읽는 중, 읽기 실패, 권한 없음을 서로 다르게 보여 줍니다.",
    verification:
      "기록 기준으로 브라우저 회귀 테스트 17건, 서버 회귀 테스트 22건, Storybook 테스트 16건이 통과했습니다.",
    recordPath: "docs/work/design-system/DESIGN-SYSTEM-PR-091-cds-v2-patient-context-bar.md",
    example: { href: "/design-system", label: "홈의 예시 화면에서 불러오는 중 상태 보기" },
  },
  {
    id: "empty-states",
    title: "빈 화면은 왜 비었는지 말합니다",
    background:
      "빈 영역만 보이면 직원은 추측해야 합니다. 데이터를 읽는 중인지, 필터에 가려졌는지, 볼 권한이 없는지, 아직 만들어지지 않았는지 알 수 없습니다.",
    decision:
      "빈 상태를 이유로 나눕니다. 데이터 없음, 검색 결과 없음, 필터 결과 없음, 범위 밖, 권한 없음, 읽는 중, 읽기 실패는 모양과 문구가 서로 다릅니다.",
    verification: "공용 부품 `EmrEmptyState`가 이 구분을 그대로 받습니다. 홈의 예시 화면에서 직접 바꿔 볼 수 있습니다.",
    recordPath: "docs/design/system/empty-info-state-contract.md",
    example: { href: "/design-system", label: "홈의 예시 화면에서 상태 바꿔 보기" },
  },
  {
    id: "action-risk",
    title: "위험한 동작일수록 확인을 더 받습니다",
    background:
      "동작이 위험을 어떻게 알리고, 언제 확인을 받고, 실패하면 어떻게 복구하는지를 화면마다 따로 정하지 않도록 규칙으로 묶었습니다.",
    decision:
      "동작을 안전, 상태 변경, 금액, 삭제, 사용 불가의 다섯 단계로 나눕니다. 금액을 바꾸는 동작은 실행 전에 요약을 보여 주고 확인을 받습니다. 쓸 수 없는 동작은 비활성 버튼만 두지 않고 이유를 보여 줍니다.",
    verification: "수납, 차트 완료, 접수, 고객 관리, 병원 관리 화면의 후속 작업이 이 규칙을 기준으로 삼습니다.",
    recordPath: "docs/design/system/cta-risk-taxonomy.md",
    example: null,
  },
  {
    id: "sort-filter",
    title: "정렬과 필터는 수납 표에서 먼저 증명했습니다",
    background:
      "표의 머리 칸이 정렬되는 것처럼 보이기만 하면 안 됩니다. 표가 실제로 데이터를 정렬하고 걸러 낼 때만 그 표시를 답니다.",
    decision:
      "모든 표에 한 번에 넣지 않고 대표 표 하나에서 먼저 증명합니다. 첫 대상은 금액을 편집하는 수납 표입니다. 정렬과 필터가 행, 금액, 합계를 깨뜨리지 않는지를 가장 엄격하게 확인할 수 있기 때문입니다. 여러 조건은 모두 만족해야 하는 방식으로 묶습니다.",
    verification: "수납 표에서 확인한 뒤 차트 오더, 고객, 병원 관리 표로 넓혔습니다.",
    recordPath: "docs/design/system/table-sort-filter-behavior.md",
    example: null,
  },
  {
    id: "queue-search",
    title: "대기열 검색은 선택을 바꾸지 않습니다",
    background:
      "대기열에서 환자를 찾으려고 글자를 입력하는 동안 지금 보고 있던 업무가 바뀌면 안 됩니다.",
    decision:
      "검색어를 입력해도 선택된 업무는 그대로 둡니다. 검색하는 동안에는 `검색 결과 N건`을 보여 줍니다. 결과가 없으면 없다고 알리고, Escape로 검색을 닫습니다.",
    verification: "처치, 검사, 영상 대기열에서 검색 열기, 거르기, 결과 없음, 지우기, 닫기를 브라우저 테스트로 확인했습니다.",
    recordPath: "docs/work/design-system/DESIGN-SYSTEM-PR-049-queue-header-inline-search-ux.md",
    example: null,
  },
  {
    id: "accessibility",
    title: "접근성은 재 보고, 통과하지 못했다고 적었습니다",
    background:
      "Storybook 테스트의 접근성 옵션은 실제로는 검사를 돌리지 않고 있었습니다. 그래서 검사 도구를 따로 돌려서 재 보았습니다.",
    decision:
      "Storybook 예시 705개의 첫 상태를 axe-core로 검사했습니다. 629개에서 한 가지 이상의 지적이 나왔습니다. 글자 대비 부족이 139개, 누르는 영역 부족이 31개 예시에서 나왔습니다. 자동 검사 결과만으로 WCAG 준수를 선언하지 않습니다.",
    verification:
      "남은 일을 우선순위와 함께 적었습니다. 예: 일부 보조 글자의 대비 3.69:1, 표 너비 조절 버튼의 크기 8×24px.",
    recordPath: "docs/completed/design-system/2026-10-12-storybook-accessibility-audit.md",
    example: { href: "/design-system/foundations#color", label: "기초에서 지금의 대비 수치 보기" },
  },
];

const timeline = [
  { period: "2026년 5월 10일 ~ 13일", work: "화면 일관성 점검, 토큰 기초, 색 방향 확정", records: "001 ~ 003" },
  { period: "5월 14일", work: "모듈마다 색을 의미 토큰으로 정리", records: "004 ~ 018" },
  { period: "5월 20일", work: "표와 폼 표준화", records: "019 ~ 020" },
  { period: "5월 24일 ~ 26일", work: "표의 공용 머리 칸과 셀, 정렬과 필터 규칙, 고급 필터", records: "021 ~ 037" },
  { period: "5월 31일 ~ 6월 3일", work: "앱 셸 정렬, 모듈 목록 사이드 패널 통합, 데스크톱 점검", records: "038 ~ 043" },
  { period: "6월 6일 ~ 8일", work: "테두리와 그림자, 빈 상태, 탭과 밀도 규칙, 대기열 검색", records: "044 ~ 050" },
  { period: "6월 14일 ~ 15일", work: "Storybook 구축, AI가 읽는 부품 문서 연결, 상호작용 테스트 기준", records: "048 ~ 069" },
  { period: "7월 5일 ~ 26일", work: "규칙을 공용 부품으로 옮김: 빈 상태, 우측 패널, 인라인 알림, 필수 표시, 문구 기준", records: "070 ~ 083" },
  { period: "7월 26일 ~ 8월 2일", work: "고정 열 표, 머리글 밀도", records: "084 ~ 089" },
  { period: "8월 15일 ~ 9월 26일", work: "중립 테두리와 상태 토큰, 표의 높이·스크롤·너비 조절 규칙", records: "092 ~ 101" },
  { period: "9월 27일 ~ 10월 12일", work: "진료 화면 제목과 동작, 환자 정보 바의 읽기 상태", records: "091, 102 ~ 107" },
  { period: "10월 11일 ~ 12일", work: "Storybook 전수 점검, 접근성 점검", records: "109" },
  { period: "10월 20일 ~ 11월 28일", work: "아이콘과 글자 간격 규칙, 키보드 동작, 합니다체 통일", records: "082, 110 ~ 111" },
];

const linkClassName =
  "rounded-sm text-[var(--emr-text-link)] underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

const bodyClassName = "emr-text-body text-[var(--emr-text-secondary)]";

export default function DesignSystemDecisionsPage() {
  return (
    <main className="min-h-screen break-keep bg-background px-4 py-6 text-foreground sm:px-8">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12">
        <DesignSystemSiteHeader currentHref="/design-system/decisions" />

        <div className="max-w-[720px]">
          <h2 className="text-[24px] font-semibold leading-8">결정 기록</h2>
          <p className={`${bodyClassName} mt-2`}>
            화면의 규칙은 실제 업무 화면을 만들면서 정했습니다. 아래는 저장소에 남긴 기록에서
            고른 여섯 가지입니다. 각 결정은 배경, 결정, 확인의 순서로 적었습니다.
          </p>
        </div>

        <section aria-labelledby="decisions-title" className="flex flex-col gap-4">
          <h3 id="decisions-title" className="emr-text-dialog-title font-semibold text-foreground">
            주요 결정
          </h3>
          <div className="flex flex-col">
            {decisions.map((item) => (
              <article
                key={item.id}
                id={item.id}
                className="grid gap-4 border-t border-[var(--emr-border-default)] py-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-8"
              >
                <div className="flex flex-col gap-3">
                  <h4 className="emr-text-panel-title font-semibold text-foreground">
                    {item.title}
                  </h4>
                  <p className="emr-text-body flex flex-col items-start gap-1">
                    <a
                      className={linkClassName}
                      href={`${repositoryUrl}/blob/main/${item.recordPath}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      기록 원문 보기
                    </a>
                    {item.example ? (
                      <Link className={linkClassName} href={item.example.href}>
                        {item.example.label}
                      </Link>
                    ) : null}
                  </p>
                </div>
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[64px_minmax(0,1fr)]">
                  <dt className="emr-text-body font-medium text-[var(--emr-text-tertiary)]">배경</dt>
                  <dd className={bodyClassName}>{renderCode(item.background)}</dd>
                  <dt className="emr-text-body font-medium text-[var(--emr-text-tertiary)]">결정</dt>
                  <dd className="emr-text-body text-foreground">{renderCode(item.decision)}</dd>
                  <dt className="emr-text-body font-medium text-[var(--emr-text-tertiary)]">확인</dt>
                  <dd className={bodyClassName}>{renderCode(item.verification)}</dd>
                </dl>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="timeline-title" className="flex flex-col gap-4">
          <div className="max-w-[720px]">
            <h3 id="timeline-title" className="emr-text-dialog-title font-semibold text-foreground">
              진행 순서
            </h3>
            <p className={`${bodyClassName} mt-2`}>
              날짜와 번호는 디자인 시스템 작업 기록의 표기를 따랐습니다. 기록은 모두 저장소에
              있습니다.
            </p>
          </div>
          <div className="overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]">
            <Table density="standard" layout="fill" minWidth={640}>
              <TableHeader>
                <TableRow>
                  <EmrTableHeaderCell>기간</EmrTableHeaderCell>
                  <EmrTableHeaderCell>한 일</EmrTableHeaderCell>
                  <EmrTableHeaderCell>기록 번호</EmrTableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timeline.map((row) => (
                  <TableRow key={row.records}>
                    <TableCell>
                      <EmrTableCellText>{row.period}</EmrTableCellText>
                    </TableCell>
                    <TableCell>
                      <EmrTableCellText>{row.work}</EmrTableCellText>
                    </TableCell>
                    <TableCell>
                      <EmrTableCellText>{row.records}</EmrTableCellText>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="emr-text-body">
            <a
              className={linkClassName}
              href={`${repositoryUrl}/tree/main/docs/work/design-system`}
              target="_blank"
              rel="noreferrer"
            >
              작업 기록 전체 보기
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
