"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { StorybookTableQueuePatterns } from "@/components/emr/storybook-table-queue-patterns";
import {
  EmrTaskQueueCard,
  type EmrTaskQueueCardItem,
} from "@/components/emr/task-queue-card";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

// Synthetic demo records. None of these describe a real patient, guardian, or staff member.
const queueCardItems: Array<EmrTaskQueueCardItem & { id: string }> = [
  {
    id: "preview-request",
    actionAriaLabel: "콩이 업무 메뉴",
    eventActorName: "윤태오",
    eventKind: "request",
    eventTime: "10:20",
    guardianName: "한가연",
    patientName: "콩이",
    receptionType: "예약",
    secondLineBadgeLabel: "조제",
    secondLineText: "경구약 3종 · 5일분",
  },
  {
    id: "preview-re-request",
    actionAriaLabel: "코코 업무 메뉴",
    assigneeName: "최유나",
    eventActorName: "오지훈",
    eventKind: "reRequest",
    eventTime: "10:05",
    guardianName: "이지은",
    patientName: "코코",
    receptionType: "외래",
    secondLineBadgeLabel: "조제",
    secondLineText: "피부 연고 · 용량 확인",
  },
  {
    id: "preview-elapsed",
    actionAriaLabel: "하루 업무 메뉴",
    assigneeName: "최유나",
    eventActorName: "",
    eventText: "20분 경과",
    eventTime: "",
    guardianName: "정민재",
    patientName: "하루",
    receptionType: "외래",
    secondLineBadgeLabel: "검사",
    secondLineText: "혈청화학 10종",
  },
];

export function QueueCardPreview() {
  const [selectedId, setSelectedId] = useState(queueCardItems[0].id);

  return (
    <div className="flex w-[288px] max-w-full flex-col gap-1 rounded-[var(--emr-radius-panel)] bg-[var(--emr-surface-sidepanel)] p-3">
      {queueCardItems.map(({ id, ...item }) => (
        <EmrTaskQueueCard
          key={id}
          selected={selectedId === id}
          onSelect={() => setSelectedId(id)}
          item={item}
        />
      ))}
    </div>
  );
}

export function TablePatternPreview() {
  return <StorybookTableQueuePatterns pattern="action-cell" />;
}

type SavePhase = "idle" | "saving" | "error" | "retrying" | "saved";

export function SaveRecoveryPreview() {
  const memoId = useId();
  const pendingSave = useRef(false);
  const attempts = useRef(0);
  const [memo, setMemo] = useState("알약 복용이 어려워 가루약으로 요청");
  const [phase, setPhase] = useState<SavePhase>("idle");
  const pending = phase === "saving" || phase === "retrying";
  const hasError = phase === "error" || phase === "retrying";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Block repeated submits immediately, before React updates the button.
    if (pendingSave.current || !memo.trim() || phase === "saved") return;

    pendingSave.current = true;
    setPhase(hasError ? "retrying" : "saving");
    attempts.current += 1;
    const shouldFail = attempts.current % 2 === 1;

    await new Promise((resolve) => window.setTimeout(resolve, 700));
    setPhase(shouldFail ? "error" : "saved");
    pendingSave.current = false;
  }

  return (
    <form
      aria-label="보호자 메모 저장 예시"
      className="grid max-w-xl gap-3 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-card p-4"
      onSubmit={save}
    >
      <p className="emr-text-metadata text-[var(--emr-text-tertiary)]">
        합성 예시입니다. 첫 저장은 일부러 실패하고, 다시 시도하면 성공합니다.
      </p>
      <Field>
        <FieldLabel htmlFor={memoId}>보호자 메모</FieldLabel>
        <Input
          id={memoId}
          value={memo}
          required
          readOnly={pending}
          onChange={(event) => {
            setMemo(event.target.value);
            if (phase === "saved") setPhase("idle");
          }}
        />
      </Field>
      <span role="status" className="sr-only">
        {pending ? "메모를 저장하고 있습니다." : ""}
      </span>
      {hasError ? (
        <EmrInlineAlert
          severity="error"
          title="메모를 저장하지 못했습니다."
          action={
            <Button type="submit" size="sm" disabled={pending || !memo.trim()}>
              {pending ? "저장 중…" : "다시 시도"}
            </Button>
          }
        >
          입력한 내용은 그대로입니다.
        </EmrInlineAlert>
      ) : (
        <>
          <Button
            type="submit"
            className="justify-self-start"
            disabled={pending || !memo.trim() || phase === "saved"}
          >
            {pending ? "저장 중…" : "저장"}
          </Button>
          {phase === "saved" ? (
            <EmrInlineAlert severity="success" title="메모를 저장했습니다.">
              {memo}
            </EmrInlineAlert>
          ) : null}
        </>
      )}
    </form>
  );
}
