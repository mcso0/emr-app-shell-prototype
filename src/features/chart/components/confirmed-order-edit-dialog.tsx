"use client";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { Button } from "@/components/clinical/button";
import { Checkbox } from "@/components/clinical/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/clinical/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/clinical/input";
import { Textarea } from "@/components/clinical/textarea";
import { formatPlanOrderTableUnit } from "../chart-order-table-presentation";
import { getDispenseRequestUnit } from "../dispense-request-quantity";
import { convertDispensingDose, equivalentDispensingQuantity } from "../dispensing-unit-conversion";
import { formatOrderFrequency, formatOrderUnit, getOrderFieldLabel } from "@/lib/clinical/order-display-format";
import type { PlanOrderAuthorityConfig } from "../plan-order-authority-domain";
import { OrderChangeFieldGrid } from "@/features/fulfillment/components/order-change-fields";
import { formatBillingQuantityChange, orderFinancialAmount, previewBillingQuantity, previewDispenseRequestTotal, type BillingQuantityChange } from "../confirmed-order-billing-preview";
import { formatOrderFinancialValue, orderFinancialLabels, confirmedOrderContextSchema, confirmedOrderEditSchema, confirmedOrderErrors, confirmedOrderShortReasonMessage, type ConfirmedOrderClinicalType, type ConfirmedOrderContext, type ConfirmedOrderEditSession, type OrderFinancialValues } from "../confirmed-order-edit-contract";

const dispenseQuantityFields = [
  "doseBasis", "dose", "doseUnit", "frequency", "durationDays",
  "totalOccurrences", "maximumAuthorizedCount", "totalQuantityUnit",
];

function hasDispenseQuantityChange(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  changedFields: string[],
  authority: PlanOrderAuthorityConfig | null,
) {
  const quantityChanges = dispenseQuantityFields.filter(key => changedFields.includes(key));
  if (!quantityChanges.length) return false;
  if (quantityChanges.every(key => key === "dose" || key === "doseUnit") &&
      typeof before.dose === "number" && typeof after.dose === "number" &&
      typeof before.doseUnit === "string" && typeof after.doseUnit === "string" &&
      before.doseUnit !== after.doseUnit) {
    const converted = convertDispensingDose(authority, before.dose, before.doseUnit, after.doseUnit, before.doseBasis);
    if (converted !== null && equivalentDispensingQuantity(converted, after.dose)) return false;
  }
  return true;
}

/** Change summary values use the shared display format (BID, TAB) instead of stored codes. */
function formatChangedFieldValue(key: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value);
  if (key === "frequency") return formatOrderFrequency(raw);
  if (key === "doseUnit" || key === "totalQuantityUnit") return formatOrderUnit(raw);
  return raw;
}

