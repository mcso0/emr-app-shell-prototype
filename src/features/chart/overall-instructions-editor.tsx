"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { EmrConfirmDialogContent } from "@/components/emr/confirm-dialog-content";
import { Button } from "@/components/clinical/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CdsAlertsLoaderIcon } from "@/components/cds-icons/alerts-and-status";
import { Textarea } from "@/components/clinical/textarea";
import { ClockIcon } from "@/components/icons";
import { CdsActionsPlusIcon, CdsActionsTrash2Icon, CdsActionsRotateCcwIcon, CdsActionsXIcon } from "@/components/cds-icons/actions-and-controls";
import { createOverallInstructionsClient, InstructionRequestError, type OverallInstructionsClient } from "./overall-instructions-client";
import { instructionScopeSchema, instructionScopeLabels, type InstructionScope, type OverallInstructions, type OverallInstructionsCommand } from "./overall-instructions-contract";
import { createInstructionDraft, getInstructionChanges, hasUnresolvedEmptyInstruction, instructionConflicts, type InstructionDraft } from "./overall-instructions-draft";
import { useChartStore } from "./store";
import { OverallInstructionsHistoryDialog } from "./overall-instructions-history-dialog";
import styles from "./overall-instructions.module.css";
import { formatOrderEventTime } from "@/lib/clinical/order-display-format";

const reasons: Record<string, string> = {
  encounter_read_only: "현재 진료 상태에서는 지시사항을 조회만 할 수 있습니다.",
  permission_missing: "지시사항을 수정할 권한이 없습니다.", signed_chart_read_only: "서명된 차트는 조회만 할 수 있습니다.",
  no_confirmed_orders: "오더를 확정한 뒤 지시사항을 작성할 수 있습니다.", terminal_orders: "모든 오더의 수행이 끝나 조회만 할 수 있습니다.",
};
function formatTime(value: string | null) {
  if (!value) return "";
  return formatOrderEventTime(value);
}

function registerNavigationGuard(guard: () => Promise<boolean>) {
  useChartStore.setState({ flushOverallInstructions: guard });
  return () => { if (useChartStore.getState().flushOverallInstructions === guard) useChartStore.setState({ flushOverallInstructions: undefined }); };
}

export function OverallInstructionsEditor({ workspaceId, chartId, disabled, defaultScope }: { workspaceId: string; chartId: string; disabled: boolean; defaultScope?: InstructionScope }) {
  const client = useMemo(() => createOverallInstructionsClient(workspaceId, chartId), [workspaceId, chartId]);
  return <OverallInstructionsDialog key={`${workspaceId}:${chartId}`} client={client} disabled={disabled} defaultScope={defaultScope} preloadCount registerGuard={registerNavigationGuard} />;
}

type InstructionsDialogProps = {
  client: OverallInstructionsClient;
  disabled?: boolean;
  /** Scope a new instruction starts with, e.g. the Plan/Order category being viewed. */
  defaultScope?: InstructionScope;
  /** Read the saved instructions once on mount so the toolbar button can show their count. */
  preloadCount?: boolean;
  registerGuard?: (guard: () => Promise<boolean>) => () => void;
};

/** A transport identity owns one mounted chart/workspace session, including its cache. */
export function OverallInstructionsDialog(props: InstructionsDialogProps) {
  const [session, setSession] = useState({ client: props.client, version: 0 });
  if (session.client !== props.client) setSession({ client: props.client, version: session.version + 1 });
  return <OverallInstructionsSession key={session.version} {...props} />;
}


/** Count of saved instructions for the toolbar button, read once the chart is shown. */
function useInstructionCount(client: OverallInstructionsClient, latest: OverallInstructions | null, preload: boolean) {
  const [loaded, setLoaded] = useState<OverallInstructions | null>(null);
  useEffect(() => {
    if (!preload) return;
    const abort = new AbortController();
    const read = () => void client.load(abort.signal).then(value => { if (!abort.signal.aborted) setLoaded(value); }).catch(() => undefined);
    read();
    window.addEventListener("clair-instructions-changed", read);
    return () => { abort.abort(); window.removeEventListener("clair-instructions-changed", read); };
  }, [client, preload]);
  const document = latest ?? loaded;
  return document ? document.current.filter(item => !item.deleted && item.instruction.trim()).length : 0;
}

