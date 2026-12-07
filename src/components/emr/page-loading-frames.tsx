"use client";

import type { ReactNode } from "react";

import { Skeleton } from "@/components/clinical/skeleton";
import { cn } from "@/lib/utils";

/**
 * Page loading frames, shown by the page loading boundary before module content mounts
 * and while its required reads are pending. Synthetic and presentation-only: no reads,
 * no editors, no loaded data. They use fixed shared `Skeleton` blocks because a
 * page-sized frame must paint without measuring. Keep shared shapes (document header,
 * table workspace header, table rows) identical across modules.
 */
export function LoadingPiece({ className, width }: { className?: string; width: number }) {
  return <Skeleton className={cn("h-4 shrink-0", className)} style={{ width }} />;
}

export function LoadingPanel({ children, className }: { children?: ReactNode; className?: string }) {
  return <div className={cn("flex min-h-0 min-w-0 flex-col rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-0)]", className)}>{children}</div>;
}

export function PageLoadingRoot({ children, testId }: { children: ReactNode; testId: string }) {
  return <div className="h-full min-h-0 min-w-0 overflow-hidden" aria-hidden="true" data-testid={testId}>{children}</div>;
}

export function LoadingPieces({ className, widths }: { className?: string; widths: readonly number[] }) {
  return <>{widths.map((width, index) => <LoadingPiece key={index} className={className} width={width} />)}</>;
}

/** Table header plus rows, shared by every table-shaped frame. */
export function LoadingTable({ columns, rows = 6, rowClassName }: { columns: readonly number[]; rows?: number; rowClassName?: string }) {
  return (
    <div className="min-h-0 min-w-0 overflow-hidden">
      <div className="flex h-9 items-center gap-8 bg-[var(--emr-surface-muted)] px-4">
        <LoadingPieces className="h-3" widths={columns.map((width) => Math.round(width * 0.6))} />
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className={cn("flex h-10 items-center gap-8 border-b border-[var(--emr-border-default)] px-4", rowClassName)}>
          <LoadingPieces widths={columns} />
        </div>
      ))}
    </div>
  );
}

/** Patient/guardian context bar that document modules (lab, imaging, dispensing, billing) show above the document. */
function DocumentContextBar() {
  return (
    <div className="flex h-14 shrink-0 items-center gap-4 border-b border-[var(--emr-border-default)] px-4">
      <Skeleton className="size-6 rounded-full" />
      <LoadingPiece width={200} />
      <Skeleton className="size-6 rounded-full" />
      <LoadingPiece width={190} />
      <LoadingPieces widths={[72, 76, 56, 76, 84]} />
      <div className="ml-auto flex items-center gap-2">
        <LoadingPieces className="h-7" widths={[72, 84, 84]} />
      </div>
    </div>
  );
}

function DocumentHistoryColumn() {
  return (
    <div className="flex w-[280px] shrink-0 flex-col gap-4 border-r border-[var(--emr-border-default)] bg-[var(--emr-surface-content-panel)] p-4 @max-[1160px]/document-loading:hidden">
      <div className="flex items-center gap-2">
        <LoadingPiece width={96} />
        <div className="ml-auto flex items-center gap-2"><LoadingPieces className="size-5" widths={[20, 20, 20, 20]} /></div>
      </div>
      <LoadingPiece width={80} />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}

function DocumentRightColumn() {
  return (
    <div className="flex w-[280px] shrink-0 flex-col gap-4 border-l border-[var(--emr-border-default)] p-4 @max-[1440px]/document-loading:hidden">
      <div className="flex items-center gap-2">
        <LoadingPiece className="h-5" width={72} />
        <Skeleton className="ml-auto size-5" />
      </div>
      <Skeleton className="h-24 w-full" />
      <LoadingPiece width={120} />
      <Skeleton className="h-20 w-full" />
      {[140, 180, 160].map((width, index) => <LoadingPiece key={index} width={width} />)}
    </div>
  );
}

const documentTableColumns = [96, 160, 48, 180, 56, 64];

/** The work document itself (title row, summary card, a table section and a notes section). */
export function DocumentBodyLoadingFrame({ className = "px-4" }: { className?: string }) {
  return (
    <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden pb-4", className)}>
      <div className="flex h-12 shrink-0 items-center gap-3">
        <Skeleton className="size-6 rounded-full" />
        <LoadingPiece className="h-5" width={150} />
        <div className="ml-auto flex items-center gap-2">
          <LoadingPiece width={100} />
          <LoadingPieces className="h-7" widths={[80, 72, 96, 96]} />
        </div>
      </div>
      <LoadingPanel className="h-[76px] shrink-0 flex-row items-center gap-6 px-4">
        {[96, 120, 72, 88, 96].map((width, index) => (
          <div key={index} className="flex min-w-0 flex-1 flex-col gap-2">
            <LoadingPiece className="h-3" width={56} />
            <LoadingPiece width={width} />
          </div>
        ))}
      </LoadingPanel>
      <LoadingPanel className="shrink-0 gap-3 p-4">
        <div className="flex items-center gap-3">
          <LoadingPiece className="h-5" width={120} />
          <div className="ml-auto flex items-center gap-2"><LoadingPieces className="h-7" widths={[88, 72, 28]} /></div>
        </div>
        <LoadingTable columns={documentTableColumns} rows={4} />
      </LoadingPanel>
      <LoadingPanel className="min-h-[160px] flex-1 gap-3 p-4">
        <LoadingPiece className="h-5" width={110} />
        <Skeleton className="h-24 w-full" />
      </LoadingPanel>
    </div>
  );
}

/**
 * Work document frame: context bar, optional history column, the document
 * (title row, summary card, a table section and a notes section), optional right panel.
 */
export function DocumentPageLoadingFrame({ history = false, rightPanel = false }: { history?: boolean; rightPanel?: boolean }) {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <DocumentContextBar />
      {/* Side columns drop at the widths where the document layout turns them into overlays. */}
      <div className="@container/document-loading flex min-h-0 flex-1">
        {history ? <DocumentHistoryColumn /> : null}
        <DocumentBodyLoadingFrame />
        {rightPanel ? <DocumentRightColumn /> : null}
      </div>
    </div>
  );
}