export function ConfirmedOrderEditDialog({ workspaceId, chartId, orderId, name, clinicalType, dispensingAuthority = null, fieldLabels, renderClinical, onClose, onSaved }: {
  workspaceId: string; chartId: string; orderId: string; name: string; clinicalType: ConfirmedOrderClinicalType; fieldLabels?: Record<string, string>;
  dispensingAuthority?: PlanOrderAuthorityConfig | null;
  renderClinical: (inputs: Record<string, unknown>, change: (inputs: Record<string, unknown>) => void, disabled: boolean) => {
    fields: ReactNode;
    dispenseUnit?: ReactNode;
    dispenseMemos?: ReactNode;
  };
  onClose: () => void; onSaved: (context: ConfirmedOrderContext, saved: { clinicalChanged: boolean; billingChange?: string | null }) => void;
}) {
  const [context, setContext] = useState<ConfirmedOrderContext | null>(null);
  const [inputs, setInputs] = useState<Record<string, unknown>>({});
  const [financial, setFinancial] = useState<OrderFinancialValues | null>(null);
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"automatic" | "manual">("automatic");
  const [quantity, setQuantity] = useState("");
  const [editingQuantity, setEditingQuantity] = useState(false);
  const [confirmedQuantity, setConfirmedQuantity] = useState<string | null>(null);
  // A billing quantity typed earlier is never overwritten silently (승욱 12/18).
  const [billingChoice, setBillingChoice] = useState<"recalculate" | "keep" | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [conflict, setConflict] = useState(false);
  const formContentRef = useRef<HTMLDivElement>(null);
  const [billingViewport, setBillingViewport] = useState<{
    dialogHeight: number;
    minimumContentHeight: number;
    verticalPadding: number;
  } | null>(null);
  const adjustmentHintId = useId();
  const billingChoiceId = useId();
  const pending = useRef(false), generation = useRef(0);
  const retry = useRef<{ fingerprint: string; commandId: string } | null>(null);
  const endpoint = `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/confirmed-order-edit`;
  const editSession = useRef<{ id: string; held?: boolean } | null>(null);
  const updateSession = useCallback(async (action: ConfirmedOrderEditSession["action"], sessionId: string, keepalive = false) => {
    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      keepalive,
      body: JSON.stringify({ chartId, orderId, sessionId, action }),
    });
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error ?? "unavailable");
    return body;
  }, [endpoint, chartId, orderId]);
  useEffect(() => {
    const current = ++generation.current;
    const session = editSession.current ??= { id: crypto.randomUUID() };
    void (async () => {
      try {
        const body = await updateSession("begin", session.id);
        if (current !== generation.current) {
          if (generation.current === current + 1 && body.editSessionId === session.id) {
            void updateSession("release", session.id, true).catch(() => {});
          }
          return;
        }
        const parsed = confirmedOrderContextSchema.safeParse(body.context);
        if (!parsed.success) throw new Error("unavailable");
        session.held = body.editSessionId === session.id;
        setContext(parsed.data); setInputs(parsed.data.detailInputs); setFinancial(parsed.data.pendingFinancial ?? parsed.data.financial);
        setMode(parsed.data.actualDispenseMode); setQuantity(parsed.data.actualDispenseQuantity == null ? "" : String(parsed.data.actualDispenseQuantity));
        setEditingQuantity(false); setConfirmedQuantity(null); setReason(""); setBillingChoice(null);
        setBillingViewport(null);
        setError(null); setConflict(false); retry.current = null;
      } catch (cause) {
        if (current === generation.current) {
          setConflict(true);
          setError(confirmedOrderErrors[cause instanceof Error ? cause.message : "unavailable"] ?? confirmedOrderErrors.unavailable);
        }
      } finally {
        if (current === generation.current) setLoading(false);
      }
    })();
    const renew = window.setInterval(() => {
      if (!session.held || pending.current) return;
      void updateSession("renew", session.id).catch(cause => {
        if (current !== generation.current || !session.held || pending.current) return;
        const code = cause instanceof Error ? cause.message : "unavailable";
        if (code === "order_work_on_hold" || code === "order_edit_session_expired" || code === "permission_missing") {
          setConflict(true);
          setError(confirmedOrderErrors[code]);
        }
      });
    }, 60_000);
    const releaseInBackground = () => {
      if (session.held !== false) void updateSession("release", session.id, true).catch(() => {});
    };
    window.addEventListener("pagehide", releaseInBackground);
    return () => {
      generation.current += 1;
      window.clearInterval(renew);
      window.removeEventListener("pagehide", releaseInBackground);
      // A reload replaces this effect immediately with the same session.
      window.setTimeout(() => {
        if (generation.current === current + 1) releaseInBackground();
      }, 0);
    };
  }, [updateSession, reload]);
  const close = async () => {
    if (pending.current || loading) return;
    pending.current = true;
    setClosing(true);
    const session = editSession.current;
    try {
      if (session && session.held !== false) await updateSession("release", session.id, true);
      if (session) session.held = false;
      onClose();
    } catch {
      setError("일시중지를 해제하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      pending.current = false;
      setClosing(false);
    }
  };
  const baseFinancial = context?.pendingFinancial ?? context?.financial;
  const normalizedFinancial = financial && { ...financial, billingName: financial.billingName.trim() };
  const financialPatch = normalizedFinancial && baseFinancial ? Object.fromEntries(
    Object.entries(normalizedFinancial).filter(([key, value]) => value !== baseFinancial[key as keyof OrderFinancialValues]),
  ) : {};
  const changedFields = context ? Object.keys({ ...context.detailInputs, ...inputs }).filter(
    key => JSON.stringify(inputs[key]) !== JSON.stringify(context.detailInputs[key]),
  ) : [];
  const quantityValue = quantity.trim() ? Number(quantity) : null;
  const quantityChanged = Boolean(context && clinicalType === "dispensing" && (
    mode !== context.actualDispenseMode || (mode === "manual" && quantityValue !== context.actualDispenseQuantity)
  ));
  const clinicalChanged = changedFields.length > 0 || quantityChanged;
  const financialChanged = Object.keys(financialPatch).length > 0;
  const changed = clinicalChanged || financialChanged;
  const quantityInputsChanged = Boolean(context && clinicalType === "dispensing" &&
    hasDispenseQuantityChange(context.detailInputs, inputs, changedFields, dispensingAuthority));
  const confirmationKey = JSON.stringify([quantityValue, ...dispenseQuantityFields.map(key => inputs[key])]);
  const manualQuantityValid = quantityValue !== null && Number.isFinite(quantityValue) && quantityValue > 0;
  const needsQuantityConfirmation = mode === "manual" && quantityInputsChanged && confirmedQuantity !== confirmationKey;
  const invalidManualQuantity = clinicalType === "dispensing" && mode === "manual" && !manualQuantityValid;
  const outputs = context?.calculationOutputs ?? {};
  const basis = context?.billingPriceBasis ?? null;
  const quantityFollowsOrder = Boolean(basis && basis !== "per_order" && basis !== "fixed_set" && financial && baseFinancial);
  const quantityTyped = Boolean(financial && baseFinancial && financial.billingQuantity !== baseFinancial.billingQuantity);
  const previewDispenseTotal = clinicalType !== "dispensing" ? null
    : mode === "manual" ? (manualQuantityValid ? quantityValue : null)
    : quantityInputsChanged && context
      ? previewDispenseRequestTotal({ authority: dispensingAuthority, before: context.detailInputs, after: inputs, outputs })
      : context?.actualDispenseQuantity ?? null;
  const weightSnapshot = outputs.weightSnapshot as { valueKg?: unknown } | null | undefined;
  const automaticBillingQuantity = clinicalChanged && quantityFollowsOrder
    ? previewBillingQuantity({ basis, inputs, dispenseTotal: previewDispenseTotal,
      weightKg: typeof weightSnapshot?.valueKg === "number" ? weightSnapshot.valueKg : null })
    : null;
  const billingTypedBefore = quantityFollowsOrder && typeof context?.billingQuantityAuto === "number" &&
    baseFinancial!.billingQuantity !== context.billingQuantityAuto;
  const billingFollows = clinicalChanged && quantityFollowsOrder && !quantityTyped &&
    (automaticBillingQuantity === null || automaticBillingQuantity !== baseFinancial!.billingQuantity);
  const needsBillingChoice = billingFollows && billingTypedBefore;
  const billingRecalculates = billingFollows && (!billingTypedBefore || billingChoice === "recalculate");
  const shownBillingQuantity = billingRecalculates && automaticBillingQuantity !== null ? automaticBillingQuantity : financial?.billingQuantity ?? NaN;
  const billingPreview: BillingQuantityChange | null = billingRecalculates && automaticBillingQuantity !== null && financial && baseFinancial ? {
    beforeQuantity: baseFinancial.billingQuantity, afterQuantity: automaticBillingQuantity,
    beforeAmount: orderFinancialAmount(baseFinancial) ?? 0,
    afterAmount: orderFinancialAmount({ ...financial, billingQuantity: automaticBillingQuantity }) ?? 0,
  } : null;
  const trimmedReasonLength = reason.trim().length;
  const reasonTooShort = trimmedReasonLength > 0 && trimmedReasonLength < 3;
  const saveDisabled = busy || closing || loading || !context || !changed || conflict || (clinicalChanged && (
    reasonTooShort || needsQuantityConfirmation || invalidManualQuantity || (needsBillingChoice && !billingChoice)
  ));
  const requestUnit = formatPlanOrderTableUnit(getDispenseRequestUnit(outputs) ?? dispensingAuthority?.dispenseUnit);
  const theoreticalTotal = outputs.theoreticalTotalQuantity;
  const total = typeof theoreticalTotal === "number" ? theoreticalTotal : context?.detailInputs.totalQuantity;
  const totalUnit = typeof theoreticalTotal === "number"
    ? requestUnit
    : formatPlanOrderTableUnit(typeof context?.detailInputs.totalQuantityUnit === "string" ? context.detailInputs.totalQuantityUnit : null);
  const automaticPending = mode === "automatic" && (quantityInputsChanged || quantityChanged);
  const requestQuantity = mode === "manual" ? quantity : context?.actualDispenseQuantity;
  const totalDisplay = typeof total === "number" ? [total, totalUnit].filter(Boolean).join(" ") : "—";
  const requestDisplay = requestQuantity != null && requestQuantity !== ""
    ? [requestQuantity, requestUnit].filter(Boolean).join(" ") : "—";
  const changeClinicalInputs = (next: Record<string, unknown>) => {
    const original = context?.detailInputs;
    // Daily schedules drop explicit counts during an edit. Restore saved counts
    // if the user restores the original frequency and duration.
    if (clinicalType === "dispensing" && original &&
        next.frequency === original.frequency && next.durationDays === original.durationDays) {
      for (const key of ["totalOccurrences", "maximumAuthorizedCount"]) {
        if (!(key in next) && key in original) next = { ...next, [key]: original[key] };
      }
    }
    setInputs(next);
  };
  const resetAutomaticQuantity = () => {
    setMode("automatic");
    setEditingQuantity(false);
    setQuantity(context?.actualDispenseQuantity == null ? "" : String(context.actualDispenseQuantity));
    setConfirmedQuantity(null);
  };
  const save = async () => {
    if (!context || saveDisabled || pending.current) return;
    const session = editSession.current;
    const content = { orderId, chartId, expectedVersion: context.version, reason,
      ...(session?.held ? { editSessionId: session.id } : {}),
      ...(clinicalChanged ? { clinical: { detailInputs: inputs, detailSchemaVersion: context.detailSchemaVersion, actualDispenseMode: mode, ...(mode === "manual" ? { actualDispenseQuantity: quantityValue } : {}) } } : {}),
      ...(financialChanged || (needsBillingChoice && billingChoice === "keep")
        ? { financial: { ...financialPatch, ...(needsBillingChoice && billingChoice === "keep" ? { billingQuantity: baseFinancial!.billingQuantity } : {}) } } : {}),
    };
    const fingerprint = JSON.stringify(content);
    if (retry.current?.fingerprint !== fingerprint) retry.current = { fingerprint, commandId: crypto.randomUUID() };
    const parsed = confirmedOrderEditSchema.safeParse({ ...content, commandId: retry.current.commandId });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? confirmedOrderErrors.invalid_input); return; }
    pending.current = true; setBusy(true); setError(null); const current = generation.current;
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) });
      const body = await response.json(); if (current !== generation.current) return;
      const result = confirmedOrderContextSchema.safeParse(body.context);
      if (!response.ok || !body.ok || !result.success) {
        if (["revision_conflict", "order_edit_session_expired", "order_work_on_hold"].includes(body.error)) setConflict(true);
        throw new Error(body.error ?? "unavailable");
      }
      if (session) session.held = false;
      const savedFinancial = result.data.pendingFinancial ?? result.data.financial;
      const savedBefore = baseFinancial && orderFinancialAmount(baseFinancial);
      const savedAfter = savedFinancial && orderFinancialAmount(savedFinancial);
      const billingChange = baseFinancial && savedFinancial && savedBefore != null && savedAfter != null &&
        (baseFinancial.billingQuantity !== savedFinancial.billingQuantity || savedBefore !== savedAfter)
        ? formatBillingQuantityChange({ beforeQuantity: baseFinancial.billingQuantity, afterQuantity: savedFinancial.billingQuantity,
          beforeAmount: savedBefore, afterAmount: savedAfter })
        : null;
      onSaved(result.data, { clinicalChanged, billingChange });
    } catch (cause) { if (current === generation.current) setError(confirmedOrderErrors[cause instanceof Error ? cause.message : "unavailable"] ?? confirmedOrderErrors.unavailable); }
    finally { pending.current = false; if (current === generation.current) setBusy(false); }
  };
  const saveLabel = context?.billingStage === "requested" ? "변경 확인 요청" : clinicalChanged ? "수정 후 재확정" : "수정 저장";
  const clinicalFields = context && renderClinical(inputs, changeClinicalInputs, busy || !context.canEditClinical);
  const financialDisabled = busy || !context?.canEditFinancial || context.billingStage === "locked";
  const changeAdjustmentSource = (value: string | null) => {
    if (value !== "none" && value !== "amount" && value !== "percent") return;
    if (!financial || value === (financial.adjustmentSource ?? "none")) return;
    const body = formContentRef.current?.parentElement?.parentElement;
    const popup = body?.parentElement;
    if (body && popup) {
      // Keep the visible rows in place when the adjustment fields and change summary resize.
      const { paddingTop, paddingBottom } = getComputedStyle(body);
      const verticalPadding = parseFloat(paddingTop) + parseFloat(paddingBottom);
      setBillingViewport({
        dialogHeight: popup.offsetHeight,
        minimumContentHeight: Math.ceil(body.scrollTop + body.clientHeight - verticalPadding),
        verticalPadding,
      });
    }
    setFinancial({
      ...financial,
      adjustmentSource: value === "none" ? null : value,
      ...(value === "none" ? { adjustmentAmountKrw: 0, adjustmentPercent: 0 } : {}),
    });
  };
  const releaseBillingScrollSpace = (target: EventTarget) => {
    const content = formContentRef.current;
    const body = content?.parentElement?.parentElement;
    if (!billingViewport?.minimumContentHeight || !content || !body || target !== body) return;
    if (body.scrollTop + body.clientHeight <= content.offsetHeight + billingViewport.verticalPadding) {
      setBillingViewport({ ...billingViewport, minimumContentHeight: 0 });
    }
  };
  return <Dialog open onOpenChange={open => { if (!open) void close(); }}>
    <EmrDialogShell title={`${name} · 오더 수정`} variant="wide-form" showCloseButton={!busy && !closing && !loading}
      style={{ height: billingViewport?.dialogHeight }}
      onScrollCapture={event => releaseBillingScrollSpace(event.target)}
      footerClassName="flex-row"
      secondaryAction={<Button variant="outline" disabled={busy || closing || loading} onClick={() => void close()}>취소</Button>}
      primaryAction={<Button pending={busy} disabled={saveDisabled} onClick={() => void save()}>{busy ? "저장 중" : saveLabel}</Button>}>
      {!context && !error && <p role="status">최신 오더를 불러오는 중…</p>}
      {context && <div style={{ minHeight: billingViewport?.minimumContentHeight }}>
        <div ref={formContentRef} className="space-y-6">
          <fieldset disabled={busy || !context.canEditClinical} className="space-y-3"><legend className="mb-3 text-sm font-semibold">업무 정보</legend>
            {!context.canEditClinical && <p className="text-sm text-muted-foreground">업무 수정 권한이 없습니다.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {clinicalFields?.fields}
              {clinicalType === "dispensing" && <>
                {clinicalFields?.dispenseUnit}
                <label className="grid content-start gap-1.5 text-sm">
                  총량
                  <Input readOnly value={quantityInputsChanged ? "저장 시 자동 계산" : totalDisplay} />
                </label>
                <div className="grid content-start gap-1.5 text-sm sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span>요청 조제량 · {mode === "manual" ? "수동 지정" : "자동 계산"}</span>
                    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                      {editingQuantity && mode === "automatic" ? <Button size="sm" variant="outline" type="button" onClick={resetAutomaticQuantity}>닫기</Button> :
                        !editingQuantity && <Button size="sm" variant="outline" type="button" onClick={() => {
                          if (automaticPending) setQuantity("");
                          setEditingQuantity(true);
                        }}>수동으로 조정</Button>}
                      {mode === "manual" && <Button size="sm" variant="outline" type="button" onClick={resetAutomaticQuantity}>자동 계산으로 되돌리기</Button>}
                    </div>
                  </div>
                  {editingQuantity ? <div className="relative">
                    <Input aria-label="요청 조제량" className={requestUnit ? "pr-20" : undefined} type="number" min="0" step="any" autoFocus
                      aria-invalid={invalidManualQuantity || undefined}
                      value={quantity} onChange={event => {
                        setQuantity(event.target.value);
                        setMode("manual");
                        setConfirmedQuantity(null);
                      }} />
                    {requestUnit && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">{requestUnit}</span>}
                  </div> : <Input aria-label="요청 조제량" readOnly value={automaticPending ? "저장 시 자동 계산" : requestDisplay} />}
                  {invalidManualQuantity && editingQuantity && <p className="text-sm text-destructive">0보다 큰 요청 조제량을 입력해 주세요.</p>}
                  {needsQuantityConfirmation && <div className="space-y-2">
                    <p>처방 조건이 바뀌었습니다. 수동으로 지정한 요청 조제량을 확인해 주세요.</p>
                    <Button variant="outline" type="button" disabled={!manualQuantityValid}
                      onClick={() => setConfirmedQuantity(confirmationKey)}>요청 조제량 확인</Button>
                  </div>}
                </div>
                {clinicalFields?.dispenseMemos}
              </>}
            </div>
          </fieldset>
          {financial && <fieldset disabled={financialDisabled} className="space-y-3"><legend className="mb-3 text-sm font-semibold">청구 정보</legend>
            {(!context.canEditFinancial || context.billingStage === "locked") && <p className="text-sm text-muted-foreground">{context.billingStage === "locked" ? "결제 중·완료된 금액은 수납 정정에서 처리해 주세요." : "청구 수정 권한이 없습니다."}</p>}
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm sm:col-span-2">청구명<Input value={financial.billingName} onChange={e => setFinancial({ ...financial, billingName: e.target.value })} /></label>
              {([['billingQuantity', billingRecalculates ? '청구 수량 · 자동 계산' : '청구 수량'], ['unitPriceKrw', '단가 (원)']] as const).map(([key, label]) => {
                const value = key === "billingQuantity" ? shownBillingQuantity : financial[key];
                return <label key={key} className="grid gap-1.5 text-sm">{label}<Input type="number" step="any"
                  placeholder={key === "billingQuantity" && billingRecalculates && automaticBillingQuantity === null ? "저장 시 자동 계산" : undefined}
                  value={key === "billingQuantity" && billingRecalculates && automaticBillingQuantity === null ? "" : Number.isNaN(value) ? "" : value}
                  onChange={e => setFinancial({ ...financial, [key]: e.target.value === "" ? NaN : Number(e.target.value) })} /></label>;
              })}
              <label className="grid gap-1.5 text-sm">과세 구분<Select disabled={financialDisabled} value={financial.taxClass} onValueChange={value => { if (value === "taxable" || value === "non_taxable") setFinancial({ ...financial, taxClass: value }); }}><SelectTrigger className="w-full" aria-label="과세 구분"><SelectValue>{financial.taxClass === "taxable" ? "과세" : "면세"}</SelectValue></SelectTrigger><SelectContent><SelectItem value="taxable">과세</SelectItem><SelectItem value="non_taxable">면세</SelectItem></SelectContent></Select></label>
              <label className="flex h-[var(--clair-control-height-md)] items-center gap-2 text-sm sm:self-end"><Checkbox disabled={financialDisabled} checked={financial.billingReflectionEnabled} onCheckedChange={checked => setFinancial({ ...financial, billingReflectionEnabled: Boolean(checked) })} />청구에 반영</label>
              <label className="grid gap-1.5 text-sm">
                할인·할증 방식
                <Select disabled={financialDisabled} value={financial.adjustmentSource ?? "none"} onValueChange={changeAdjustmentSource}>
                  <SelectTrigger className="w-full" aria-label="할인·할증 방식">
                    <SelectValue>{financial.adjustmentSource === "amount" ? "금액" : financial.adjustmentSource === "percent" ? "비율" : "없음"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">없음</SelectItem>
                    <SelectItem value="amount">금액</SelectItem>
                    <SelectItem value="percent">비율</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              {financial.adjustmentSource && <div className="grid gap-1.5">
                <label className="grid gap-1.5 text-sm">{financial.adjustmentSource === "amount" ? "할인·할증 (원)" : "할인·할증 (%)"}<Input aria-describedby={adjustmentHintId} type="number" step={financial.adjustmentSource === "amount" ? "1" : "any"} value={(financial.adjustmentSource === "amount" ? financial.adjustmentAmountKrw : financial.adjustmentPercent) || 0} onChange={e => setFinancial({ ...financial, [financial.adjustmentSource === "amount" ? "adjustmentAmountKrw" : "adjustmentPercent"]: e.target.value === "" ? NaN : Number(e.target.value) })} /></label>
                <p id={adjustmentHintId} className="text-xs text-muted-foreground">할인은 음수, 할증은 양수로 입력해 주세요.</p>
              </div>}
            </div>
            {needsBillingChoice && <div className="space-y-2 rounded-[var(--radius-control)] bg-[var(--emr-surface-muted)] px-3 py-2 text-sm">
              <p id={billingChoiceId}>청구 수량을 직접 고친 오더입니다. 처방이 바뀌었으니 청구 수량을 어떻게 할지 골라 주세요.</p>
              <RadioGroup orientation="horizontal" aria-labelledby={billingChoiceId} value={billingChoice}
                onValueChange={value => { if (value === "recalculate" || value === "keep") setBillingChoice(value); }}>
                <RadioGroupItem value="recalculate">새 수량으로 다시 계산</RadioGroupItem>
                <RadioGroupItem value="keep">지금 금액 유지</RadioGroupItem>
              </RadioGroup>
            </div>}
            {billingPreview && <OrderChangeFieldGrid label="청구 변경" fields={[
              { key: "billingQuantity", label: "청구 수량", before: String(billingPreview.beforeQuantity), after: String(billingPreview.afterQuantity) },
              ...(billingPreview.beforeAmount !== billingPreview.afterAmount ? [{ key: "amount", label: "청구 금액",
                before: `${billingPreview.beforeAmount.toLocaleString("ko-KR")}원`, after: `${billingPreview.afterAmount.toLocaleString("ko-KR")}원` }] : []),
            ]} />}
            {billingRecalculates && automaticBillingQuantity === null && <p className="text-xs text-muted-foreground">처방에 맞춰 저장할 때 청구 수량을 다시 계산합니다.</p>}
          </fieldset>}
          {changed && <section className="rounded-lg border p-3 text-sm" aria-label="변경 내용"><h3 className="mb-2 font-medium">변경 내용</h3>
            {clinicalChanged && <><p>업무 내용 변경을 담당자에게 전달합니다. 기존 수행 기록은 보존합니다.</p>{changedFields.map(key => <p key={key}>{fieldLabels?.[key] ?? getOrderFieldLabel(key)}: {formatChangedFieldValue(key, context.detailInputs[key])} → {formatChangedFieldValue(key, inputs[key])}</p>)}</>}
            {Object.entries(financialPatch).map(([key, value]) => <p key={key}>{orderFinancialLabels[key as keyof OrderFinancialValues]}: {formatOrderFinancialValue(baseFinancial?.[key as keyof OrderFinancialValues])} → {formatOrderFinancialValue(value)}</p>)}
            {billingPreview && <p>청구: {formatBillingQuantityChange(billingPreview)}</p>}
            {needsBillingChoice && billingChoice === "keep" && <p>청구 수량은 지금 값({baseFinancial?.billingQuantity})을 유지합니다.</p>}
            {quantityChanged && <p>요청 조제량: {context.actualDispenseQuantity ?? "—"} ({context.actualDispenseMode === "manual" ? "수동 지정" : "자동 계산"}) → {mode === "manual" ? `${quantity || "—"} (수동 지정)` : "자동 계산"}</p>}
            {!clinicalChanged && <p>{clinicalType === "dispensing" || clinicalType === "treatment" ? "조제·처치" : "검사 오더"} 변경 안내는 보내지 않습니다.</p>}
            {context.billingStage === "requested" && <p className="mt-2">수납 담당자가 확인하기 전에는 기존 청구금액을 유지합니다.</p>}
            {context.taskStatus === "complete" && clinicalChanged && <p className="mt-2">새 작업을 요청합니다. 수행기록만 바로잡으려면 지시서의 기록 정정을 이용해 주세요.</p>}
          </section>}
          {changed && <label className="grid gap-1.5 text-sm">수정 사유 (선택 입력)
            <Textarea maxLength={500} value={reason} disabled={busy}
              onChange={e => setReason(e.target.value)} placeholder={clinicalChanged ? "적으면 담당자에게 변경 내용과 함께 전달됩니다." : undefined}
              aria-invalid={clinicalChanged && reasonTooShort ? true : undefined} />
            {clinicalChanged && reasonTooShort && <span className="text-xs text-muted-foreground">{confirmedOrderShortReasonMessage}</span>}
          </label>}
        </div>
      </div>}
      {error && <div role="alert" className="mt-4 space-y-2 text-sm"><p>{error}</p>{(!context || conflict) && <Button variant="outline" disabled={busy} onClick={() => { setLoading(true); setReload(n => n + 1); }}>{conflict ? "입력을 버리고 최신 내용 조회" : "다시 조회"}</Button>}</div>}
    </EmrDialogShell>
  </Dialog>;
}
