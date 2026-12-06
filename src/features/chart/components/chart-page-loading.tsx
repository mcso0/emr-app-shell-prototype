"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

import { Skeleton } from "@/components/clinical/skeleton";
import { EmrContentLoadingState } from "@/components/emr/empty-state";
import { EmrMeasuredLoading } from "@/components/emr/measured-loading";
import { cn } from "@/lib/utils";

/**
 * Chart page loading frame. Everything here is synthetic and presentation-only:
 * no reads, no editors, no loaded patient data.
 *
 * Two drawing modes share one frame so their cost can be compared:
 * - "blocks": plain shared `Skeleton` blocks with fixed sizes (no measuring).
 * - "measured": synthetic text measured by `EmrMeasuredLoading` (Skullet).
 */
type ChartLoadingMode = "blocks" | "measured" | "spinner";

const ModeContext = createContext<ChartLoadingMode>("blocks");

/** A piece of text: a fixed block in "blocks" mode, synthetic text in "measured" mode. */
function Piece({ children, className, width }: { children: ReactNode; className?: string; width: number }) {
  const mode = useContext(ModeContext);
  if (mode === "measured") return <span className={cn("truncate text-sm", className)}>{children}</span>;
  return <Skeleton className={cn("h-4 shrink-0", className)} style={{ width }} />;
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex min-h-0 min-w-0 flex-col rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-0)]", className)}>{children}</div>;
}

const orderColumns = [
  { text: "분류", width: 36 }, { text: "확정 여부", width: 48 }, { text: "가상 오더 이름", width: 140 },
  { text: "업무 상태", width: 40 }, { text: "가상 청구서명", width: 120 }, { text: "청구", width: 36 },
  { text: "1", width: 20 }, { text: "Once", width: 40 }, { text: "1", width: 20 }, { text: "head", width: 44 },
  { text: "16", width: 28 }, { text: "mg", width: 36 }, { text: "계산 불가", width: 56 }, { text: "0", width: 28 },
];

function ChartLoadingFrame() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-4 border-b border-[var(--emr-border-default)] px-4">
        <Skeleton className="size-6 rounded-full" />
        <Piece width={170}>가상 환자 · 가상 품종 · 중성화 · 3세</Piece>
        <Skeleton className="size-6 rounded-full" />
        <Piece width={190}>가상 보호자(주보호자) · 010-0000-0000</Piece>
        {[72, 76, 56, 76, 84].map((width, index) => <Piece key={index} width={width}>체중 0.0kg</Piece>)}
        <div className="ml-auto flex items-center gap-2">
          {[72, 84, 84].map((width, index) => <Piece key={index} className="h-7" width={width}>가상 메모</Piece>)}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pb-2">
        <div className="flex h-12 shrink-0 items-center gap-3">
          <Piece className="h-5" width={110}>차트 00.00.00</Piece>
          <Piece width={36}>초진</Piece>
          <div className="ml-auto flex items-center gap-2">
            <Piece width={130}>진료 시작 일시 00:00</Piece>
            <Piece className="h-8" width={72}>가상 담당</Piece>
            <Piece className="h-8" width={120}>차트 작성 완료</Piece>
          </div>
        </div>
        <div className="grid min-h-0 flex-[45] gap-2 [grid-template-columns:minmax(0,3fr)_minmax(0,3fr)_minmax(0,2fr)]">
          <Panel className="gap-4 p-3">
            <Piece className="h-5" width={110}>Subject/Object</Piece>
            <Skeleton className="h-9 w-full" />
            {[320, 380, 300, 420].map((width, index) => (
              <div key={index} className="flex flex-col gap-2">
                <Piece width={150}>가상 기록 항목 제목</Piece>
                <Piece width={width}>가상 기록 내용입니다. 실제 환자 정보가 아닙니다.</Piece>
              </div>
            ))}
          </Panel>
          <Panel className="gap-4 p-3">
            <Piece className="h-5" width={90}>Assessment</Piece>
            <Skeleton className="h-8 w-full" />
            <div className="flex gap-6">{[56, 48, 40, 32, 32, 40].map((width, index) => <Piece key={index} width={width}>진단명</Piece>)}</div>
          </Panel>
          <Panel className="gap-4 p-3">
            <Piece className="h-5" width={60}>History</Piece>
            <Skeleton className="h-8 w-full" />
            {[200, 240, 180].map((width, index) => <Piece key={index} width={width}>가상 과거 진단 이력</Piece>)}
          </Panel>
        </div>
        <Panel className="flex-[55]">
          <div className="flex flex-col gap-3 p-3">
            <Piece className="h-5" width={80}>Plan/Order</Piece>
            <div className="flex items-center gap-2">
              {[52, 52, 52, 52, 72, 52, 52, 52, 52].map((width, index) => <Piece key={index} className="h-7" width={width}>전체 0</Piece>)}
              <div className="ml-auto flex items-center gap-2">
                {[64, 64, 84, 96].map((width, index) => <Piece key={index} className="h-8" width={width}>상세 오더</Piece>)}
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {Array.from({ length: 5 }, (_, row) => (
              <div key={row} className="flex h-10 items-center gap-8 border-t border-[var(--emr-border-default)] px-4">
                {orderColumns.map((column, index) => <Piece key={index} width={column.width}>{column.text}</Piece>)}
              </div>
            ))}
          </div>
          <div className="flex h-12 shrink-0 items-center gap-3 border-t border-[var(--emr-border-default)] px-3">
            <Piece width={220}>미확정 오더 0 · 확정 오더 0</Piece>
            <div className="ml-auto flex items-center gap-3">
              <Piece className="h-5" width={140}>총 금액 000,000 원</Piece>
              <Piece className="h-8" width={72}>금액 상세</Piece>
              <Piece className="h-8" width={96}>전체 수납 청구</Piece>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

// Experiment switch for the speed comparison: `?skeletonMode=blocks|measured|spinner`
// (or localStorage `clair.debug.skeletonMode`). Remove once one mode is chosen.
function subscribe() { return () => {}; }
function readMode(): ChartLoadingMode {
  const value = new URLSearchParams(window.location.search).get("skeletonMode") ?? window.localStorage.getItem("clair.debug.skeletonMode");
  return value === "measured" || value === "spinner" ? value : "blocks";
}

export function ChartPageLoading() {
  const mode = useSyncExternalStore<ChartLoadingMode>(subscribe, readMode, () => "blocks");
  if (mode === "spinner") return <EmrContentLoadingState testId="page-loading-state" title="화면을 불러오는 중입니다" />;
  return (
    <ModeContext.Provider value={mode}>
      <div className="h-full min-h-0" data-chart-loading-mode={mode} aria-hidden="true">
        {mode === "measured"
          ? <EmrMeasuredLoading baseColor="var(--state-active)" className="h-full min-h-0 [&>*]:h-full" label="차트를 불러오는 중입니다"><ChartLoadingFrame /></EmrMeasuredLoading>
          : <ChartLoadingFrame />}
      </div>
    </ModeContext.Provider>
  );
}