/** Authoring surface shared by the chart and synthetic interaction stories. */
function OverallInstructionsSession({ client, disabled = false, defaultScope, preloadCount = false, registerGuard }: InstructionsDialogProps) {
  const [open, setOpen] = useState(false);
  const [document, setDocument] = useState<OverallInstructions | null>(null);
  const [fields, setFields] = useState<InstructionDraft[]>([]);
  const [deleted, setDeleted] = useState<InstructionScope[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [history, setHistory] = useState(false);
  const [confirm, setConfirm] = useState<InstructionScope | "close" | null>(null);
  const [conflicts, setConflicts] = useState<InstructionScope[]>([]);
  const [conflictBefore, setConflictBefore] = useState<OverallInstructions | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastSuccessful = useRef<OverallInstructions | null>(null);
  const pending = useRef<OverallInstructionsCommand | null>(null);
  const savingRef = useRef(false);
  const inputs = useRef(new Map<InstructionScope, HTMLTextAreaElement>());
  const focusScope = useRef<InstructionScope | null>(null);
  const title = useRef<HTMLSpanElement>(null);
  const navigationResolve = useRef<((allow: boolean) => void) | null>(null);
  // An empty dialog opens straight on one input: the viewed category when it has orders, otherwise 전체.
  function initialFields(value: OverallInstructions) {
    const draft = createInstructionDraft(value);
    if (draft.length || !value.canEdit || disabled) return draft;
    const start = [defaultScope, "overall" as const, ...instructionScopeSchema.options].find(scope => scope && value.eligibleScopes.includes(scope));
    if (!start) return draft;
    focusScope.current = start;
    return [{ scope: start, text: "" }];
  }
  const initialLoadedFields = useEffectEvent(initialFields);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController(); abortRef.current = abort;
    void client.load(abort.signal).then(value => {
      if (abort.signal.aborted) return;
      lastSuccessful.current = value;
      setDocument(value); setFields(initialLoadedFields(value)); setLoadFailed(false);
    }).catch(failure => {
      if (abort.signal.aborted) return;
      // Explicit loss of read access must also discard the session's cached content.
      if (failure instanceof InstructionRequestError && ["unauthenticated", "permission_missing", "workspace_membership_missing", "chart_unavailable", "encounter_unavailable"].includes(failure.code)) {
        lastSuccessful.current = null; setDocument(null); setFields([]); setHistory(false);
      }
      setLoadFailed(true); setError("지시사항을 불러오지 못했습니다.");
    })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => { abort.abort(); savingRef.current = false; };
  }, [client, open, retry]);
  useEffect(() => {
    if (!focusScope.current) return;
    const input = inputs.current.get(focusScope.current);
    if (input) { input.focus(); input.closest("section")?.scrollIntoView({ block: "nearest" }); focusScope.current = null; }
  }, [fields]);

  const changes = document ? getInstructionChanges(document, fields, deleted) : [];
  const emptyError = document ? hasUnresolvedEmptyInstruction(document, fields) : false;
  const dirty = (document ? getInstructionChanges(document, fields, deleted, false).length > 0 : false) || emptyError || conflicts.length > 0;
  const editable = !!document?.canEdit && !disabled;
  const locked = loading || loadFailed || saving || uncertain || !editable;
  const remainingScopes = instructionScopeSchema.options.filter(scope => !fields.some(field => field.scope === scope) && !deleted.includes(scope));
  // Categories without orders are left out instead of shown disabled.
  const choices = remainingScopes.filter(scope => document?.eligibleScopes.includes(scope));
  const showFooter = !!document;
  const savedScopes = new Set(document?.current.filter(item => !item.deleted && item.instruction).map(item => item.scope) ?? []);
  const count = useInstructionCount(client, document, preloadCount);
  function changeScope(from: InstructionScope, to: InstructionScope) {
    if (locked || !choices.includes(to)) return;
    focusScope.current = to;
    setFields(current => current.map(field => field.scope === from ? { ...field, scope: to } : field));
  }
  useEffect(() => {
    if (!open || !dirty) return;
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [open, dirty]);
  useEffect(() => {
    if (!open || !registerGuard) return;
    const unregister = registerGuard(async () => {
      if (savingRef.current || uncertain || navigationResolve.current) return false;
      if (!dirty) return true;
      setConfirm("close");
      return new Promise<boolean>(resolve => { navigationResolve.current = resolve; });
    });
    return () => { unregister(); navigationResolve.current?.(false); navigationResolve.current = null; };
  }, [open, dirty, uncertain, registerGuard]);
  function resolveNavigation(allow: boolean) {
    navigationResolve.current?.(allow); navigationResolve.current = null;
  }
  function beginOpen() {
    const cached = lastSuccessful.current;
    setLoading(true); setLoadFailed(false); setSaving(false); setError(null); setDocument(cached); setFields(cached ? initialFields(cached) : []); setDeleted([]); setConflicts([]); setUncertain(false); setHistory(false); setConfirm(null); pending.current = null; setOpen(true);
  }
  function finishClose() {
    abortRef.current?.abort();
    setOpen(false);
  }
  function close() {
    if (savingRef.current || uncertain) return;
    if (dirty) setConfirm("close"); else finishClose();
  }
  function add(scope: InstructionScope) {
    if (locked || !choices.includes(scope)) return;
    focusScope.current = scope;
    setFields(current => [...current, { scope, text: "" }]);
  }
  function remove(scope: InstructionScope) {
    if (locked || conflicts.length) return;
    const saved = document?.current.find(item => item.scope === scope && !item.deleted && item.instruction);
    setFields(current => current.filter(field => field.scope !== scope));
    if (saved) setDeleted(current => [...current, scope]);
    setConfirm(null);
  }
  function undo(scope: InstructionScope) {
    if (locked || conflicts.length) return;
    const saved = document?.current.find(item => item.scope === scope);
    if (!saved) return;
    setDeleted(current => current.filter(item => item !== scope));
    setFields(current => [...current, { scope, text: saved.instruction }]); focusScope.current = scope;
  }
  async function save() {
    const abort = abortRef.current;
    if (!document || !abort || abort.signal.aborted || savingRef.current || loading || loadFailed || !editable || conflicts.length || emptyError || (!changes.length && !pending.current)) return;
    const command = pending.current ?? { commandId: crypto.randomUUID(), changes };
    pending.current = command; savingRef.current = true; setSaving(true); setError(null);
    try {
      const value = await client.apply(command, abort.signal);
      if (abort.signal.aborted) return;
      pending.current = null; setUncertain(false); lastSuccessful.current = value; setDocument(value); setOpen(false);
      window.dispatchEvent(new Event("clair-instructions-changed"));
      toast.success("지시사항을 적용했습니다.");
    } catch (failure) {
      if (abort.signal.aborted) return;
      if (failure instanceof InstructionRequestError && failure.code === "revision_conflict") {
        try {
          const latest = await client.load(abort.signal);
          if (abort.signal.aborted) return;
          lastSuccessful.current = latest;
          const scopeConflicts = instructionConflicts(document, latest, command.changes);
          const changed = new Set(command.changes.map(change => change.scope));
          setFields([...createInstructionDraft(latest).filter(field => !changed.has(field.scope)), ...fields.filter(field => changed.has(field.scope))]);
          setConflictBefore(document); setConflicts(scopeConflicts); setDocument(latest); pending.current = null; setUncertain(false);
          setError(scopeConflicts.length ? "변경된 내용을 비교하고 적용할 내용을 선택해 주세요." : "최신 지시를 불러왔습니다. 입력 내용을 확인하고 다시 적용해 주세요.");
        } catch { setUncertain(true); setError("최신 지시를 불러오지 못했습니다. 입력 내용은 유지됩니다."); }
      } else if (failure instanceof InstructionRequestError && !failure.uncertain) {
        pending.current = null; setUncertain(false); setError(reasons[failure.code] ?? "적용하지 못했습니다. 입력 내용은 유지됩니다.");
      } else { setUncertain(true); setError("적용 결과를 확인하지 못했습니다. 같은 요청의 결과를 확인해 주세요."); }
    } finally { if (!abort.signal.aborted) { savingRef.current = false; setSaving(false); } }
  }
  function resolve(scope: InstructionScope, useLatest: boolean) {
    if (useLatest) {
      const latest = document?.current.find(item => item.scope === scope && !item.deleted);
      setDeleted(current => current.filter(item => item !== scope));
      setFields(current => [...current.filter(field => field.scope !== scope), ...(latest?.instruction ? [{ scope, text: latest.instruction }] : [])]);
    }
    setConflicts(current => current.filter(item => item !== scope));
  }
  return <Dialog open={open} onOpenChange={value => value ? beginOpen() : close()}>
    <DialogTrigger render={<Button variant="outline" size="sm" title={count ? `총괄 지시사항 ${count}건` : undefined} />}>
      총괄 지시사항
      {count > 0 && <Badge aria-hidden="true" size="count" variant="secondary" className="bg-[var(--clair-color-atomic-black-alpha-4)] font-medium tabular-nums text-[var(--clair-color-atomic-neutral-700)]">{count}</Badge>}
    </DialogTrigger>
    {open && <EmrDialogShell variant="form" title={<span ref={title} tabIndex={-1} className="inline-flex items-center gap-2">총괄 지시사항{loading && document && <span role="status" aria-label="지시사항을 새로 불러오는 중입니다."><CdsAlertsLoaderIcon aria-hidden="true" className="size-4 motion-safe:animate-spin motion-reduce:animate-none" /></span>}</span>}
      initialFocus={() => title.current} className={`${styles.dialog} ${showFooter ? "" : styles.withoutFooter}`} headerClassName={styles.header} bodyClassName={styles.body} footerClassName={styles.footer}
      closeAriaLabel="총괄 지시사항 닫기" showCloseButton={!saving && !uncertain}
      footer={showFooter ? <><Button variant="ghost" size="sm" disabled={!document?.history.length || loading || saving} onClick={() => setHistory(true)}><ClockIcon />변경 이력</Button>
        <div className="ml-auto flex gap-2"><Button variant="outline" size="sm" disabled={saving || uncertain} onClick={close}>{editable ? "취소" : "닫기"}</Button>
          {editable && <Button pending={saving} size="sm" disabled={loading || loadFailed || saving || emptyError || !!conflicts.length || (!changes.length && !uncertain)} onClick={() => void save()}>{saving ? "적용 중" : uncertain ? "결과 확인" : "적용"}</Button>}</div></> : null}>
      {loading && !document && <div className={styles.loading} role="status" aria-label="지시사항을 불러오는 중입니다."><CdsAlertsLoaderIcon aria-hidden="true" className="size-6 motion-safe:animate-spin motion-reduce:animate-none" /></div>}
      {error && <div className="mb-3 text-sm" role="alert"><p>{error}</p>{loadFailed && <Button variant="outline" size="sm" disabled={loading} onClick={() => { setLoading(true); setLoadFailed(false); setError(null); setRetry(n => n + 1); }}>다시 조회</Button>}</div>}
      {document && !editable && <p className="mb-4 text-sm text-[var(--emr-text-secondary)]">{reasons[document.readOnlyReason ?? "permission_missing"]}</p>}
      {document && <div className={styles.fields}>{fields.map(field => {
        const saved = document?.current.find(item => item.scope === field.scope);
        return <section key={field.scope} className={styles.field} aria-label={instructionScopeLabels[field.scope]}>
          <div className={styles.fieldHeader}>{editable && !savedScopes.has(field.scope) && choices.length > 0
            ? <Select value={field.scope} disabled={locked || !!conflicts.length} onValueChange={value => { if (value) changeScope(field.scope, value as InstructionScope); }}>
              <SelectTrigger size="sm" aria-label="지시 범위" className="h-6 border-0 bg-transparent px-1 shadow-none"><SelectValue>{(value: InstructionScope) => instructionScopeLabels[value]}</SelectValue></SelectTrigger>
              <SelectContent>{[field.scope, ...choices].map(scope => <SelectItem key={scope} value={scope}>{instructionScopeLabels[scope]}</SelectItem>)}</SelectContent>
            </Select>
            : <label htmlFor={`instruction-${field.scope}`}>{instructionScopeLabels[field.scope]}</label>}{editable && <Button variant="ghost" size="icon-sm" className="size-6" disabled={locked || !!conflicts.length} aria-label={`${instructionScopeLabels[field.scope]} 입력란 삭제`} onClick={() => field.text || saved?.instruction ? setConfirm(field.scope) : remove(field.scope)}><CdsActionsXIcon className="size-3.5" /></Button>}</div>
          <Textarea id={`instruction-${field.scope}`} aria-label={instructionScopeLabels[field.scope]} ref={node => { if (node) inputs.current.set(field.scope, node); else inputs.current.delete(field.scope); }} maxLength={5000}
            value={field.text} readOnly={!editable || loading || loadFailed} disabled={saving || uncertain || !!conflicts.length} placeholder="지시사항을 입력해 주세요."
            className={styles.input} onChange={event => { if (locked) return; setFields(current => current.map(item => item.scope === field.scope ? { ...item, text: event.target.value } : item)); }} />
          {saved?.legacy && editable && <p className="text-xs text-muted-foreground">적용하면 이 경구제 지시가 모든 조제 오더에 전달됩니다.</p>}
          {(saved?.createdAt || field.text.length >= 4500) && <div className={styles.metadata}><span>{saved?.createdAt ? `${saved.actorName ?? ""} · ${formatTime(saved.createdAt)}` : ""}</span>{field.text.length >= 4500 && <span>{field.text.length.toLocaleString()} / 5,000</span>}</div>}
        </section>;
      })}
      {deleted.map(scope => <div key={scope} className={styles.deleted}><CdsActionsTrash2Icon className="size-4" /><span>{instructionScopeLabels[scope]} 삭제 예정</span><Button variant="ghost" size="sm" disabled={locked || !!conflicts.length} onClick={() => undo(scope)}><CdsActionsRotateCcwIcon />되돌리기</Button></div>)}
      {emptyError && <p role="alert" className="text-sm">빈 지시는 적용할 수 없습니다. 저장된 지시를 지우려면 입력란 삭제를 눌러 주세요.</p>}
      {editable && choices.length > 0 && <DropdownMenu><DropdownMenuTrigger disabled={locked || !!conflicts.length} render={<Button variant="outline" className={styles.add} />}><CdsActionsPlusIcon className="size-4" />지시 추가</DropdownMenuTrigger><DropdownMenuContent>{choices.map(scope => <DropdownMenuItem key={scope} onClick={() => add(scope)}>{instructionScopeLabels[scope]}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
      </div>}
      {!!conflicts.length && <div className="mt-4 space-y-4" role="alert">{conflicts.map(scope => <section key={scope}><h3 className="font-semibold">{instructionScopeLabels[scope]}</h3><p className="text-xs text-muted-foreground">편집 시작 시: {conflictBefore?.current.find(item => item.scope === scope)?.instruction || "작성된 지시 없음"}</p><div className="my-2 grid gap-3 sm:grid-cols-2"><div><h4>내 변경</h4><p className="whitespace-pre-wrap break-words">{deleted.includes(scope) ? "지시 삭제" : fields.find(field => field.scope === scope)?.text}</p></div><div><h4>최신 지시</h4><p className="whitespace-pre-wrap break-words">{document?.current.find(item => item.scope === scope)?.instruction || "지시 삭제됨"}</p></div></div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => resolve(scope, false)}>내 변경 유지</Button><Button variant="outline" size="sm" onClick={() => resolve(scope, true)}>최신 지시 사용</Button></div></section>)}</div>}
      <Dialog open={confirm !== null} onOpenChange={value => { if (!value) { resolveNavigation(false); setConfirm(null); } }}><EmrConfirmDialogContent finalFocus={() => title.current} title={confirm === "close" ? "작성을 취소하시겠습니까?" : "이 지시를 삭제하시겠습니까?"} description={confirm === "close" ? "적용하지 않은 변경은 저장되지 않습니다." : "저장된 지시는 적용을 눌러야 삭제됩니다."} cancelLabel="계속 작성" confirmLabel={confirm === "close" ? "변경 버리기" : "삭제"} onCancel={() => { resolveNavigation(false); setConfirm(null); }} onConfirm={() => { if (confirm === "close") { resolveNavigation(true); setConfirm(null); finishClose(); } else if (confirm) remove(confirm); }} /></Dialog>
      <OverallInstructionsHistoryDialog open={history} onOpenChange={setHistory} history={document?.history ?? []} />
    </EmrDialogShell>}
  </Dialog>;
}
