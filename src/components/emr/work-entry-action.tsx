"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CdsNavigationChevronDownIcon } from "@/components/cds-icons/navigation";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/clinical/textarea";
import { Badge } from "@/components/ui/badge";
import { EmrDialogShell } from "./dialog-shell";

export type EmrWorkEntryActionProps = {
  mode: "claim" | "start" | "takeover" | "blocked";
  scopeKey: string;
  authorityKey: string;
  assigneeName?: string | null;
  context?: ReactNode;
  /**
   * Structured claim/takeover summary: who the work moves from and to, and which work.
   * Preferred over a free-form `context` box so every module shows the same layout.
   */
  assignment?: EmrWorkEntryAssignment;
  /** Unboxed content shown before the takeover reason field. */
  children?: ReactNode;
  busy?: boolean;
  error?: string | null;
  description?: string;
  size?: "sm" | "default";
  menuAction?: { label: string; triggerLabel: string; onSelect: () => void };
  onConfirm?: (reason: string) => Promise<boolean | "review_required">;
  onEntered?: () => void;
};

export type EmrWorkEntryAssignment = {
  /** Current assignee; empty means 담당자 미지정. */
  from?: string | null;
  /** Signed-in user's name, shown as "이름(나)". */
  actorName?: string | null;
  /** Work kind badge, e.g. 조제·처치·임상병리·영상. */
  kind: string;
  /** Order names. One shows inline; several show as "업무 N건" with a list. */
  items: readonly string[];
  patientName?: string | null;
};

/** Info box of the claim/takeover dialog: 담당자 from → me, 업무 [kind] order · patient. */
export function EmrWorkEntryAssignmentSummary({ from, actorName, kind, items, patientName }: EmrWorkEntryAssignment) {
  const me = actorName?.trim() ? `${actorName.trim()}(나)` : "나";
  const single = items.length === 1;
  return (
    <dl className="mb-4 last:mb-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-lg border border-border px-4 py-3 text-sm">
      <dt className="text-[var(--emr-text-tertiary)]">담당자</dt>
      <dd className="min-w-0 break-words">
        <span className={from?.trim() ? undefined : "text-[var(--emr-text-tertiary)]"}>{from?.trim() || "미지정"}</span>
        <span className="text-[var(--emr-text-tertiary)]">{" → "}</span>
        <span className="font-semibold">{me}</span>
      </dd>
      <dt className="text-[var(--emr-text-tertiary)]">업무</dt>
      <dd className="min-w-0 break-words">
        <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <Badge variant="secondary">{kind}</Badge>
          <span className="font-medium">{single ? items[0] : `${items.length}건`}</span>
          {patientName?.trim() ? <span className="text-[var(--emr-text-secondary)]">· {patientName.trim()}</span> : null}
        </span>
        {!single && items.length ? (
          <ul aria-label="대상 오더" className="mt-2 max-h-[min(7rem,20dvh)] list-disc space-y-1 overflow-y-auto pl-5 text-[var(--emr-text-secondary)]">
            {items.map((item, index) => <li key={`${item}-${index}`} className="break-words">{item}</li>)}
          </ul>
        ) : null}
      </dd>
    </dl>
  );
}

export function EmrWorkEntryTrigger({ label, disabled, onClick, size = "sm", menuAction }: Pick<EmrWorkEntryActionProps, "size" | "menuAction"> & {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return menuAction ? (
    <ButtonGroup aria-label="업무 액션">
      <Button size={size} disabled={disabled} onClick={onClick}>
        {label}
      </Button>
      <ButtonGroupSeparator />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size={size === "sm" ? "icon-sm" : "icon"} aria-label={menuAction.triggerLabel} disabled={disabled} />}>
          <CdsNavigationChevronDownIcon className="size-3" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={disabled} onClick={menuAction.onSelect}>{menuAction.label}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  ) : <Button size={size} disabled={disabled} onClick={onClick}>{label}</Button>;
}

/** Confirmation UI only; callers retain their existing assignment and execution commands. */
export function EmrWorkEntryAction(props: EmrWorkEntryActionProps) {
  return <WorkEntryAction key={props.scopeKey} {...props} />;
}

