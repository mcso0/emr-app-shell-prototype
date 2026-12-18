"use client";

import { usePageReadiness } from "@/components/emr/page-loading-boundary";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { instructionReviewListSchema, instructionReviewTargetId, type InstructionOrderLabel, type TaskInstructionReview } from "./task-instruction-review-contract";

type ReviewContinuation = {
  label: string;
  /** Runs after acknowledgement while the dialog stays open and busy. `false` keeps it open. */
  run: () => Promise<boolean | void>;
  restartOrder?: InstructionOrderLabel;
};

export function useTaskInstructionReview(workspaceId: string | undefined, taskIds: readonly string[], revisionKey?: string, targetKind: "task" | "order" = "task", contextId = "") {
  const ids = [...new Set(taskIds)].sort().join(",");
  const endpoint = workspaceId ? `/api/workspaces/${encodeURIComponent(workspaceId)}/fulfillment/instruction-review` : null;
  const identity = `${endpoint}:${ids}:${targetKind}:${contextId}`;
  const active = useRef(identity);
  useLayoutEffect(() => { active.current = identity; return () => { active.current = ""; }; }, [identity]);
  const sequence = useRef(0);
  const pending = useRef(false);
  const requests = useRef(new Set<AbortController>());
  const [loaded, setLoaded] = useState<{ identity: string; reviews: TaskInstructionReview[] } | null>(null);
  const [failure, setFailure] = useState<{ identity: string; message: string } | null>(null);
  const [openFor, setOpenFor] = useState<{ identity: string; ids: string[]; continuation?: ReviewContinuation } | null>(null);
  const [busyFor, setBusyFor] = useState<string | null>(null);
  const [readingRestart, setReadingRestart] = useState<ReviewContinuation | null>(null);
  const [continuingFor, setContinuingFor] = useState<string | null>(null);
  const reviews = loaded?.identity === identity ? loaded.reviews : [];
  const error = failure?.identity === identity ? failure.message : null;

  usePageReadiness(Boolean(endpoint && ids && loaded?.identity !== identity && !error), identity);

  const read = useCallback(async (targets = ids ? ids.split(",") : []) => {
    if (!endpoint || targets.length === 0) return [];
    const current = ++sequence.current;
    const abort = new AbortController(); requests.current.add(abort);
    try {
      const response = await fetch(`${endpoint}?${targetKind}Ids=${encodeURIComponent(targets.join(","))}`, { cache: "no-store", signal: abort.signal });
      const body = await response.json();
      if (abort.signal.aborted || active.current !== identity || current !== sequence.current) return null;
      const parsed = instructionReviewListSchema.safeParse(body.reviews);
      if (!response.ok || !body.ok || !parsed.success || parsed.data.length !== targets.length || parsed.data.some(item => !targets.includes(instructionReviewTargetId(item)) || (targetKind === "task" ? !item.taskId : !item.orderId)) || new Set(parsed.data.map(instructionReviewTargetId)).size !== targets.length) {
        if ([401, 403, 404].includes(response.status)) setLoaded(null);
        throw new Error("지시사항을 불러오지 못했습니다. 다시 확인해 주세요.");
      }
      setLoaded(previous => ({ identity, reviews: [...(previous?.identity === identity ? previous.reviews.filter(item => !targets.includes(instructionReviewTargetId(item))) : []), ...parsed.data] }));
      setFailure(null);
      return parsed.data;
    } catch {
      if (!abort.signal.aborted && active.current === identity && current === sequence.current)
        setFailure({ identity, message: "지시사항을 불러오지 못했습니다. 다시 확인해 주세요." });
      return null;
    } finally { requests.current.delete(abort); }
  }, [endpoint, identity, ids, targetKind]);

  useEffect(() => {
    queueMicrotask(() => { if (active.current === identity) void read(); });
    const refresh = () => { if (!pending.current) void read(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("clair-instructions-changed", refresh);
    const controllers = requests.current;
    return () => {
      controllers.forEach(abort => abort.abort()); controllers.clear();
      pending.current = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("clair-instructions-changed", refresh);
    };
  }, [read, revisionKey, identity]);

  /**
   * `preferLoaded` answers from reviews this screen already read, so an action does not
   * wait for another round trip. The server still refuses unacknowledged work
   * (instruction_ack_required) and the caller reopens the review on that answer.
   */
  const check = async (targets = ids ? ids.split(",") : [], continuation?: ReviewContinuation, { preferLoaded = false }: { preferLoaded?: boolean } = {}) => {
    if (!endpoint || targets.length === 0) return true;
    if (pending.current) return false;
    const known = preferLoaded && loaded?.identity === identity
      ? targets.map(target => loaded.reviews.find(item => instructionReviewTargetId(item) === target))
      : [];
    if (known.length === targets.length && known.every(Boolean)) {
      if (known.some(item => item!.requiresAcknowledgement)) { setOpenFor({ identity, ids: targets, continuation }); return false; }
      return true;
    }
    pending.current = true; setBusyFor(identity);
    try {
      const current = await read(targets);
      if (!current || active.current !== identity) return false;
      if (current.some(item => item.requiresAcknowledgement)) { setOpenFor({ identity, ids: targets, continuation }); return false; }
      return true;
    } finally { if (active.current === identity) { pending.current = false; setBusyFor(null); } }
  };
  /**
   * Saves the acknowledgement and runs the continuation while the dialog shows progress,
   * then closes the dialog and calls `onSaved` (e.g. reveal the changed rows). Resolves
   * true once both succeeded.
   */
  const acknowledge = async (onSaved?: () => void) => {
    if (!endpoint || pending.current || openFor?.identity !== identity) return false;
    pending.current = true; setBusyFor(identity); setFailure(null);
    const selected = reviews.filter(item => openFor.ids.includes(instructionReviewTargetId(item)) && item.requiresAcknowledgement && item.current);
    const unique = selected.filter((item, index) => selected.findIndex(other => other.current?.chartId === item.current?.chartId && other.current?.versionKey === item.current?.versionKey) === index);
    const abort = new AbortController(); requests.current.add(abort);
    let acknowledged = false;
    try {
      // Each chart version is acknowledged once; versions are independent, so send them together.
      const results = await Promise.all(unique.map(async item => {
        const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal,
          body: JSON.stringify({ [targetKind === "order" ? "orderId" : "taskId"]: instructionReviewTargetId(item), versionKey: item.current!.versionKey }) });
        const body = await response.json();
        return { ok: response.ok && body.ok === true, error: body.error as string | undefined };
      }));
      if (active.current !== identity || abort.signal.aborted) throw new Error("확인을 저장하지 못했습니다.");
      const failed = results.find(result => !result.ok);
      if (failed) {
        await read(openFor.ids);
        throw new Error(failed.error === "instruction_version_conflict" ? "지시가 다시 변경되었습니다. 최신 내용을 확인해 주세요." : "확인을 저장하지 못했습니다. 다시 시도해 주세요.");
      }
      // The acknowledgements succeeded for exactly these versions. Mark them locally and
      // reconcile in the background instead of holding the next step for another read.
      const acknowledgedVersions = new Set(unique.map(item => `${item.current!.chartId}:${item.current!.versionKey}`));
      setLoaded(previous => previous?.identity === identity ? { identity, reviews: previous.reviews.map(item =>
        item.current && acknowledgedVersions.has(`${item.current.chartId}:${item.current.versionKey}`)
          ? { ...item, requiresAcknowledgement: false, previous: item.current } : item) } : previous);
      acknowledged = true;
    } catch (failure) {
      if (!abort.signal.aborted && active.current === identity) setFailure({ identity, message: failure instanceof Error ? failure.message : "확인을 저장하지 못했습니다." });
    } finally {
      requests.current.delete(abort);
    }
    if (!acknowledged || active.current !== identity) {
      if (active.current === identity) { pending.current = false; setBusyFor(null); }
      return false;
    }
    void read(openFor.ids);
    const continuation = openFor.continuation;
    // Keep the dialog open with its pending button until the follow-up action finishes,
    // so the person sees progress instead of a closed dialog and a quiet header.
    let continued: boolean | void = true;
    if (continuation) setContinuingFor(identity);
    try {
      continued = await continuation?.run();
    } finally {
      if (active.current === identity) { pending.current = false; setBusyFor(null); setContinuingFor(null); }
    }
    if (active.current !== identity || continued === false) return false;
    setOpenFor(current => current?.identity === identity && current.continuation === continuation ? null : current);
    onSaved?.();
    if (continuation?.restartOrder) toast.success(`${continuation.restartOrder} 업무를 이어서 진행합니다.`);
    return true;
  };
  const openReview = (continuation?: ReviewContinuation) => {
    const targets = ids ? ids.split(",") : reviews.map(instructionReviewTargetId);
    setOpenFor({ identity, ids: targets, continuation });
    if (continuation?.restartOrder) setReadingRestart(continuation);
    void read(targets).finally(() => {
      if (continuation?.restartOrder) setReadingRestart(current => current === continuation ? null : current);
    });
  };
  return {
    workspaceId, reviews, error, busy: busyFor === identity, open: openFor?.identity === identity,
    /** The acknowledgement is saved and the follow-up action (e.g. 업무 이어가기) is running. */
    continuing: continuingFor === identity,
    continuationLabel: openFor?.identity === identity ? openFor.continuation?.label : undefined,
    restartOrder: openFor?.identity === identity ? openFor.continuation?.restartOrder : undefined,
    loadingRestart: Boolean(readingRestart && openFor?.identity === identity && openFor.continuation === readingRestart),
    selected: reviews.filter(item => openFor?.identity === identity && openFor.ids.includes(instructionReviewTargetId(item))),
    refresh: () => read(ids ? ids.split(",") : reviews.map(instructionReviewTargetId)), check, acknowledge,
    show: () => openReview(),
    close: () => { if (!pending.current) setOpenFor(null); },
    requireReview: openReview,
  };
}
export type TaskInstructionReviewController = ReturnType<typeof useTaskInstructionReview>;
