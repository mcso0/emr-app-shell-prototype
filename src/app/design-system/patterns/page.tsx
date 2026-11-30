import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmrStatusBadge } from "@/components/emr/status-badge";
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

import { renderInlineCode } from "../inline-code";
import { SaveRecoveryPreview } from "../pattern-previews";
import { DesignSystemSiteHeader } from "../site-header";
import {
  FeedbackChoiceExamples,
  PatientContextBarExample,
  QueueCardExamples,
  TablePatternsExample,
} from "./pattern-examples";

export const metadata: Metadata = {
  title: "디자인 시스템 업무 패턴",
  description:
    "CLAiR EMR 디자인 시스템의 업무 패턴입니다. 환자 정보 바, 대기열 카드, 상태 표시, 표 조합, 저장 실패 복구, 빈 상태와 알림의 규칙과 예시를 보여 줍니다.",
};

const sectionLinks = [
  { href: "#patient-context-bar", label: "환자 정보 바" },
  { href: "#queue-card", label: "대기열 카드" },
  { href: "#status-badge", label: "상태 표시" },
  { href: "#table-patterns", label: "표와 대기열 조합" },
  { href: "#save-recovery", label: "저장 실패 복구" },
  { href: "#feedback-choice", label: "빈 상태와 알림" },
];

const statusLabels = ["요청", "대기중", "진행중", "조제중", "일시중지", "재요청", "완료", "취소"];

const tablePatternRules = [
  {
    pattern: "상태 칸",
    use: "밀도 높은 표 칸에 업무 상태를 보여 줄 때",
    avoid: "기능 고유 상태에 임의의 색을 만들 때",
  },
  {
    pattern: "행 동작 칸",
    use: "행 동작을 짧은 메뉴로 묶고 위험한 동작을 분리할 때",
    avoid: "행의 주요 업무를 더보기 메뉴 안에 숨길 때",
  },
  {
    pattern: "필터 툴바",
    use: "작은 상태 필터와 보조 필터, 검색이 함께 필요할 때",
    avoid: "페이지 이동이나 끝없이 늘어나는 분류",
  },
  {
    pattern: "빈 표",
    use: "필터나 범위 때문에 보이는 행이 없을 때",
    avoid: "다음 행동이 필요한데 모호한 빈 문구만 둘 때",
  },
  {
    pattern: "정렬·필터 머리 칸",
    use: "머리 칸에서 정렬과 필터를 바로 보여 줄 때",
    avoid: "켜진 정렬과 필터 상태를 별도 툴바에만 숨길 때",
  },
  {
    pattern: "행 선택",
    use: "여러 행을 골라 한 번에 처리할 때",
    avoid: "서버 권한 검사를 대신할 때",
  },
  {
    pattern: "밀도 선택",
    use: "운영용 큰 표에서 행 높이를 바꿀 때",
    avoid: "작은 일회성 목록",
  },
  {
    pattern: "긴 글자 칸",
    use: "칸 안의 긴 글자를 말줄임이나 두 줄로 제한할 때",
    avoid: "긴 글자가 표 전체 폭을 예측할 수 없게 바꾸도록 둘 때",
  },
];

const saveRecoverySteps = [
  {
    step: "저장 중",
    body: "입력창을 읽기 전용으로 잠그고 버튼을 비활성으로 바꿉니다. 여러 번 눌러도 요청은 한 번만 보냅니다.",
  },
  {
    step: "실패",
    body: "입력값은 그대로 둡니다. 저장 버튼 자리에 오류 알림이 나타나고, 그 안의 `다시 시도`가 같은 폼을 다시 제출합니다.",
  },
  { step: "다시 시도 중", body: "저장 중과 같이 잠급니다." },
  { step: "성공", body: "오류 알림을 없애고 저장된 내용을 성공 알림으로 보여 줍니다." },
];

const feedbackChoiceRules = [
  {
    pattern: "빈 상태",
    use: "화면이나 섹션은 정상인데 아직 보여 줄 항목이 없을 때",
    avoid: "읽기 실패, 권한 차단, 기능 저하를 빈 상태처럼 보이게 할 때",
  },
  {
    pattern: "정보 박스",
    use: "작업은 계속할 수 있지만 전제 조건이나 해석 기준을 알려야 할 때",
    avoid: "사용자가 바로 복구해야 하는 오류나 권한 문제",
  },
  {
    pattern: "인라인 알림",
    use: "실패, 기능 저하, 권한 차단처럼 복구 경로와 함께 계속 남아야 하는 피드백",
    avoid: "단순 안내나 빈 목록 설명",
  },
];

