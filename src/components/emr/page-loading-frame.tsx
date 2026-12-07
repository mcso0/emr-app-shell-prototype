import type { ReactNode } from "react";

import { Skeleton } from "@/components/clinical/skeleton";
import { cn } from "@/lib/utils";

/**
 * Building blocks for module loading frames (`ModuleDefinition.loadingSkeleton`).
 * A loading frame is synthetic and presentation-only: fixed shared `Skeleton`
 * blocks in the page's layout, with no reads, editors or loaded data. Frames
 * share these pieces so every module's skeleton uses the same bars, panels,
 * rows and spacing.
 */
export function EmrLoadingPiece({ className, width }: { className?: string; width: number }) {
  return <Skeleton className={cn("h-4 shrink-0", className)} style={{ width }} />;
}

function Pieces({ className, widths }: { className?: string; widths: readonly number[] }) {
  return <>{widths.map((width, index) => <EmrLoadingPiece key={index} className={className} width={width} />)}</>;
}

export { Pieces as EmrLoadingPieces };

export function EmrLoadingFrame({ children, className, testId }: { children: ReactNode; className?: string; testId: string }) {
  return <div className={cn("flex h-full min-h-0 min-w-0 flex-col", className)} aria-hidden="true" data-testid={testId}>{children}</div>;
}

export function EmrLoadingPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex min-h-0 min-w-0 flex-col rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-0)]", className)}>{children}</div>;
}

/** The 56px patient or guardian context bar at the top of clinical documents. */
export function EmrLoadingContextBar() {
  return (
    <div className="flex h-14 shrink-0 items-center gap-4 border-b border-[var(--emr-border-default)] px-4">
      <Skeleton className="size-6 rounded-full" />
      <EmrLoadingPiece width={170} />
      <Skeleton className="size-6 rounded-full" />
      <EmrLoadingPiece width={190} />
      <Pieces widths={[72, 76, 56, 76, 84]} />
      <div className="ml-auto flex items-center gap-2"><Pieces className="h-7" widths={[72, 84, 84]} /></div>
    </div>
  );
}

/** Document title on the left, status and actions on the right. */
export function EmrLoadingTitleRow({ actions = [72, 120], title = 110 }: { actions?: readonly number[]; title?: number }) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-3">
      <EmrLoadingPiece className="h-5" width={title} />
      <EmrLoadingPiece width={36} />
      <div className="ml-auto flex items-center gap-2">
        <EmrLoadingPiece width={130} />
        <Pieces className="h-8" widths={actions} />
      </div>
    </div>
  );
}

/** Table body rows. Give the widths of one row's cells. */
export function EmrLoadingRows({ className, columns, rowClassName, rows = 5 }: { className?: string; columns: readonly number[]; rowClassName?: string; rows?: number }) {
  return (
    <div className={cn("min-h-0 overflow-hidden", className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className={cn("flex h-10 items-center gap-8 border-t border-[var(--emr-border-default)] px-4", rowClassName)}>
          <Pieces widths={columns} />
        </div>
      ))}
    </div>
  );
}

/** Label over value pairs, as in a document summary card. */
export function EmrLoadingSummary({ items = 4 }: { items?: number }) {
  return (
    <EmrLoadingPanel className="shrink-0 flex-row gap-6 p-4">
      {Array.from({ length: items }, (_, index) => (
        <div key={index} className="flex min-w-0 flex-1 flex-col gap-2">
          <EmrLoadingPiece className="h-3" width={56} />
          <EmrLoadingPiece width={120} />
        </div>
      ))}
    </EmrLoadingPanel>
  );
}

const documentColumns = [140, 120, 48, 200, 48, 56, 40];

/**
 * Clinical work documents (lab, imaging, dispensing/treatment, billing):
 * context bar, optional history list, title row, summary card and a table card.
 */
export function EmrDocumentPageLoading({ history = false, testId }: { history?: boolean; testId: string }) {
  return (
    <EmrLoadingFrame testId={testId}>
      <EmrLoadingContextBar />
      <div className="flex min-h-0 flex-1">
        {history ? (
          <div className="flex w-[280px] shrink-0 flex-col gap-3 border-r border-[var(--emr-border-default)] p-4 max-md:hidden">
            <EmrLoadingPiece className="h-5" width={120} />
            {[0, 1, 2].map(index => (
              <div key={index} className="flex flex-col gap-2 py-1">
                <EmrLoadingPiece className="h-3" width={72} />
                <Skeleton className="h-12 w-full" />
              </div>
            ))}
          </div>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 px-4 pb-2">
          <EmrLoadingTitleRow title={150} actions={[96, 84, 96]} />
          <EmrLoadingSummary />
          <EmrLoadingPanel className="min-h-0 flex-1">
            <div className="flex items-center gap-3 p-4">
              <EmrLoadingPiece className="h-5" width={120} />
              <div className="ml-auto flex items-center gap-2"><Pieces className="h-8" widths={[84, 84]} /></div>
            </div>
            <EmrLoadingRows columns={documentColumns} rows={6} />
          </EmrLoadingPanel>
        </div>
      </div>
    </EmrLoadingFrame>
  );
}

const tableColumns = [16, 96, 120, 120, 96, 140, 160, 96, 120, 72, 110];

/** List pages (customer): title, search and toolbar, then table rows. */
export function EmrTablePageLoading({ testId }: { testId: string }) {
  return (
    <EmrLoadingFrame testId={testId}>
      <div className="flex shrink-0 flex-col gap-4 px-12 pb-8 pt-12">
        <div className="flex items-center gap-3">
          <EmrLoadingPiece className="h-7" width={64} />
          <EmrLoadingPiece className="h-6" width={28} />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-80" />
          <div className="ml-auto flex items-center gap-3"><Pieces className="h-8" widths={[64, 88, 88, 140]} /></div>
        </div>
      </div>
      <EmrLoadingRows className="flex-1" columns={tableColumns} rows={8} />
    </EmrLoadingFrame>
  );
}
