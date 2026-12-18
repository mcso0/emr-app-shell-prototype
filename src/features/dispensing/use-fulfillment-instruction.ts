"use client";

import { markLocalWorkChange } from "@/features/fulfillment/work-status-change-notice";
import { useTaskInstructionReview, type TaskInstructionReviewController } from "@/features/fulfillment/use-task-instruction-review";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  instructionDocumentSchema,
  instructionErrorMessages,
  type InstructionCommand,
  type InstructionDocument,
} from "@/features/fulfillment/instruction-contract";
import { isAssignedInstructionRerequest } from "./instruction-view-model";
import type { FulfillmentEligibleAssignee } from "@/features/fulfillment/server-fulfillment-assignee";

export type InstructionIntent = InstructionCommand extends infer Command
  ? Command extends InstructionCommand
    ? Omit<Command, "commandId" | "expectedRevision">
    : never
  : never;

export function useFulfillmentInstruction(
  workspaceId?: string,
  workItemId?: string,
  revisionKey?: string,
  /** Receives the document a change returned, e.g. to update queue cards before their re-read. */
  onMutated?: (document: InstructionDocument) => void,
) {
  const mutatedListener = useRef(onMutated);
  useLayoutEffect(() => { mutatedListener.current = onMutated; });
  const endpoint =
    workspaceId && workItemId
      ? `/api/workspaces/${encodeURIComponent(workspaceId)}/fulfillment/work-items/${encodeURIComponent(workItemId)}/instruction`
      : null;
  const [loaded, setLoaded] = useState<{
    endpoint: string;
    document: InstructionDocument;
  } | null>(null);
  const [assignees, setAssignees] = useState<FulfillmentEligibleAssignee[]>([]);
  const [finishedRead, setFinishedRead] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
    read?: boolean;
  } | null>(null);
  const [mutationFailure, setMutationFailure] = useState<{ endpoint: string | null; message: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const generation = useRef(0);
  const selection = useRef(0);
  const pending = useRef(false);
  const loadedEndpoint = useRef<string | null>(null);
  const retry = useRef<{
    fingerprint: string;
    command: InstructionCommand;
  } | null>(null);
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  const readKey = `${endpoint}:${revisionKey}:${refreshKey}`;
  const loading = Boolean(endpoint && finishedRead !== readKey);
  const error = failure?.key === readKey ? failure.message : mutationFailure?.endpoint === endpoint ? mutationFailure.message : null;
  const setError = (message: string | null) =>
    setMutationFailure(message ? { endpoint, message } : null);

  useLayoutEffect(() => {
    selection.current += 1;
    return () => { selection.current += 1; };
  }, [endpoint]);

  useEffect(() => {
    const current = ++generation.current;
    const abort = new AbortController();
    if (!endpoint) return;
    const reportError = (message: string) =>
      setFailure({ key: readKey, message, read: true });
    void (async () => {
      try {
        // The candidate list depends only on the work item, so read it alongside the
        // instruction instead of after it.
        const candidatesRead = fetch(endpoint.replace(/instruction$/, "assignees"), { cache: "no-store", signal: abort.signal })
          .then(async response => ({ ok: response.ok, body: await response.json() }));
        candidatesRead.catch(() => undefined);
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: abort.signal,
        });
        const body = await response.json();
        if (generation.current !== current) return;
        const parsed = instructionDocumentSchema.safeParse(body.document);
        if (!response.ok || body.ok !== true || !parsed.success) {
          reportError(
            instructionErrorMessages[body.error] ??
              "지시서를 불러오지 못했습니다. 다시 시도해 주세요.",
          );
          // Preserve same-item content on transient failure; authorization/removal
          // failures must immediately withdraw previously loaded information.
          if ([401, 403, 404].includes(response.status)) {
            selection.current += 1;
            loadedEndpoint.current = null;
            setLoaded(null);
            setAssignees([]);
          }
          return;
        }
        setFailure(null);
        // A different work item must not show the previous item's candidates.
        if (loadedEndpoint.current !== endpoint) setAssignees([]);
        loadedEndpoint.current = endpoint;
        setLoaded({ endpoint, document: parsed.data });
        try {
          const candidates = await candidatesRead;
          if (generation.current !== current) return;
          if (!candidates.ok || !candidates.body.ok || !Array.isArray(candidates.body.assignees)) {
            throw new Error("assignee_read_failed");
          }
          setAssignees(
            candidates.body.assignees.filter(
              (item: FulfillmentEligibleAssignee) =>
                typeof item.userId === "string" && typeof item.displayName === "string",
            ),
          );
        } catch {
          if (!abort.signal.aborted && generation.current === current) {
            reportError("담당자 정보를 불러오지 못했습니다. 다시 조회해 주세요.");
          }
        }
      } catch {
        if (!abort.signal.aborted && generation.current === current)
          reportError("지시서를 불러오지 못했습니다. 다시 시도해 주세요.");
      } finally {
        if (generation.current === current) setFinishedRead(readKey);
      }
    })();
    return () => {
      generation.current = current + 1;
      abort.abort();
    };
  }, [endpoint, readKey]);

  const document = loaded?.endpoint === endpoint ? loaded.document : null;
  const instructionReview = useTaskInstructionReview(workspaceId, document?.items.map(item => item.taskId) ?? [], document?.revision);
  const mutate = async (
    intent: InstructionIntent,
    onReviewRequired?: () => void,
    continueAfterReview?: { label: string; onSuccess: () => void },
    { reviewed = false }: { reviewed?: boolean } = {},
  ): Promise<boolean> => {
    if (!endpoint || !document || document.pauseReason || loading || (failure?.key === readKey && failure.read) || pending.current) return false;
    pending.current = true;
    setBusy(true);
    try {
    const current = generation.current;
    const selected = selection.current;
    const continuation = continueAfterReview && {
      label: continueAfterReview.label,
      run: async () => {
        if (selection.current !== selected) return false;
        // The person just acknowledged; the server still refuses if a newer change arrived.
        if (!await mutate(intent, onReviewRequired, continueAfterReview, { reviewed: true })) return false;
        continueAfterReview.onSuccess();
        return true;
      },
    };
    const fingerprint = JSON.stringify({
      endpoint,
      intent,
      revision: document.revision,
    });
    const startsOnAssignment = "startWork" in intent && intent.startWork === true;
    if (!reviewed && retry.current?.fingerprint !== fingerprint && (startsOnAssignment || ["start", "resume", "start_item", "reopen", "complete", "complete_all"].includes(intent.action))) {
      const targets = document.items.filter(item => ("itemId" in intent ? item.id === intent.itemId : true) && (intent.action === "reopen" || !["completed", "cancelled", "returned"].includes(item.status))).map(item => item.taskId);
      // Reviews are already read for this document; the server enforces acknowledgement
      // (instruction_ack_required below), so the action does not wait for a re-read.
      const ready = await instructionReview.check(targets, continuation, { preferLoaded: true });
      if (selection.current !== selected) return false;
      if (!ready) { onReviewRequired?.(); return false; }
    }
    if (retry.current?.fingerprint !== fingerprint) {
      retry.current = {
        fingerprint,
        command: {
          ...intent,
          commandId: crypto.randomUUID(),
          expectedRevision: document.revision,
        },
      };
    }
    setError(null);
    markLocalWorkChange();
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(retry.current.command),
      });
      const body = await response.json();
      if (selection.current !== selected) return false;
      const parsed = instructionDocumentSchema.safeParse(body.document);
      if (!response.ok || body.ok !== true || !parsed.success) {
        if (body.error === "instruction_ack_required") {
          instructionReview.requireReview(continuation);
          retry.current = null;
          onReviewRequired?.();
          return false;
        }
        if (body.error === "revision_conflict" || body.error === "order_work_on_hold") { retry.current = null; refresh(); }
        setError(
          instructionErrorMessages[body.error] ??
            "변경을 저장하지 못했습니다. 다시 시도해 주세요.",
        );
        return false;
      }
      retry.current = null;
      // A queue refresh may start another read while this write is in flight.
      // Its old snapshot cannot replace the successful command's document.
      if (generation.current !== current) {
        generation.current += 1;
        refresh();
      }
      setFailure(null);
      setLoaded({ endpoint, document: parsed.data });
      mutatedListener.current?.(parsed.data);
      return true;
    } catch {
      if (selection.current === selected)
        setError(
          "변경 결과를 확인하지 못했습니다. 다시 시도하면 같은 요청의 결과를 확인합니다.",
        );
      return false;
    }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const openRerequestReview = (onSuccess: () => void) => {
    if (!document?.canStart || !isAssignedInstructionRerequest(document) || loading || pending.current) return;
    const selected = selection.current;
    instructionReview.requireReview({
      label: "업무 이어가기",
      restartOrder: document.queueType === "dispensing" ? "조제" : "처치",
      run: async () => {
        if (selection.current !== selected || !await mutate({ action: "start" }, undefined, undefined, { reviewed: true })) return false;
        onSuccess();
        return true;
      },
    });
  };
  /** Only the first read of a work item blocks the page; later reads refresh in place. */
  const initialLoading = loading && !document;
  return { document, assignees, loading, initialLoading, openRerequestReview, busy: busy || Boolean(failure?.key === readKey && failure.read), error, refresh, mutate, instructionReview };
}

export type FulfillmentInstructionController = Omit<ReturnType<typeof useFulfillmentInstruction>, "instructionReview" | "openRerequestReview" | "initialLoading"> & {
  initialLoading?: boolean;
  instructionReview?: TaskInstructionReviewController;
  openRerequestReview?: ReturnType<typeof useFulfillmentInstruction>["openRerequestReview"];
};
