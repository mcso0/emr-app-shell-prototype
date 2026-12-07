"use client";

import { useSyncExternalStore } from "react";

import { EmrContentLoadingState } from "@/components/emr/empty-state";
import { EmrDocumentPageLoading, EmrTablePageLoading } from "@/components/emr/page-loading-frame";

/** Module loading frames built from the shared document and table frames. */
export function LabPageLoading() {
  return <EmrDocumentPageLoading history testId="lab-page-loading" />;
}

export function ImagingPageLoading() {
  return <EmrDocumentPageLoading history testId="imaging-page-loading" />;
}

export function BillingPageLoading() {
  return <EmrDocumentPageLoading testId="billing-page-loading" />;
}

export function CustomerPageLoading() {
  return <EmrTablePageLoading testId="customer-page-loading" />;
}

function subscribe() { return () => {}; }
function hasDispensingSelection() {
  const params = new URLSearchParams(window.location.search);
  return ["queueItemId", "workItemId", "focusWorkItemId", "encounterId"].some(key => params.has(key));
}

/**
 * Dispensing opens on a "pick a task" prompt until a task is selected, so the
 * document frame is drawn only when the URL already names one.
 */
export function DispensingPageLoading() {
  const selected = useSyncExternalStore(subscribe, hasDispensingSelection, () => false);
  if (!selected) return <EmrContentLoadingState testId="page-loading-state" title="화면을 불러오는 중입니다" />;
  return <EmrDocumentPageLoading testId="dispensing-page-loading" />;
}
