import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { EmrTaskQueueCard } from "@/components/emr/task-queue-card";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { TokenColorValue } from "./docs/foundations/token-readouts";
import { Faq, FeatureSwitcher, PatternTabs, type FaqItem, type FeatureItem } from "./home-sections";
import { HomeShowcase } from "./home-showcase";
import { QueueCardPreview, SaveRecoveryPreview } from "./pattern-previews";
import { DesignSystemSiteFooter } from "./site-footer";
import { Reveal } from "./site-interactions";
import { designSystemRepositoryUrl, PillLink, PreviewCard, SectionHeader } from "./site-parts";
import styles from "./site.module.css";

export const metadata: Metadata = {
  title: "디자인 시스템",
  description:
    "동물병원 외래 업무를 위한 CLAiR EMR 디자인 시스템입니다. 제품에서 실제로 쓰는 부품과 업무 패턴을 보여 줍니다.",
};

const captionClassName = "emr-text-metadata font-mono";

const statusPreview = ["대기중", "조제중", "재요청", "완료"];

const statusSets = [
  { key: "neutral", label: "요청" },
  { key: "info", label: "진행중" },
  { key: "hold", label: "일시중지" },
  { key: "warning", label: "재요청" },
  { key: "success", label: "완료" },
  { key: "danger", label: "취소" },
];

const surfaceSteps = [
  "--emr-surface-app",
  "--emr-surface-workspace",
  "--emr-surface-sidepanel",
  "--emr-surface-muted",
  "--emr-surface-disabled",
];

const typeRoles = ["emr-text-metadata", "emr-text-dense", "emr-text-body", "emr-text-panel-title"];

const colorMarks = [
  "var(--primary)",
  "var(--brand)",
  "var(--emr-status-info-text)",
  "var(--emr-status-success-text)",
  "var(--emr-status-warning-text)",
  "var(--emr-status-danger-text)",
];

// Synthetic demo record. It does not describe a real patient, guardian, or staff member.
const queueCardItem = {
  actionAriaLabel: "코코 업무 메뉴",
  assigneeName: "최유나",
  eventActorName: "오지훈",
  eventKind: "reRequest" as const,
  eventTime: "10:05",
  guardianName: "이지은",
  patientName: "코코",
  receptionType: "외래",
  secondLineBadgeLabel: "조제",
  secondLineText: "피부 연고 · 용량 확인",
};

const miniTileClassName = cn(styles.panelCard, styles.miniTile);

