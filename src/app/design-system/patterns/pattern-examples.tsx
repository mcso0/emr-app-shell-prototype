"use client";

import { useState } from "react";

import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrMainContentHeader } from "@/components/emr/main-content-header";
import { EmrPatientContextBar } from "@/components/emr/patient-context-bar";
import {
  StorybookTableQueuePatterns,
  type StorybookTableQueuePattern,
} from "@/components/emr/storybook-table-queue-patterns";
import { EmrTaskQueueCard } from "@/components/emr/task-queue-card";
import { Button } from "@/components/clinical/button";
import { SegmentedControl } from "@/components/ui/segmented-control";

type ContextBarView = "clinical" | "billing" | "loading";

const contextBarViews: Array<{ value: ContextBarView; label: string }> = [
  { value: "clinical", label: "진료 화면" },
  { value: "billing", label: "수납 화면" },
  { value: "loading", label: "불러오는 중" },
];

// Synthetic demo records. None of these describe a real patient, guardian, or staff member.
export function PatientContextBarExample() {
  const [view, setView] = useState<ContextBarView>("clinical");
  const loading = view === "loading";

  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl
        aria-label="환자 정보 바 예시의 화면"
        variant="tabs"
        size="md"
        value={view}
        items={contextBarViews}
        onValueChange={setView}
      />
      <div className="overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)]">
        <EmrMainContentHeader heightMode="fixed">
          <EmrPatientContextBar
            identityOrder={view === "billing" ? "guardian-first" : "patient-first"}
            patientItems={[
              { label: "환자", value: "코코", loading },
              { label: "품종", value: "코리안 숏헤어", loading },
              { label: "성별", value: "중성화 암컷", loading },
              { label: "나이", value: "4세", loading },
            ]}
            guardianItems={[
              { label: "보호자", value: "이지은", loading },
              { label: "관계", value: "주 보호자", loading },
              { label: "연락처", value: "010-****-0202", loading },
            ]}
            vitalItems={[
              { label: "체중", value: "4.1kg", loading },
              { label: "체온", value: "39.4℃", tone: "warning", loading },
              { label: "심박", value: "168회/분", loading },
            ]}
            memoActions={[
              { label: "방문목적", summary: "피부 가려움 재진", loading },
              { label: "보호자메모", summary: "알약 복용이 어려움", loading },
              { label: "환자메모", summary: "낯선 사람을 경계함", loading },
              {
                label: "수납메모",
                locked: true,
                unavailableReason: "수납 담당자만 볼 수 있습니다.",
                loading,
              },
            ]}
          />
        </EmrMainContentHeader>
      </div>
    </div>
  );
}

const queueCards = [
  {
    id: "queue-request",
    caption: "요청",
    item: {
      actionAriaLabel: "콩이 업무 메뉴",
      eventActorName: "윤태오",
      eventKind: "request" as const,
      eventTime: "10:20",
      guardianName: "한가연",
      patientName: "콩이",
      receptionType: "예약",
      secondLineBadgeLabel: "조제",
      secondLineText: "경구약 3종 · 5일분",
    },
  },
  {
    id: "queue-re-request",
    caption: "재요청",
    item: {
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
    },
  },
  {
    id: "queue-cancel",
    caption: "취소",
    item: {
      actionAriaLabel: "모카 업무 메뉴",
      assigneeName: "최유나",
      eventActorName: "오지훈",
      eventKind: "cancel" as const,
      eventTime: "09:50",
      guardianName: "최하린",
      patientName: "모카",
      receptionType: "예약",
      secondLineBadgeLabel: "영상",
      secondLineText: "흉부 방사선",
    },
  },
  {
    id: "queue-elapsed",
    caption: "경과 시간",
    item: {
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
  },
];

export function QueueCardExamples() {
  const [selectedId, setSelectedId] = useState(queueCards[0].id);

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {queueCards.map((card) => (
        <li key={card.id} className="flex flex-col gap-2">
          <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">{card.caption}</span>
          <div className="w-[288px] max-w-full rounded-[var(--emr-radius-panel)] bg-[var(--emr-surface-sidepanel)] p-3">
            <EmrTaskQueueCard
              selected={selectedId === card.id}
              onSelect={() => setSelectedId(card.id)}
              item={card.item}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const tablePatterns: Array<{ value: StorybookTableQueuePattern; label: string }> = [
  { value: "status-cell", label: "상태 칸" },
  { value: "action-cell", label: "행 동작" },
  { value: "filter-toolbar", label: "필터" },
  { value: "empty-table", label: "빈 표" },
  { value: "sortable-filterable-header", label: "정렬 머리 칸" },
  { value: "row-selection", label: "행 선택" },
  { value: "density-selector", label: "밀도" },
  { value: "long-text-cell", label: "긴 글자" },
];

export function TablePatternsExample() {
  const [pattern, setPattern] = useState<StorybookTableQueuePattern>("status-cell");

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto overscroll-none">
        <SegmentedControl
          aria-label="표와 대기열 조합 예시"
          variant="tabs"
          size="md"
          value={pattern}
          items={tablePatterns}
          onValueChange={setPattern}
        />
      </div>
      <StorybookTableQueuePatterns key={pattern} pattern={pattern} />
    </div>
  );
}

export function FeedbackChoiceExamples() {
  const [retried, setRetried] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">빈 상태</span>
        <div className="rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]">
          <EmrEmptyState
            kind="no-data"
            surface="content"
            title="등록된 검사 결과가 없습니다"
            description="검사를 요청하면 결과가 여기에 표시됩니다."
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">정보 박스</span>
        <EmrInlineAlert severity="info" title="외부 검사 결과는 다음 날 오전에 들어옵니다.">
          결과가 들어오기 전에도 차트 작성은 계속할 수 있습니다.
        </EmrInlineAlert>
      </div>
      <div className="flex flex-col gap-2">
        <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">인라인 알림</span>
        {retried ? (
          <EmrInlineAlert severity="success" title="검사 결과를 다시 불러왔습니다." />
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
    </div>
  );
}
