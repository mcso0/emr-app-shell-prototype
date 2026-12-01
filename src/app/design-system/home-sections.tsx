"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { CdsActionsMinusIcon, CdsActionsPlusIcon } from "@/components/cds-icons/actions-and-controls";
import { ChevronDownIcon } from "@/components/icons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

import { ClinicalWorkspaceDemo } from "./clinical-workspace-demo";
import {
  FeedbackChoiceExamples,
  PatientContextBarExample,
  QueueCardExamples,
  TablePatternsExample,
} from "./patterns/pattern-examples";
import { FitStage } from "./site-interactions";
import { PillLink } from "./site-parts";
import styles from "./site.module.css";

export type FeatureItem = {
  id: string;
  label: string;
  text: string;
  href: string;
  linkLabel: string;
  panel: ReactNode;
  /** Width the panel is laid out at. It is scaled to the stage as one piece. */
  panelWidth: number;
};

/**
 * Three entries on the left, one stage on the right. Opening an entry shows its one-line
 * description and swaps the stage to the matching live example.
 */
export function FeatureSwitcher({
  eyebrow,
  title,
  titleId,
  items,
}: {
  eyebrow: string;
  title: ReactNode;
  titleId: string;
  items: FeatureItem[];
}) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState(items[0]?.id);

  // The pill behind a closed entry is as wide as its label, so it can grow to the full row.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const triggers = Array.from(list.querySelectorAll<HTMLElement>("[data-feature-trigger]"));

    function measure() {
      for (const trigger of triggers) {
        const item = trigger.closest<HTMLElement>("[data-feature-item]");
        if (!item) continue;

        item.style.setProperty("--ds-label-width", `${trigger.offsetWidth}px`);
        item.dataset.measured = "true";
      }
    }

    measure();

    const observer = new ResizeObserver(measure);
    for (const trigger of triggers) observer.observe(trigger);

    return () => observer.disconnect();
  }, []);

  return (
    <section aria-labelledby={titleId} className={styles.split}>
      <div className="min-w-0">
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h2 id={titleId} className={styles.featureTitle}>
          {title}
        </h2>
        <div ref={listRef} className={styles.featureList}>
          {items.map((item) => {
            const open = item.id === activeId;
            const descriptionId = `${baseId}-${item.id}`;

            return (
              <div key={item.id} data-feature-item="" data-open={open} className={styles.featureItem}>
                <div aria-hidden="true" className={styles.featureFill} />
                <div className={styles.featureContent}>
                  <button
                    type="button"
                    data-feature-trigger=""
                    aria-expanded={open}
                    aria-controls={descriptionId}
                    className={styles.featureTrigger}
                    onClick={() => setActiveId(item.id)}
                  >
                    {open ? (
                      <CdsActionsMinusIcon aria-hidden="true" size={24} className={styles.featureTriggerIcon} />
                    ) : (
                      <CdsActionsPlusIcon aria-hidden="true" size={24} className={styles.featureTriggerIcon} />
                    )}
                    <span>{item.label}</span>
                  </button>
                  <div id={descriptionId} inert={!open} className={styles.featureCollapse}>
                    <div>
                      <div className={styles.featureBody}>
                        <p className={styles.featureText}>{item.text}</p>
                        <PillLink href={item.href} variant="text" className={styles.featureLink}>
                          {item.linkLabel}
                        </PillLink>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles.featureStage}>
        <div className={styles.featurePanels}>
          {items.map((item) => {
            const active = item.id === activeId;

            return (
              <div key={item.id} data-active={active} inert={!active} className={styles.featurePanel}>
                <FitStage width={item.panelWidth} maxScale={1.3}>
                  {item.panel}
                </FitStage>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const patternTabs = [
  { value: "workspace", label: "조제 화면", content: <ClinicalWorkspaceDemo /> },
  { value: "context-bar", label: "환자 정보 바", content: <PatientContextBarExample /> },
  { value: "queue-card", label: "대기열 카드", content: <QueueCardExamples /> },
  { value: "table", label: "표와 대기열", content: <TablePatternsExample /> },
  { value: "feedback", label: "빈 상태와 알림", content: <FeedbackChoiceExamples /> },
];

/** Pill tabs over one large stage. Each tab shows a working pattern built from shared components. */
export function PatternTabs() {
  return (
    <Tabs defaultValue={patternTabs[0].value} className={styles.tabs}>
      <TabsList aria-label="패턴 예시" className={styles.tabList}>
        {patternTabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className={styles.tab}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {patternTabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className={styles.tabPanel}>
          <div className={cn(styles.panelCard, styles.stageCard)}>
            <div>{tab.content}</div>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}

export type FaqItem = { id: string; question: string; answer: ReactNode };

/** Questions that open one at a time. The answer stays out of the way until it is asked for. */
export function Faq({ items }: { items: FaqItem[] }) {
  const baseId = useId();
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  return (
    <div className={styles.faqList}>
      {items.map((item) => {
        const open = item.id === openId;
        const triggerId = `${baseId}-${item.id}-trigger`;
        const panelId = `${baseId}-${item.id}-panel`;

        return (
          <div key={item.id} className={styles.faqItem}>
            <h3>
              <button
                type="button"
                id={triggerId}
                aria-expanded={open}
                aria-controls={panelId}
                className={styles.faqTrigger}
                onClick={() => setOpenId(open ? null : item.id)}
              >
                {item.question}
                <ChevronDownIcon aria-hidden="true" />
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              data-open={open}
              inert={!open}
              className={styles.faqPanel}
            >
              <div>
                <div className={styles.faqAnswer}>{item.answer}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