const featureItems: FeatureItem[] = [
  {
    id: "components",
    label: "컴포넌트",
    text: "버튼, 입력, 상태 배지처럼 제품에서 실제로 쓰는 부품입니다.",
    href: "/design-system/components",
    linkLabel: "컴포넌트 보기",
    panel: (
      <div className="mx-auto grid w-full max-w-[384px] grid-cols-2 items-start gap-4">
        <div className="flex min-w-0 flex-col gap-4">
          <div className={miniTileClassName}>
            <Button>저장</Button>
            <Button variant="outline">취소</Button>
            <Button variant="destructive">삭제</Button>
          </div>
          <div className={miniTileClassName}>
            <div className="flex flex-wrap gap-2">
              {statusPreview.map((label) => (
                <EmrStatusBadge key={label} label={label} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className={miniTileClassName}>
            <Field>
              <FieldLabel htmlFor="home-feature-patient">환자 이름</FieldLabel>
              <Input id="home-feature-patient" placeholder="예: 콩이" />
            </Field>
            <Field>
              <FieldLabel htmlFor="home-feature-guardian">보호자</FieldLabel>
              <Input id="home-feature-guardian" placeholder="예: 한가연" />
            </Field>
          </div>
          <div className={miniTileClassName}>
            <EmrInlineAlert severity="success" title="메모를 저장했습니다." />
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "patterns",
    label: "패턴",
    text: "대기열, 환자 정보 바, 저장 실패 복구처럼 업무에서 반복되는 조합입니다.",
    href: "/design-system/patterns",
    linkLabel: "패턴 보기",
    panel: (
      <div className={cn(styles.panelCard, "mx-auto w-full max-w-[384px] items-center gap-5 py-7")}>
        <h3 className={cn(styles.showcaseCardTitle, "self-stretch px-7")}>조제 대기</h3>
        <QueueCardPreview />
      </div>
    ),
  },
  {
    id: "docs",
    label: "문서",
    text: "색, 글자, 밀도의 규칙과 결정 기록을 읽을 수 있습니다.",
    href: "/design-system/docs",
    linkLabel: "문서 읽기",
    panel: (
      <div className={cn(styles.panelCard, "mx-auto w-full max-w-[440px] gap-5 p-7")}>
        <h3 className={styles.detailTitle}>대기열 카드</h3>
        <div className="rounded-[var(--ds-radius-xl)] bg-[var(--emr-surface-sidepanel)] p-3">
          <EmrTaskQueueCard
            selected
            item={{ ...queueCardItem, actionAriaLabel: "코코 문서 예시 메뉴" }}
          />
        </div>
        <div>
          <p className={styles.detailHeading}>이럴 때 씁니다</p>
          <ul className={styles.detailList}>
            <li>오더와 업무 대기열의 행에 씁니다.</li>
            <li>담당자가 없으면 미지정으로 표시합니다.</li>
          </ul>
        </div>
      </div>
    ),
  },
];

const faqItems: FaqItem[] = [
  {
    id: "product",
    question: "어떤 제품의 디자인 시스템입니까?",
    answer:
      "동물병원 외래 업무를 다루는 CLAiR EMR 프로토타입의 디자인 시스템입니다. 접수, 차트, 조제와 처치, 검사, 수납 화면이 같은 부품과 규칙을 씁니다.",
  },
  {
    id: "data",
    question: "화면의 환자 정보는 실제 정보입니까?",
    answer:
      "아닙니다. 환자, 보호자, 직원, 진료 정보는 모두 합성 데이터입니다. 화면의 동작은 이 브라우저 안에서만 유지되고 저장하지 않습니다.",
  },
  {
    id: "same-parts",
    question: "여기 보이는 부품은 제품의 부품과 같습니까?",
    answer:
      "네. 미리보기는 제품 코드의 공용 부품을 그대로 불러와 보여 줍니다. 이 사이트를 위해 따로 그린 그림이 아닙니다.",
  },
  {
    id: "accessibility",
    question: "접근성 기준을 통과했습니까?",
    answer: (
      <>
        아직 통과를 선언하지 않습니다. Storybook 예시 705개의 첫 상태를 axe-core로 검사했고,
        629개에서 한 가지 이상의 지적이 나왔습니다. 자세한 내용은{" "}
        <Link href="/design-system/docs/decisions" className={styles.inlineLink}>
          결정 기록
        </Link>
        에 있습니다.
      </>
    ),
  },
  {
    id: "code",
    question: "코드는 어디에서 볼 수 있습니까?",
    answer: (
      <>
        <a href={designSystemRepositoryUrl} target="_blank" rel="noreferrer" className={styles.inlineLink}>
          GitHub 저장소
        </a>
        에 공개되어 있습니다.
      </>
    ),
  },
];

export default function DesignSystemHomePage() {
  return (
    <main className={styles.page}>
      <section aria-labelledby="hero-title" className={styles.hero}>
        <div className={styles.heroIntro}>
          <span className={styles.heroLabel}>CLAiR EMR Design System</span>
          <h1 id="hero-title" className={cn(styles.heroTitle, styles.heroTitleSweep)}>
            진료 흐름을 끊지 않는
            <br />
            디자인 시스템
          </h1>
          <p className={styles.heroLead}>
            동물병원 외래 업무를 위한 부품과 규칙입니다.
            <br />
            아래 화면은 모두 제품의 실제 부품입니다.
          </p>
          <div className={styles.heroActions}>
            <PillLink href="/design-system/components" size="large">
              컴포넌트 보기
            </PillLink>
            <PillLink href="/design-system/docs" variant="secondary" size="large">
              문서 읽기
            </PillLink>
          </div>
        </div>
        <HomeShowcase />
      </section>

      <div className={styles.sections}>
        <div className={styles.sectionBox}>
          <FeatureSwitcher
            eyebrow="구성"
            titleId="features-title"
            title={
              <>
                화면을 만드는
                <br />
                세 가지 재료
              </>
            }
            items={featureItems}
          />
        </div>

        <div className={styles.sectionBox}>
          <section aria-labelledby="components-title" className={styles.section}>
            <SectionHeader
              id="components-title"
              eyebrow="컴포넌트"
              title={
                <>
                  조용하고 정확하게.
                  <br />
                  오래 봐도 지치지 않게.
                </>
              }
            />
            <Reveal className={styles.revealCards}>
              <div className={styles.cardGrid}>
                <PreviewCard name="버튼" href="/design-system/components#button">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button>저장</Button>
                    <Button variant="outline">취소</Button>
                    <Button variant="secondary">보조</Button>
                    <Button variant="destructive">삭제</Button>
                  </div>
                </PreviewCard>
                <PreviewCard name="상태 배지" href="/design-system/components#status-badge">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {statusPreview.map((label) => (
                      <EmrStatusBadge key={label} label={label} />
                    ))}
                  </div>
                </PreviewCard>
                <PreviewCard name="대기열 카드" href="/design-system/components#queue-card">
                  <div className="w-[264px] max-w-full rounded-[var(--ds-radius-xl)] bg-[var(--emr-surface-sidepanel)] p-3">
                    <EmrTaskQueueCard selected={false} item={queueCardItem} />
                  </div>
                </PreviewCard>
                <PreviewCard name="인라인 알림" href="/design-system/components#inline-alert">
                  <div className="w-full px-3">
                    <EmrInlineAlert severity="info" title="외부 검사 결과는 다음 날 오전에 들어옵니다." />
                  </div>
                </PreviewCard>
                <PreviewCard name="빈 상태" href="/design-system/components#empty-state">
                  <EmrEmptyState
                    kind="no-search-results"
                    surface="content"
                    size="sm"
                    title="검색 결과가 없습니다"
                    reserveActionSpace={false}
                  />
                </PreviewCard>
                <PreviewCard name="저장 실패 복구" href="/design-system/patterns#save-recovery">
                  <div className="w-full px-3">
                    <SaveRecoveryPreview framed={false} />
                  </div>
                </PreviewCard>
              </div>
              <div className={styles.action}>
                <PillLink href="/design-system/components" size="large">
                  모든 컴포넌트 보기
                </PillLink>
              </div>
            </Reveal>
          </section>
        </div>

        <div className={styles.sectionBox}>
          <section aria-labelledby="patterns-title" className={styles.section}>
            <SectionHeader
              id="patterns-title"
              eyebrow="패턴"
              title={
                <>
                  화면마다 새로 만들지 않고
                  <br />
                  같은 조합을 다시 씁니다.
                </>
              }
            />
            <PatternTabs />
            <div className={styles.action}>
              <PillLink href="/design-system/patterns" size="large">
                모든 패턴 보기
              </PillLink>
            </div>
          </section>
        </div>

        <div className={styles.sectionBox}>
          <section aria-labelledby="foundations-title" className={cn(styles.split, styles.splitEven)}>
            <div className={styles.splitText}>
              <p className={styles.eyebrow}>기초</p>
              <h2 id="foundations-title" className={styles.sectionTitle}>
                명령은 잉크로,
                <br />
                의미는 색으로.
              </h2>
              <p className={styles.sectionLead}>색, 글자, 밀도, 모양의 규칙을 토큰으로 정리했습니다.</p>
              <ul aria-hidden="true" className={styles.markList}>
                {colorMarks.map((color) => (
                  <li key={color}>
                    <span className={styles.mark} style={{ backgroundColor: color }} />
                  </li>
                ))}
              </ul>
              <PillLink href="/design-system/docs/foundations" size="medium" className={styles.splitAction}>
                기초 문서 보기
              </PillLink>
            </div>
            <div className="min-w-0">
              <div className={cn(styles.panelCard, styles.tallCard)}>
                <div className="grid grid-cols-2 gap-5">
                  <div className={cn(styles.tile, "flex min-h-[148px] flex-col justify-between bg-primary p-5 text-primary-foreground")}>
                    <Button variant="outline" className="self-start">
                      저장
                    </Button>
                    <div className="flex flex-col gap-0.5">
                      <span className={captionClassName}>primary</span>
                      <TokenColorValue name="--primary" tone="inverse" />
                    </div>
                  </div>
                  <div className={cn(styles.tile, "flex min-h-[148px] flex-col justify-between bg-brand p-5 text-brand-foreground")}>
                    <Image src="/clair-logo-mark.svg" alt="" width={24} height={30} />
                    <div className="flex flex-col gap-0.5">
                      <span className={captionClassName}>brand</span>
                      <TokenColorValue name="--brand" tone="inverse" />
                    </div>
                  </div>
                </div>
                <div className={cn(styles.tile, "flex flex-col border border-[var(--emr-border-default)]")}>
                  {surfaceSteps.map((token) => (
                    <div
                      key={token}
                      className="flex h-9 items-center justify-between gap-3 border-b border-[var(--emr-border-subtle)] px-5 last:border-b-0"
                      style={{ backgroundColor: `var(${token})` }}
                    >
                      <span className={cn(captionClassName, "text-[var(--emr-text-secondary)]")}>
                        {token.replace("--emr-", "")}
                      </span>
                      <TokenColorValue name={token} />
                    </div>
                  ))}
                </div>
                <div className={cn(styles.tile, styles.tileMuted, "flex flex-col gap-4")}>
                  <p className="text-[40px] font-bold leading-[1.15] tracking-[-0.03em] text-foreground">
                    Aa 가나다 123
                  </p>
                  <ul className="flex flex-col gap-1">
                    {typeRoles.map((role) => (
                      <li key={role} className="flex items-baseline justify-between gap-4">
                        <span className={cn(role, "truncate text-foreground")}>콩이 · 말티즈 · 7세</span>
                        <span className={cn(captionClassName, "shrink-0 text-[var(--emr-text-tertiary)]")}>
                          {role.replace("emr-text-", "")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-col gap-3">
                  {statusSets.map((set) => (
                    <div key={set.key} className="flex items-center justify-between gap-4">
                      <EmrStatusBadge label={set.label} />
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        {(["bg", "border", "text"] as const).map((part) => (
                          <span
                            key={part}
                            className="h-6 w-12 rounded-[var(--ds-radius-md)] border border-[var(--emr-border-default)]"
                            style={{ backgroundColor: `var(--emr-status-${set.key}-${part})` }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className={styles.sectionBox}>
          <section aria-labelledby="process-title" className={styles.section}>
            <SectionHeader
              id="process-title"
              align="start"
              eyebrow="만든 과정"
              title={
                <>
                  업무 화면에서 찾고,
                  <br />
                  기록으로 남깁니다.
                </>
              }
            />
            <Reveal className={styles.revealSteps}>
              <div className={styles.steps}>
                <article className="min-w-0">
                  <div className={styles.stepTile}>
                    <div className="w-[264px] max-w-full">
                      <EmrTaskQueueCard
                        selected
                        item={{ ...queueCardItem, eventKind: "request", actionAriaLabel: "코코 업무 예시 메뉴" }}
                      />
                    </div>
                  </div>
                  <h3 className={styles.stepTitle}>1. 업무 화면에서 규칙을 찾습니다</h3>
                  <p className={styles.stepText}>같은 요소가 화면마다 다르게 보이는 곳을 찾습니다.</p>
                </article>
                <article className="min-w-0">
                  <div className={styles.stepTile}>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button size="sm">조제 시작</Button>
                      <EmrStatusBadge label="조제중" />
                      <EmrStatusBadge label="완료" />
                      <Button size="sm" variant="outline">
                        다시 시도
                      </Button>
                    </div>
                  </div>
                  <h3 className={styles.stepTitle}>2. 공용 부품으로 옮깁니다</h3>
                  <p className={styles.stepText}>찾은 규칙을 공용 부품과 토큰으로 옮깁니다.</p>
                </article>
                <article className="min-w-0">
                  <div className={styles.stepTile}>
                    <div className="flex items-center justify-center gap-10">
                      <div className="flex flex-col items-center gap-1">
                        <span className={styles.closingTitle}>114</span>
                        <span className="emr-text-body text-[var(--emr-text-secondary)]">작업 기록</span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <span className={styles.closingTitle}>160</span>
                        <span className="emr-text-body text-[var(--emr-text-secondary)]">스토리 파일</span>
                      </div>
                    </div>
                  </div>
                  <h3 className={styles.stepTitle}>3. 기록하고 검사합니다</h3>
                  <p className={styles.stepText}>결정은 작업 기록으로 남기고 스토리로 상태를 확인합니다.</p>
                </article>
              </div>
            </Reveal>
            <div className={styles.action}>
              <PillLink href="/design-system/docs/decisions" size="large">
                결정 기록 보기
              </PillLink>
            </div>
          </section>
        </div>

        <div className={styles.sectionBox}>
          <section aria-labelledby="faq-title" className={styles.faq}>
            <h2 id="faq-title" className={styles.faqTitle}>
              자주 묻는 질문
            </h2>
            <Faq items={faqItems} />
          </section>
        </div>

        <div className={styles.sectionBox}>
          <section aria-labelledby="closing-title" className={styles.closing}>
            <h2 id="closing-title" className={styles.closingTitle}>
              CLAiR Design System
            </h2>
            <p className={styles.closingLead}>부품은 눌러 보고, 규칙은 읽어 볼 수 있습니다.</p>
            <div className={styles.closingGrid}>
              <div className={cn(styles.panelCard, styles.closingCard)}>
                <h3 className={styles.closingCardTitle}>눌러 보기</h3>
                <p className={styles.closingCardText}>컴포넌트와 패턴을 직접 조작해 볼 수 있습니다.</p>
                <PillLink href="/design-system/components" size="medium" className="self-start">
                  컴포넌트 보기
                </PillLink>
              </div>
              <div className={cn(styles.panelCard, styles.closingCard)}>
                <h3 className={styles.closingCardTitle}>읽어 보기</h3>
                <p className={styles.closingCardText}>규칙과 결정 기록을 문서로 읽을 수 있습니다.</p>
                <PillLink href="/design-system/docs" variant="secondary" size="medium" className="self-start">
                  문서 읽기
                </PillLink>
              </div>
            </div>
          </section>
        </div>
      </div>

      <DesignSystemSiteFooter />
    </main>
  );
}
