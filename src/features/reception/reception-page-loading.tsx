import { Skeleton } from "@/components/clinical/skeleton";
import { EmrLoadingFrame, EmrLoadingPiece, EmrLoadingPieces } from "@/components/emr/page-loading-frame";

/** Reception (접수/예약) loading frame: toolbar, staff columns and the hourly grid. Synthetic only. */
export function ReceptionPageLoading() {
  return (
    <EmrLoadingFrame testId="reception-page-loading">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--emr-border-default)] px-5">
        <EmrLoadingPiece className="h-5" width={130} />
        <EmrLoadingPiece width={120} />
        <div className="ml-auto flex items-center gap-3"><EmrLoadingPieces className="h-8" widths={[48, 148, 160, 152]} /></div>
      </div>
      <div className="flex h-14 shrink-0 items-center gap-4 border-b border-[var(--emr-border-default)] pl-16 pr-4">
        {Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-10 min-w-0 flex-1" />)}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {Array.from({ length: 12 }, (_, hour) => (
          <div key={hour} className="flex h-[72px] items-start gap-4 border-b border-[var(--emr-border-default)] pl-4 pr-4 pt-2">
            <EmrLoadingPiece className="h-3" width={32} />
            {hour % 3 === 1 ? <Skeleton className="h-14 w-40" /> : null}
          </div>
        ))}
      </div>
    </EmrLoadingFrame>
  );
}