function WorkEntryAction({ mode, authorityKey, assigneeName, context, assignment, children, busy, error, description, size, menuAction, onConfirm, onEntered }: EmrWorkEntryActionProps) {
  const [openedAuthority, setOpenedAuthority] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  const inputId = useId();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const stale = openedAuthority !== null && openedAuthority !== authorityKey;
  const saving = busy || submitting;
  const label = mode === "start" ? "업무 시작하기" : "담당하기";
  const confirmLabel = mode === "takeover" ? "담당 변경" : label;
  const close = () => { if (!pending.current && !busy) setOpenedAuthority(null); };
  const submit = async () => {
    if (pending.current || busy || stale) return;
    if (mode === "blocked") { close(); return; }
    if (!onConfirm || (mode === "takeover" && !reason.trim())) return;
    pending.current = true; setSubmitting(true); setFailure(null);
    try {
      const result = await onConfirm(reason.trim());
      if (!mounted.current) return;
      if (result === "review_required") setOpenedAuthority(null);
      else if (result) {
        setOpenedAuthority(null); setReason(""); onEntered?.();
        // Same completion wording as the queue's lifecycle actions.
        if (mode === "claim") toast.success("담당자로 지정되었습니다.");
        else if (mode === "takeover") toast.success("담당자를 변경했습니다.");
      }
      else setFailure("처리하지 못했습니다. 담당 상태를 확인한 뒤 다시 시도해 주세요.");
    } catch {
      if (mounted.current) setFailure("연결을 확인한 뒤 다시 시도해 주세요. 입력한 사유는 유지됩니다.");
    } finally {
      pending.current = false;
      if (mounted.current) setSubmitting(false);
    }
  };
  const open = () => { setOpenedAuthority(authorityKey); setFailure(null); };
  return <>
    <EmrWorkEntryTrigger label={label} size={size} disabled={saving} onClick={open} menuAction={menuAction} />
    <Dialog open={openedAuthority !== null} onOpenChange={(open) => { if (!open) close(); }}>
      <EmrDialogShell variant={mode === "takeover" ? "form" : "confirm"}
        title={mode === "start" ? "업무를 시작하시겠습니까?" : mode === "takeover" ? "담당자를 변경하시겠습니까?" : mode === "blocked" ? "담당 상태를 확인해 주세요" : "이 업무를 담당하시겠습니까?"}
        description={description ?? (mode === "start" ? "현재 담당자로 업무를 진행합니다." : mode === "takeover" ? `${assigneeName ?? "다른 담당자"}님이 담당하는 업무입니다. 변경 사유는 요청 수의사에게 전달됩니다.` : mode === "blocked" ? (assigneeName ? `${assigneeName}의 담당 변경 또는 인계가 필요합니다.` : "이 업무의 담당 권한을 확인해 주세요.") : "나를 담당자로 지정하고 업무 화면을 엽니다. 실제 업무는 아직 시작하지 않습니다.")}
        secondaryAction={<Button variant="outline" disabled={saving} onClick={close}>{mode === "blocked" ? "닫기" : "취소"}</Button>}
        primaryAction={mode === "blocked" ? undefined : <Button pending={saving} disabled={saving || stale || (mode === "takeover" && !reason.trim())} onClick={() => void submit()}>{saving ? "처리 중" : confirmLabel}</Button>}>
        {assignment && mode !== "blocked" && <EmrWorkEntryAssignmentSummary {...assignment} />}
        {context && <div className="mb-4 rounded-lg border border-border px-4 py-3 text-sm">{context}</div>}
        {children}
        {mode === "takeover" && <><label htmlFor={inputId} className="mb-2 block text-sm font-medium">담당 변경 사유</label><Textarea id={inputId} maxLength={1000} value={reason} disabled={saving} onChange={event => setReason(event.target.value)} /></>}
        {(stale || error || failure) && <p role="alert" className="mt-3 text-sm text-destructive">{stale ? "업무 내용이나 담당자가 변경되었습니다. 창을 닫고 최신 상태를 확인해 주세요." : error || failure}</p>}
      </EmrDialogShell>
    </Dialog>
  </>;
}
