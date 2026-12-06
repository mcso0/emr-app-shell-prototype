"use client";

import type { ReactNode } from "react";

import { Skeleton } from "@/components/clinical/skeleton";
import { cn } from "@/lib/utils";

/**
 * Chart page loading frame, shown by the page loading boundary before the chart
 * content mounts and while its required reads are pending. Synthetic and
 * presentation-only: no reads, no editors, no loaded patient data. Uses fixed
 * shared `Skeleton` blocks because a page-sized frame must paint without measuring.
 */
function Piece({ className, width }: { className?: string; width: number }) {
  return <Skeleton className={cn("h-4 shrink-0", className)} style={{ width }} />;
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex min-h-0 min-w-0 flex-col rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-0)]", className)}>{children}</div>;
}

const orderColumnWidths = [36, 48, 140, 40, 120, 36, 20, 40, 20, 44, 28, 36, 56, 28];

function ChartLoadingFrame() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-4 border-b border-[var(--emr-border-default)] px-4">
        <Skeleton className="size-6 rounded-full" />
        <Piece width={170} />
        <Skeleton className="size-6 rounded-full" />
        <Piece width={190} />
        {[72, 76, 56, 76, 84].map((width, index) => <Piece key={index} width={width} />)}
        <div className="ml-auto flex items-center gap-2">
          {[72, 84, 84].map((width, index) => <Piece key={index} className="h-7" width={width} />)}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pb-2">
        <div className="flex h-12 shrink-0 items-center gap-3">
          <Piece className="h-5" width={110} />
          <Piece width={36} />
          <div className="ml-auto flex items-center gap-2">
            <Piece width={130} />
            <Piece className="h-8" width={72} />
            <Piece className="h-8" width={120} />
          </div>
        </div>
        <div className="grid min-h-0 flex-[45] gap-2 [grid-template-columns:minmax(0,3fr)_minmax(0,3fr)_minmax(0,2fr)]">
          <Panel className="gap-4 p-3">
            <Piece className="h-5" width={110} />
            <Skeleton className="h-9 w-full" />
            {[320, 380, 300, 420].map((width, index) => (
              <div key={index} className="flex flex-col gap-2">
                <Piece width={150} />
                <Piece width={width} />
              </div>
            ))}
          </Panel>
          <Panel className="gap-4 p-3">
            <Piece className="h-5" width={90} />
            <Skeleton className="h-8 w-full" />
            <div className="flex gap-6">{[56, 48, 40, 32, 32, 40].map((width, index) => <Piece key={index} width={width} />)}</div>
          </Panel>
          <Panel className="gap-4 p-3">
            <Piece className="h-5" width={60} />
            <Skeleton className="h-8 w-full" />
            {[200, 240, 180].map((width, index) => <Piece key={index} width={width} />)}
          </Panel>
        </div>
        <Panel className="flex-[55]">
          <div className="flex flex-col gap-3 p-3">
            <Piece className="h-5" width={80} />
            <div className="flex items-center gap-2">
              {[52, 52, 52, 52, 72, 52, 52, 52, 52].map((width, index) => <Piece key={index} className="h-7" width={width} />)}
              <div className="ml-auto flex items-center gap-2">
                {[64, 64, 84, 96].map((width, index) => <Piece key={index} className="h-8" width={width} />)}
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {Array.from({ length: 5 }, (_, row) => (
              <div key={row} className="flex h-10 items-center gap-8 border-t border-[var(--emr-border-default)] px-4">
                {orderColumnWidths.map((width, index) => <Piece key={index} width={width} />)}
              </div>
            ))}
          </div>
          <div className="flex h-12 shrink-0 items-center gap-3 border-t border-[var(--emr-border-default)] px-3">
            <Piece width={220} />
            <div className="ml-auto flex items-center gap-3">
              <Piece className="h-5" width={140} />
              <Piece className="h-8" width={72} />
              <Piece className="h-8" width={96} />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function ChartPageLoading() {
  return <div className="h-full min-h-0" aria-hidden="true" data-testid="chart-page-loading"><ChartLoadingFrame /></div>;
}
