"use client";

import { useSearchParams } from "next/navigation";

import { Skeleton } from "@/components/clinical/skeleton";
import {
  DocumentBodyLoadingFrame,
  DocumentPageLoadingFrame,
  FormPageLoadingFrame,
  ListPageLoadingFrame,
  PreworkPageLoadingFrame,
  LoadingPanel,
  LoadingPiece,
  LoadingPieces,
  PageLoadingRoot,
} from "@/components/emr/page-loading-frames";
import { useOrderPreworkPresentation } from "@/features/fulfillment/use-order-prework";
import { useHospitalAdminStore } from "@/features/hospital-admin/store";
import { useLayoutStore } from "@/stores/layout-store";

/** Page loading frames registered per module. See `page-loading-frames.tsx`. */

function DocumentModuleLoading({ testId, history, rightPanel }: { testId: string; history: boolean; rightPanel: boolean }) {
  const contentAsideOpen = useLayoutStore((state) => state.contentAsideOpen);
  const rightPanelOpen = useLayoutStore((state) => state.rightPanelOpen);
  // Order modules open on the pre-work screen until the work is claimed or started in this session.
  const prework = useOrderPreworkPresentation();
  return (
    <PageLoadingRoot testId={testId}>
      {prework ? <PreworkPageLoadingFrame /> : <DocumentPageLoadingFrame history={history && contentAsideOpen} rightPanel={rightPanel && rightPanelOpen} />}
    </PageLoadingRoot>
  );
}

/** In-document loading (dispensing selection changes): the pre-work screen or the document body. */
export function OrderDocumentLoading() {
  const prework = useOrderPreworkPresentation();
  return <div className="h-full min-h-0" aria-hidden="true" data-testid="order-document-loading">{prework ? <PreworkPageLoadingFrame /> : <DocumentBodyLoadingFrame className="h-full px-0" />}</div>;
}

export function LabPageLoading() {
  return <DocumentModuleLoading testId="lab-page-loading" history rightPanel />;
}

export function ImagingPageLoading() {
  return <DocumentModuleLoading testId="imaging-page-loading" history rightPanel />;
}

export function DispensingPageLoading() {
  return <DocumentModuleLoading testId="dispensing-page-loading" history rightPanel={false} />;
}

export function BillingPageLoading() {
  return <DocumentModuleLoading testId="billing-page-loading" history rightPanel />;
}

export function CustomerPageLoading() {
  return <PageLoadingRoot testId="customer-page-loading"><ListPageLoadingFrame /></PageLoadingRoot>;
}

const settingsSections = new Set(["settings", "settings-contact", "settings-hours"]);

export function HospitalAdminPageLoading() {
  const searchParams = useSearchParams();
  const activeSection = useHospitalAdminStore((state) => state.activeSection);
  const section = searchParams.get("section") ?? activeSection;
  return (
    <PageLoadingRoot testId="hospital-admin-page-loading">
      {settingsSections.has(section) ? <FormPageLoadingFrame /> : <ListPageLoadingFrame />}
    </PageLoadingRoot>
  );
}

/** Home: date header, work-type chips with toolbar, five kanban columns. */
export function HomePageLoading() {
  return (
    <PageLoadingRoot testId="home-page-loading">
      <div className="flex h-full min-h-0 flex-col gap-5 px-12 pt-14 pb-4">
        <div className="flex h-10 shrink-0 items-center gap-3">
          <Skeleton className="size-6" />
          <LoadingPiece className="h-7" width={130} />
          <LoadingPiece className="h-6" width={40} />
          <Skeleton className="size-6" />
          <LoadingPiece className="ml-auto" width={260} />
        </div>
        <div className="flex h-8 shrink-0 items-center gap-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden"><LoadingPieces className="h-8" widths={[88, 56, 56, 56, 76, 76, 56, 56, 56]} /></div>
          <div className="flex shrink-0 items-center gap-2"><LoadingPieces className="h-8" widths={[32, 32, 32, 48, 96, 112, 140]} /></div>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-5 gap-4">
          {Array.from({ length: 5 }, (_, column) => (
            <LoadingPanel key={column} className="gap-3 p-4">
              <div className="flex items-center gap-2 border-b border-[var(--emr-border-default)] pb-3">
                <Skeleton className="size-4 rounded-full" />
                <LoadingPiece width={48} />
              </div>
              <Skeleton className="h-20 w-full" />
              {column < 2 ? <Skeleton className="h-20 w-full" /> : null}
            </LoadingPanel>
          ))}
        </div>
      </div>
    </PageLoadingRoot>
  );
}

/** Reception: day header, staff column headers, hourly time grid. */
export function ReceptionPageLoading() {
  return (
    <PageLoadingRoot testId="reception-page-loading">
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--emr-border-default)] px-5">
          <LoadingPiece className="h-5" width={120} />
          <LoadingPiece className="h-6" width={130} />
          <div className="ml-auto flex items-center gap-3"><LoadingPieces className="h-8" widths={[48, 150, 160, 152, 28]} /></div>
        </div>
        <div className="flex h-16 shrink-0 items-center gap-4 border-b border-[var(--emr-border-default)] pl-16 pr-4">
          <LoadingPieces className="h-10" widths={[164, 164, 164, 164, 164, 164, 164, 164]} />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          {Array.from({ length: 10 }, (_, row) => (
            <div key={row} className="flex h-[72px] items-start border-b border-[var(--emr-border-default)]">
              <div className="flex w-14 shrink-0 justify-center pt-2"><LoadingPiece className="h-3" width={32} /></div>
            </div>
          ))}
        </div>
      </div>
    </PageLoadingRoot>
  );
}
