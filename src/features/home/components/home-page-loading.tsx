import { Skeleton } from "@/components/clinical/skeleton";
import { EmrLoadingFrame, EmrLoadingPiece, EmrLoadingPieces } from "@/components/emr/page-loading-frame";

/** Home (원내 현황) loading frame: date row, filter chips and five board columns. Synthetic only. */
export function HomePageLoading() {
  return (
    <EmrLoadingFrame className="gap-6 px-12 pt-16" testId="home-page-loading">
      <div className="flex shrink-0 items-center gap-4">
        <EmrLoadingPiece className="h-8" width={220} />
        <div className="ml-auto flex items-center gap-3"><EmrLoadingPieces widths={[72, 88, 80]} /></div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <EmrLoadingPieces className="h-8 rounded-full" widths={[96, 60, 60, 60, 84, 84, 60, 60, 60]} />
        <div className="ml-auto flex items-center gap-2"><EmrLoadingPieces className="h-8" widths={[32, 32, 32, 96, 112, 140]} /></div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-5 gap-4">
        {[3, 2, 1, 2, 1].map((cards, column) => (
          <div key={column} className="flex min-h-0 flex-col gap-3 rounded-t-[var(--emr-radius-panel)] bg-[var(--emr-surface-1)] p-4">
            <EmrLoadingPiece width={72} />
            {Array.from({ length: cards }, (_, card) => <Skeleton key={card} className="h-24 w-full" />)}
          </div>
        ))}
      </div>
    </EmrLoadingFrame>
  );
}