const linkClassName =
  "rounded-sm text-[var(--emr-text-link)] underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";
const bodyClassName = "emr-text-body text-[var(--emr-text-secondary)]";
const ruleTitleClassName = "emr-text-body font-semibold text-foreground";
const captionClassName = "emr-text-metadata text-[var(--emr-text-tertiary)]";
const tableFrameClassName =
  "overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]";

function RuleList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h4 className={ruleTitleClassName}>{title}</h4>
      <ul className={`${bodyClassName} mt-1 flex list-disc flex-col gap-1 pl-5`}>
        {items.map((item) => (
          <li key={item}>{renderInlineCode(item)}</li>
        ))}
      </ul>
    </div>
  );
}

function PatternSection({
  id,
  title,
  summary,
  use,
  avoid,
  decision,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  use: string[];
  avoid: string[];
  decision?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <article
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid gap-6 border-t border-[var(--emr-border-default)] py-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h3 id={`${id}-title`} className="emr-text-dialog-title font-semibold text-foreground">
            {title}
          </h3>
          <p className={`${bodyClassName} mt-2`}>{summary}</p>
        </div>
        <RuleList title="이럴 때 씁니다" items={use} />
        <RuleList title="하지 않습니다" items={avoid} />
        {decision ? (
          <p className="emr-text-body">
            <Link className={linkClassName} href={decision.href}>
              {decision.label}
            </Link>
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </article>
  );
}

function UseAvoidTable({
  rows,
}: {
  rows: Array<{ pattern: string; use: string; avoid: string }>;
}) {
  return (
    <div className={tableFrameClassName}>
      <Table density="standard" layout="fill" minWidth={640}>
        <TableHeader>
          <TableRow>
            <EmrTableHeaderCell>패턴</EmrTableHeaderCell>
            <EmrTableHeaderCell>써야 할 때</EmrTableHeaderCell>
            <EmrTableHeaderCell>쓰면 안 될 때</EmrTableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.pattern}>
              <TableCell>
                <EmrTableCellText>{row.pattern}</EmrTableCellText>
              </TableCell>
              <TableCell>
                <EmrTableCellText mode="two-line-if-long">{row.use}</EmrTableCellText>
              </TableCell>
              <TableCell>
                <EmrTableCellText mode="two-line-if-long">{row.avoid}</EmrTableCellText>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function DesignSystemPatternsPage() {
  return (
    <main className="min-h-screen break-keep bg-background px-4 py-6 text-foreground sm:px-8">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-10">
        <DesignSystemSiteHeader currentHref="/design-system/patterns" />

        <div className="flex flex-col gap-4">
          <div className="max-w-[720px]">
            <h2 className="text-[24px] font-semibold leading-8">업무 패턴</h2>
            <p className={`${bodyClassName} mt-2`}>
              화면마다 새로 만들지 않고 같은 조합을 다시 씁니다. 여섯 가지 패턴의 규칙과
              예시입니다. 예시는 모두 직접 눌러 보실 수 있습니다.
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

        <div className="flex flex-col">
          <PatternSection
            id="patient-context-bar"
            title="환자 정보 바"
            summary="진료 작업 가까이에 환자, 보호자, 바이탈, 메모를 한 줄로 보여 줍니다."
            use={[
              "차트, 조제와 처치, 검사, 영상, 수납 화면의 머리글 안에 씁니다.",
              "환자, 보호자, 바이탈, 메모의 순서로 보여 줍니다. 수납 화면은 보호자를 먼저 둡니다.",
              "읽는 중인 값은 자리를 유지한 채 뼈대로 보여 줍니다.",
            ]}
            avoid={[
              "화면마다 정보 바를 따로 만들지 않습니다. 이 부품 하나를 다시 씁니다.",
              "프로필 상세에는 쓰지 않습니다. 미리보기 팝오버나 드로어를 씁니다.",
            ]}
            decision={{ href: "/design-system/decisions#patient-context", label: "관련 결정 보기" }}
          >
            <PatientContextBarExample />
          </PatternSection>

          <PatternSection
            id="queue-card"
            title="대기열 카드"
            summary="환자, 배지, 상태, 메뉴의 자리를 정해 둔 업무 대기열 카드입니다."
            use={[
              "오더와 업무 대기열의 행에 씁니다.",
              "첫 줄은 유형 배지와 환자 · 보호자, 둘째 줄은 오더 내용, 셋째 줄은 요청 시각과 담당자입니다.",
              "담당자가 없으면 `미지정`으로 표시합니다.",
            ]}
            avoid={[
              "일반적인 선택 카드가 필요하면 이 카드 대신 사이드 패널 카드를 씁니다.",
              "긴 오더 내용이 카드 폭을 넓히게 두지 않습니다. 길면 말줄임합니다.",
            ]}
          >
            <QueueCardExamples />
          </PatternSection>

          <PatternSection
            id="status-badge"
            title="상태 표시"
            summary="주문, 처리, 대기열의 업무 상태를 고정된 의미 색과 아이콘으로 보여 줍니다."
            use={[
              "지원하는 상태 이름을 보여 줄 때 씁니다.",
              "아이콘과 글자를 함께 써서 색을 구분하지 못해도 상태를 알 수 있게 합니다.",
              "아이콘 없는 모양은 열 이름이 상태임을 이미 알려 주는 아주 밀도 높은 표에서만 씁니다.",
            ]}
            avoid={[
              "새 상태 색을 만들지 않습니다.",
              "기능 고유의 상태 체계는 공통 규칙이 정해질 때까지 기능 안에 둡니다.",
              "목록에 없는 이름은 중립 색으로 표시됩니다. 새 상태를 만들어도 된다는 뜻이 아닙니다.",
            ]}
          >
            <div className="flex flex-col gap-2">
              <span className={captionClassName}>지원하는 상태 이름</span>
              <div className="flex flex-wrap items-center gap-2">
                {statusLabels.map((label) => (
                  <EmrStatusBadge key={label} label={label} />
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className={captionClassName}>아이콘 없는 모양</span>
              <div className="flex flex-wrap items-center gap-2">
                {statusLabels.map((label) => (
                  <EmrStatusBadge key={label} label={label} marker="none" />
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className={captionClassName}>목록에 없는 이름</span>
              <div className="flex flex-wrap items-center gap-2">
                <EmrStatusBadge label="검토필요" />
              </div>
            </div>
          </PatternSection>

          <PatternSection
            id="table-patterns"
            title="표와 대기열 조합"
            summary="표와 대기열에서 반복되는 조합 여덟 가지입니다. 새 공용 부품을 만들지 않고 기존 부품을 조합합니다."
            use={[
              "표의 칸, 머리 칸, 툴바를 만들 때 아래 조합에서 먼저 고릅니다.",
              "위험한 행 동작은 메뉴에서 분리하고 실행 전에 확인을 받습니다.",
            ]}
            avoid={[
              "같은 역할의 조합을 화면마다 다르게 만들지 않습니다.",
              "행 선택 표시로 서버의 권한 검사를 대신하지 않습니다.",
            ]}
            decision={{ href: "/design-system/decisions#sort-filter", label: "정렬과 필터 결정 보기" }}
          >
            <TablePatternsExample />
            <UseAvoidTable rows={tablePatternRules} />
          </PatternSection>

          <PatternSection
            id="save-recovery"
            title="저장 실패 복구"
            summary="저장이 실패해도 입력한 내용을 지키고, 같은 폼에서 다시 시도하게 합니다."
            use={["메모, 기록처럼 사용자가 직접 입력한 내용을 저장하는 폼에 씁니다."]}
            avoid={[
              "저장 결과가 불확실하면 이 흐름을 쓰지 않습니다. 기능이 상태를 다시 확인해야 합니다.",
            ]}
          >
            <SaveRecoveryPreview />
            <ol className="flex flex-col">
              {saveRecoverySteps.map((item, index) => (
                <li
                  key={item.step}
                  className="grid gap-x-4 gap-y-1 border-t border-[var(--emr-border-subtle)] py-3 sm:grid-cols-[120px_minmax(0,1fr)]"
                >
                  <span className="emr-text-body font-medium text-foreground">
                    {index + 1}. {item.step}
                  </span>
                  <span className={bodyClassName}>{renderInlineCode(item.body)}</span>
                </li>
              ))}
            </ol>
          </PatternSection>

          <PatternSection
            id="feedback-choice"
            title="빈 상태와 알림 고르기"
            summary="빈 상태, 정보 박스, 인라인 알림은 쓰는 때가 다릅니다. 모양과 문구도 서로 달라야 합니다."
            use={[
              "항목이 없는 이유, 알아야 할 전제, 복구해야 할 실패를 구분해서 보여 줍니다.",
              "복구 동작은 영향을 받는 패널 가까이에 둡니다.",
            ]}
            avoid={["실패를 조용한 정보 박스로 숨기지 않습니다."]}
            decision={{ href: "/design-system/decisions#empty-states", label: "관련 결정 보기" }}
          >
            <FeedbackChoiceExamples />
            <UseAvoidTable rows={feedbackChoiceRules} />
          </PatternSection>
        </div>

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
