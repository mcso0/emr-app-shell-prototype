"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import {
  EmrTableCellText,
  EmrTableHeaderCell,
} from "@/components/emr/table-primitives";
import { Button } from "@/components/clinical/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/clinical/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { DensityPreview } from "./docs/foundations/token-readouts";
import { QueueCardPreview, SaveRecoveryPreview } from "./pattern-previews";
import { ShowcaseStage } from "./site-interactions";
import styles from "./site.module.css";

const statusLabels = ["요청", "대기중", "진행중", "조제중", "일시중지", "재요청", "완료", "취소"];

function ShowcaseCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.showcaseCard}>
      <h3 className={styles.showcaseCardTitle}>{title}</h3>
      <div className={styles.showcaseCardBody}>{children}</div>
    </section>
  );
}

type VisitType = "reservation" | "walk-in";

const visitTypes: Array<{ value: VisitType; label: string }> = [
  { value: "reservation", label: "예약" },
  { value: "walk-in", label: "외래" },
];

function ReceptionCard() {
  const nameId = useId();
  const [name, setName] = useState("");
  const [visitType, setVisitType] = useState<VisitType>("reservation");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;

    toast.success(`${name.trim()} 접수를 등록했습니다.`);
    setName("");
    setVisitType("reservation");
  }

  return (
    <ShowcaseCard title="접수 등록">
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={nameId}>환자 이름</FieldLabel>
          <Input
            id={nameId}
            value={name}
            placeholder="예: 콩이"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="emr-text-body font-medium text-foreground">방문 유형</span>
          <SegmentedControl
            aria-label="방문 유형"
            variant="tabs"
            size="md"
            value={visitType}
            items={visitTypes}
            onValueChange={setVisitType}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setName("");
              setVisitType("reservation");
            }}
          >
            초기화
          </Button>
          <Button type="submit" disabled={!name.trim()}>
            접수 등록
          </Button>
        </div>
      </form>
    </ShowcaseCard>
  );
}

type OrderStatus = "대기중" | "조제중" | "완료";

const orderRows = [
  { id: "order-1", name: "경구 항생제", usage: "1일 2회" },
  { id: "order-2", name: "위장 보호제", usage: "1일 2회" },
  { id: "order-3", name: "복약 지도", usage: "보호자 설명" },
];

function OrderCard() {
  const [status, setStatus] = useState<OrderStatus>("대기중");

  function advance() {
    if (status === "대기중") {
      setStatus("조제중");
      toast.success("조제를 시작했습니다.");
      return;
    }

    if (status === "조제중") {
      setStatus("완료");
      toast.success("조제를 완료했습니다.");
      return;
    }

    setStatus("대기중");
  }

  return (
    <ShowcaseCard title="조제 지시">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <span className="emr-text-body text-[var(--emr-text-secondary)]">콩이 · 말티즈 · 7세</span>
          <EmrStatusBadge label={status} />
        </div>
        <div className="overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)]">
          <Table density="compact" layout="fill">
            <TableHeader>
              <TableRow>
                <EmrTableHeaderCell>지시 항목</EmrTableHeaderCell>
                <EmrTableHeaderCell>용법</EmrTableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orderRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <EmrTableCellText>{row.name}</EmrTableCellText>
                  </TableCell>
                  <TableCell>
                    <EmrTableCellText>{row.usage}</EmrTableCellText>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button variant={status === "완료" ? "outline" : "default"} onClick={advance}>
          {status === "대기중" ? "조제 시작" : status === "조제중" ? "조제 완료" : "처음으로"}
        </Button>
      </div>
    </ShowcaseCard>
  );
}

function AlertCard() {
  const [retried, setRetried] = useState(false);

  return (
    <ShowcaseCard title="알림과 복구">
      <div className="flex flex-col gap-3">
        {retried ? (
          <EmrInlineAlert
            severity="success"
            title="검사 결과를 다시 불러왔습니다."
            action={
              <Button size="sm" variant="outline" onClick={() => setRetried(false)}>
                처음으로
              </Button>
            }
          />
        ) : (
          <EmrInlineAlert
            severity="warning"
            title="검사 결과 일부를 불러오지 못했습니다."
            action={
              <Button size="sm" variant="outline" onClick={() => setRetried(true)}>
                다시 시도
              </Button>
            }
          >
            이미 불러온 결과는 그대로 볼 수 있습니다.
          </EmrInlineAlert>
        )}
      </div>
    </ShowcaseCard>
  );
}

/**
 * Live card collage for the home hero: three columns of 360px cards. Every card uses the
 * shared product components.
 */
export function HomeShowcase() {
  return (
    <ShowcaseStage>
      <div className={styles.showcaseGrid}>
        <div className={styles.showcaseColumn}>
          <ReceptionCard />
          <AlertCard />
          <ShowcaseCard title="상태">
            <div className="flex flex-wrap items-center gap-2">
              {statusLabels.map((label) => (
                <EmrStatusBadge key={label} label={label} />
              ))}
            </div>
          </ShowcaseCard>
        </div>
        <div className={styles.showcaseColumn}>
          <ShowcaseCard title="조제 대기">
            <QueueCardPreview />
          </ShowcaseCard>
          <ShowcaseCard title="표 밀도">
            <DensityPreview minWidth={0} />
          </ShowcaseCard>
        </div>
        <div className={styles.showcaseColumn}>
          <OrderCard />
          <ShowcaseCard title="저장 실패 복구">
            <SaveRecoveryPreview framed={false} />
          </ShowcaseCard>
        </div>
      </div>
    </ShowcaseStage>
  );
}