/** Same shape as `EmrTableWorkspaceHeader`: title with count, search, table controls. */
function TableWorkspaceHeaderFrame() {
  return (
    <div className="flex min-h-[108px] shrink-0 flex-col gap-3 px-12 py-4">
      <div className="flex h-8 items-center gap-3">
        <LoadingPiece className="h-6" width={96} />
        <LoadingPiece className="h-7" width={28} />
      </div>
      <div className="flex items-center gap-6">
        <LoadingPiece className="h-8" width={320} />
        <div className="ml-auto flex items-center gap-3"><LoadingPieces className="h-8" widths={[64, 80, 80, 120]} /></div>
      </div>
    </div>
  );
}

const listTableColumns = [16, 72, 96, 96, 72, 104, 120, 64, 104, 48, 104];

/** Table workspace frame (customer lists, hospital admin catalogs and tables). */
export function ListPageLoadingFrame() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col pt-11">
      <TableWorkspaceHeaderFrame />
      <div className="min-h-0 flex-1 overflow-hidden"><LoadingTable columns={listTableColumns} rows={10} /></div>
      <div className="flex h-14 shrink-0 items-center gap-3 px-12">
        <LoadingPiece width={56} />
        <div className="ml-auto flex items-center gap-2"><LoadingPiece width={64} /><LoadingPieces className="h-8" widths={[56, 56]} /></div>
      </div>
    </div>
  );
}

/** Centered settings form frame (hospital admin settings). */
export function FormPageLoadingFrame() {
  return (
    <div className="flex h-full min-h-0 min-w-0 justify-center overflow-hidden px-12 pt-16">
      <div className="flex w-full max-w-[720px] flex-col gap-4">
        <LoadingPiece className="h-7" width={180} />
        <LoadingPiece width={320} />
        <LoadingPiece className="mt-8 h-5" width={80} />
        <LoadingPanel className="px-6">
          {[200, 240, 160, 260].map((width, index) => (
            <div key={index} className="flex h-[85px] items-center gap-4 border-b border-[var(--emr-border-default)] last:border-b-0">
              <div className="flex flex-col gap-2">
                <LoadingPiece width={80} />
                <LoadingPiece className="h-3" width={width} />
              </div>
              <LoadingPiece className="ml-auto" width={140} />
            </div>
          ))}
        </LoadingPanel>
      </div>
    </div>
  );
}

function PreworkSection({ children, titleWidth }: { children: ReactNode; titleWidth: number }) {
  return <div className="flex min-w-0 flex-col gap-4"><LoadingPiece className="h-5" width={titleWidth} />{children}</div>;
}

/**
 * Same shape as `EmrWorkEntryPage` with `PatientPreworkHeader`: the screen an order module shows
 * before the work is claimed or started (status chips, patient name with actions, request summary,
 * requested orders, memos, vitals).
 */
export function PreworkPageLoadingFrame() {
  return (
    <div className="h-full min-h-0 overflow-hidden bg-[var(--emr-surface-panel)] px-4">
      <div className="mx-auto w-full max-w-[1024px]">
        <div className="px-6 py-8">
          <div className="flex h-7 items-center gap-2.5"><LoadingPieces className="h-7 rounded-full" widths={[112, 88]} /></div>
          <div className="mt-8 flex items-center gap-6">
            <Skeleton className="size-20 shrink-0 rounded-2xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <LoadingPiece className="h-8" width={240} />
              <LoadingPiece width={220} />
            </div>
            <div className="flex shrink-0 items-center gap-3"><LoadingPieces className="h-8" widths={[88, 100, 112]} /></div>
          </div>
        </div>
        <div className="mx-6 h-px bg-[var(--emr-border-default)]" />
        <div className="flex flex-col gap-6 px-8 py-8">
          <PreworkSection titleWidth={72}>
            <LoadingPanel className="h-[86px] flex-row items-center gap-6 rounded-xl px-6">
              {[96, 64, 120, 56, 56].map((width, index) => (
                <div key={index} className="flex min-w-0 flex-1 flex-col gap-2">
                  <LoadingPiece className="h-3" width={56} />
                  <LoadingPiece width={width} />
                </div>
              ))}
            </LoadingPanel>
          </PreworkSection>
          <PreworkSection titleWidth={120}>
            <LoadingPanel className="h-16 justify-center rounded-xl px-5"><LoadingPiece width={160} /></LoadingPanel>
          </PreworkSection>
          <div className="h-px bg-[var(--emr-border-default)]" />
          <PreworkSection titleWidth={110}>
            {[280, 360].map((width, index) => (
              <LoadingPanel key={index} className="h-16 flex-row items-center gap-3 rounded-xl px-5">
                <LoadingPiece className="h-6" width={40} />
                <LoadingPiece width={width} />
              </LoadingPanel>
            ))}
          </PreworkSection>
          <div className="h-px bg-[var(--emr-border-default)]" />
          <PreworkSection titleWidth={88}>
            <LoadingPanel className="overflow-hidden rounded-xl">
              <LoadingTable columns={[96, 72, 64, 64, 64, 120]} rows={2} />
            </LoadingPanel>
          </PreworkSection>
        </div>
      </div>
    </div>
  );
}
