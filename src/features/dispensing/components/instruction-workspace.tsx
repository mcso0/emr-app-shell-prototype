"use client";


import { OralInstructionInfobar } from "./oral-instruction-infobar";
import { TaskInstructionReview } from "@/features/fulfillment/components/task-instruction-review";
import { orderChangeReviewKey, useRerequestReviewOnEntry } from "@/features/fulfillment/use-rerequest-review-on-entry";
import { EmrContentLoadingState } from "@/components/emr/empty-state";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrSidePanelStateIcon } from "@/components/emr/side-panel-state-icon";
import { useId, useState } from "react";
import { useAuthClient } from "@/features/auth/auth-client";
import { Textarea } from "@/components/clinical/textarea";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import { CdsActionsCheckCircleIcon, CdsActionsCheckIcon } from "@/components/cds-icons/actions-and-controls";
import { CdsContentLink2Icon } from "@/components/cds-icons/content-and-editor";
import { CdsFilesFileTextIcon } from "@/components/cds-icons/files-and-layout";
import { CdsNavigationChevronDownIcon } from "@/components/cds-icons/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RadioGroup, RadioGroupItem } from "@/components/clinical/radio-group";
import { EmrInstructionOutputMenu } from "@/components/emr/instruction-header-stack";
import { Dialog } from "@/components/ui/dialog";
import { EmrWorkEntryAction, EmrWorkEntryTrigger } from "@/components/emr/work-entry-action";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { ExecutionResultDialog } from "@/features/fulfillment/components/execution-result-dialog";
import { instructionCompletionConfirmation, isInstructionAwaitingFinalCompletion, isLastOpenInstructionItem } from "@/features/fulfillment/instruction-contract";
import { cn } from "@/lib/utils";
import { createInstructionView, formatInstructionHistoryChanges, getOrderRerequestChanges, getInstructionStatusLabel, hasPendingInstructionRerequest, isAssignedInstructionRerequest, isWaitingInstruction } from "../instruction-view-model";
import type { FulfillmentInstructionController } from "../use-fulfillment-instruction";
import { InstructionDocumentTable, getInstructionRouteGroups, type InstructionRouteFilter } from "./instruction-document-table";
import { useOrderChangeReveal } from "@/features/fulfillment/use-order-change-reveal";
import { InstructionRevisionHistoryDialog, collectInstructionSnapshots, collectOrderChangeReasons } from "./instruction-revision-history";

type Props = {
  controller: FulfillmentInstructionController;
  onChanged: () => void;
  workspaceId: string;
  prework?: boolean;
  inDocumentToolbar?: boolean;
  onEntered?: () => void;
  onCompletionOpenChange?: (open: boolean) => void;
  /** Patient shown in the claim dialog summary. */
  patientName?: string | null;
};

const disabledCompletionGroupClass = cn(
  "rounded-lg bg-[var(--emr-surface-disabled)] outline-1 -outline-offset-1 outline-border",
  "[&>[data-button-group-segment]:disabled]:bg-transparent",
  "[&>[data-button-group-segment]:disabled]:text-[color:var(--emr-text-tertiary)]",
  "[&>[data-button-group-segment]:disabled]:opacity-100",
  "[&>[data-slot=button-group-divider]]:bg-border",
);

function CompletionConfirmation(props: Props & { itemId?: string; open: boolean; onClose: () => void }) {
  return props.open && props.controller.document
    ? <CompletionFlow key={`${props.workspaceId}:${props.controller.document.rootTaskId}:${props.itemId ?? "all"}`} {...props} />
    : null;
}

function CompletionFlow({ controller, itemId, onClose, onChanged }: Props & { itemId?: string; onClose: () => void }) {
  const document = controller.document;
  if (!document) return null;
  const confirmation = instructionCompletionConfirmation(document, itemId);
  const busy = controller.busy || controller.loading;
  const canComplete = !document.finalized && (itemId ? document.items.some((item) => item.id === itemId && item.canComplete) : document.canCompleteAll);
  // The last open item of a set offers to finish the whole task in the same step.
  const lastItem = isLastOpenInstructionItem(document, itemId);
  const workLabel = document.queueType === "treatment" ? "처치" : "조제";
  const run = async (command: { action: "complete"; itemId: string } | { action: "complete_all" }) => {
    if (await controller.mutate(command)) {
      onClose(); onChanged();
    }
  };
  return (
    <Dialog open onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <EmrDialogShell
        title={lastItem ? `마지막 항목입니다. ${workLabel}를 완료하시겠습니까?` : confirmation.title}
        description={lastItem
          ? `${workLabel} 완료를 누르면 이 항목과 ${workLabel} 업무가 함께 완료됩니다. 검수나 포장이 남았다면 이 항목만 완료해 주세요.`
          : confirmation.description}
        secondaryAction={lastItem && itemId ? (
          <>
            <Button variant="outline" disabled={busy} onClick={onClose}>취소</Button>
            <Button variant="outline" disabled={busy || !canComplete} onClick={() => run({ action: "complete", itemId })}>이 항목만 완료</Button>
          </>
        ) : <Button variant="outline" disabled={busy} onClick={onClose}>취소</Button>}
        primaryAction={<Button pending={controller.busy} disabled={busy || !canComplete} onClick={() => run(lastItem || !itemId ? { action: "complete_all" } : { action: "complete", itemId })}>
          {controller.busy ? "저장 중" : lastItem ? `${workLabel} 완료` : "완료"}
        </Button>}
      >
        {controller.error && <p role="alert" className="text-sm text-destructive">{controller.error}</p>}
      </EmrDialogShell>
    </Dialog>
  );
}

function ReopenConfirmation({ controller, onChanged, onClose, initialItemId }: Props & { onClose: () => void; initialItemId?: string }) {
  const document = controller.document!;
  const items = document.items.filter(item => item.status === "completed" && item.canReopen);
  const labelId = useId();
  const [revision] = useState(document.revision);
  const [itemId, setItemId] = useState(initialItemId ?? (items.length === 1 ? items[0].id : ""));
  const stale = revision !== document.revision;
  const busy = controller.busy || controller.loading;
  const canSubmit = !busy && !stale && items.some(item => item.id === itemId);
  const canClose = !busy || Boolean(controller.error);
  // Opened from a row: the dialog speaks about that one item only and offers no other choice.
  const rowItem = initialItemId ? items.find(item => item.id === initialItemId) : undefined;

  return <Dialog open onOpenChange={open => { if (!open && canClose) onClose(); }}>
    <EmrDialogShell variant={document.isSet && !rowItem ? "form" : "confirm"}
      title={rowItem ? `${rowItem.name} 완료를 취소하시겠습니까?` : "진행 중으로 변경하시겠습니까?"}
      description={rowItem
        ? document.finalized
          ? `이 항목과 ${document.queueType === "treatment" ? "처치" : "조제"} 업무가 진행중으로 돌아갑니다.`
          : "이 항목만 진행중으로 돌아갑니다."
        : document.isSet ? "선택한 항목만 다시 진행합니다. 기존 수행기록은 유지됩니다." : "기존 수행기록은 유지됩니다."}
      showCloseButton={canClose}
      secondaryAction={<Button variant="outline" disabled={!canClose} onClick={onClose}>{rowItem ? "닫기" : "취소"}</Button>}
      primaryAction={<Button pending={controller.busy} disabled={!canSubmit} onClick={async () => {
        if (await controller.mutate({ action: "reopen", itemId }, onClose)) {
          onClose();
          onChanged();
        }
      }}>{controller.busy ? "저장 중" : rowItem ? "완료 취소" : "진행 중으로 변경"}</Button>}>
      {document.isSet && !rowItem ? (
        <RadioGroup aria-label="다시 진행할 항목" value={itemId} disabled={busy || stale}
          onValueChange={value => setItemId(String(value))}
          className="max-h-[min(12rem,30dvh)] overflow-y-auto p-1">
          {items.map((item, index) => (
            <RadioGroupItem key={item.id} value={item.id} className="flex min-w-0 items-center gap-2 text-sm" aria-labelledby={`${labelId}-${index}`}>
              <span id={`${labelId}-${index}`} className="min-w-0 break-words">{item.name}</span>
            </RadioGroupItem>
          ))}
        </RadioGroup>
      ) : rowItem ? null : <p className="break-words text-sm font-medium">{document.name}</p>}
      {(stale || controller.error) && <p role="alert" className="mt-3 text-sm text-destructive">
        {stale ? "업무 상태가 변경되었습니다. 창을 닫고 최신 상태를 확인해 주세요." : controller.error}
      </p>}
    </EmrDialogShell>
  </Dialog>;
}

export function InstructionActions(props: Props) {
  const document = props.controller.document;
  return <InstructionActionsContent
    key={`${props.workspaceId}:${document?.rootTaskId}:${document?.queueType}:${document?.pauseReason ?? ""}`}
    {...props}
  />;
}

function InstructionActionsContent({ controller, onChanged, workspaceId, prework = false, inDocumentToolbar = false, onEntered, onCompletionOpenChange, patientName }: Props) {
  const { session } = useAuthClient();
  const actorUserId = session && "userId" in session ? session.userId : null;
  const actorName = controller.assignees.find((person) => person.userId === actorUserId)?.displayName ?? null;
  const [takeover, setTakeover] = useState(false);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [reopen, setReopen] = useState(false);
  const document = controller.document;
  const assignedRerequest = !prework && Boolean(document && isAssignedInstructionRerequest(document));
  const changeKey = orderChangeReviewKey(controller.instructionReview?.reviews ?? []);
  useRerequestReviewOnEntry(assignedRerequest && document?.canStart && !controller.loading && changeKey ? `${workspaceId}:${changeKey}` : "",
    () => controller.openRerequestReview?.(onChanged));

  if (!document) return null;
  const busy = controller.busy || controller.loading;
  const workLabel = document.queueType === "dispensing" ? "조제" : "처치";
  const completionLabel = `${workLabel} 완료`;
  if (document.pauseReason) {
    return <ButtonGroup aria-label={`${completionLabel} 보조 작업`} className={disabledCompletionGroupClass}>
      <Button type="button" size="sm" variant="outline" disabled>
        <CdsActionsCheckCircleIcon data-icon="inline-start" aria-hidden="true" />
        {completionLabel}
      </Button>
      <ButtonGroupSeparator />
      <Button type="button" size="icon-sm" aria-label="업무 상태 변경" disabled>
        <CdsNavigationChevronDownIcon className="size-3" aria-hidden="true" />
      </Button>
    </ButtonGroup>;
  }
  if (assignedRerequest) {
    return document.canStart ? (
      <Button size="sm" disabled={busy} onClick={() => controller.openRerequestReview?.(onChanged)}>
        업무 이어가기
      </Button>
    ) : null;
  }
  const continuingRerequest = Boolean(document.firstStartedAt) && hasPendingInstructionRerequest(document);
  const entryMode = document.canClaim ? "claim" : document.canTakeover ? "takeover" : document.canStart ? "start" : "blocked";
  const claimStartsWork = isWaitingInstruction(document);
  const claimIntent = { action: "claim" as const, ...(claimStartsWork ? { startWork: true as const } : {}) };
  const openCompletion = () => {
    setConfirm(true);
    onCompletionOpenChange?.(true);
  };
  const canReopen = !prework && document.items.some(item => item.status === "completed" && item.canReopen);
  const canUnassign = !prework && !document.finalized && document.canUnassign;
  const showStatusMenu = canReopen || canUnassign;
  const canComplete = !document.finalized && document.canCompleteAll;
  const primaryCompletion = canComplete && !document.canClaim;
  const splitCompletion = inDocumentToolbar && canComplete && showStatusMenu;
  const separateStatus = !inDocumentToolbar || document.finalized;
  const completionMenuAction = canComplete
    ? { label: completionLabel, triggerLabel: "완료 메뉴 열기", onSelect: openCompletion }
    : undefined;
  const enterWork = () => {
    onChanged();
    onEntered?.();
  };
  const rerequestContinuation = continuingRerequest ? {
    label: document.queueType === "dispensing" ? "확인하고 조제 계속" : "확인하고 처치 계속",
    onSuccess: enterWork,
  } : undefined;
  const change = async (action: "claim" | "start" | "resume" | "unassign") => {
    const intent = action === "claim" ? claimIntent : { action };
    const entersWork = action === "claim" || action === "start";
    const continuing = !prework && (action === "start" || (action === "claim" && claimStartsWork));
    if (await controller.mutate(intent, undefined, continuing ? rerequestContinuation : undefined)) {
      if (entersWork) enterWork();
      else onChanged();
    }
  };
  const statusMenu = showStatusMenu ? (
    <DropdownMenu>
      <DropdownMenuTrigger render={splitCompletion || separateStatus ? (
        <Button type="button" size="icon-sm" variant={splitCompletion && primaryCompletion ? "default" : "ghost"}
          className={splitCompletion ? "rounded-r-lg" : document.finalized ? "text-[var(--emr-status-success-text)] hover:bg-[var(--emr-status-success-hover-bg)]" : undefined} aria-label="업무 상태 변경" disabled={busy} />
      ) : (
        <Button type="button" size="icon-sm" variant="outline" aria-label="업무 상태 변경" disabled={busy} />
      )}>
        <CdsNavigationChevronDownIcon className="size-3" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-max">
        {canReopen && <DropdownMenuItem onClick={() => setReopen(true)}>
          {document.finalized ? "진행 중으로 변경" : "완료 항목 다시 진행"}
        </DropdownMenuItem>}
        {canUnassign && <DropdownMenuItem onClick={() => void change("unassign")}>담당 취소</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;
  const completionContent = (
    <>
      {inDocumentToolbar ? <CdsActionsCheckCircleIcon data-icon="inline-start" aria-hidden="true" /> : null}
      {completionLabel}
    </>
  );
  return (
    <>
      {!prework && !inDocumentToolbar && document.mainAssigneeName ? (
        <span className="text-sm text-muted-foreground">
          {document.mainAssigneeName}
        </span>
      ) : null}
      {prework && entryMode === "start" ? (
        <EmrWorkEntryTrigger size="default" label="업무 시작하기" disabled={busy} onClick={() => void change("start")} menuAction={completionMenuAction} />
      ) : prework ? <EmrWorkEntryAction
        size="default"
        menuAction={completionMenuAction}
        scopeKey={`${workspaceId}:${document.rootTaskId}:${document.queueType}`}
        authorityKey={document.revision}
        mode={entryMode}
        assigneeName={document.mainAssigneeName}
        busy={busy} error={controller.error}
        description={entryMode === "claim" && claimStartsWork
          ? `나를 담당자로 지정하고 바로 ${workLabel}를 시작합니다.`
          : entryMode === "takeover"
            ? `담당을 변경하고 바로 ${workLabel}를 시작합니다. 변경 사유는 요청 수의사에게 전달됩니다.`
            : undefined}
        assignment={{
          from: entryMode === "claim" ? null : document.mainAssigneeName,
          actorName,
          kind: workLabel,
          items: document.items.map((item) => item.name),
          patientName,
        }}
        onConfirm={entryMode === "blocked" ? undefined : async (reason) => {
          const intent = entryMode === "claim" ? claimIntent
            : { action: "takeover" as const, startWork: true as const, reason };
          let reviewRequired = false;
          const continuation = entryMode === "claim" && claimStartsWork ? rerequestContinuation : undefined;
          const succeeded = await controller.mutate(intent, () => { reviewRequired = true; }, continuation);
          if (succeeded) onChanged();
          return reviewRequired ? "review_required" : succeeded;
        }}
        onEntered={onEntered}
      />
      : null}
      {!prework && document.canClaim ? (
        <Button size="sm" disabled={busy} onClick={() => void change("claim")}>
          {continuingRerequest && claimStartsWork ? "업무 계속하기" : "담당하기"}
        </Button>
      ) : null}
      {!prework && document.canTakeover ? <Button size="sm" disabled={busy} onClick={() => setTakeover(true)}>담당하기</Button> : null}
      <Dialog open={takeover} onOpenChange={(open) => { if (!busy) setTakeover(open); }}>
        <EmrDialogShell variant="form" title="담당자를 변경하시겠습니까?"
          description={`해당 업무는 ${document.mainAssigneeName ?? "다른 담당자"}님이 담당자로 지정된 업무입니다. 담당을 변경하고 ${continuingRerequest ? "업무를 이어갑니다." : "바로 업무를 시작합니다."} 요청 수의사에게 사유가 전달됩니다.`}
          secondaryAction={<Button variant="outline" disabled={busy} onClick={() => setTakeover(false)}>취소</Button>}
          primaryAction={<Button pending={controller.busy} disabled={busy || !reason.trim() || !document.canTakeover} onClick={async () => {
            if (await controller.mutate({ action: "takeover", startWork: true, reason: reason.trim() }, () => setTakeover(false))) {
              setTakeover(false); setReason(""); onChanged(); onEntered?.();
            }
          }}>{controller.busy ? "저장 중" : "담당하기"}</Button>}>
          <label className="mb-2 block text-sm font-medium" htmlFor="takeover-reason">담당 변경 사유</label>
          <Textarea id="takeover-reason" value={reason} maxLength={1000} disabled={busy} onChange={(event) => setReason(event.target.value)} />
          {controller.error && <p role="alert" className="mt-2 text-sm text-destructive">{controller.error}</p>}
        </EmrDialogShell>
      </Dialog>
      {!prework && document.canStart ? (
        <Button size="sm" disabled={busy} onClick={() => void change("start")}>
          {continuingRerequest ? "업무 계속하기" : document.queueType === "dispensing" ? "조제 시작" : "처치 시작"}
        </Button>
      ) : null}
      {document.canResume ? (
        <Button size="sm" disabled={busy} onClick={() => void change("resume")}>
          재개
        </Button>
      ) : null}
      {!prework && canComplete ? (splitCompletion ? (
        <ButtonGroup
          aria-label={`${completionLabel} 보조 작업`}
          className={cn(
            "shrink-0",
            !primaryCompletion && "rounded-lg border border-border bg-card",
            busy && disabledCompletionGroupClass,
          )}
        >
          <Button size="sm" variant={primaryCompletion ? "default" : "outline"} className="rounded-l-lg" disabled={busy} onClick={openCompletion}>
            {completionContent}
          </Button>
          <ButtonGroupSeparator className={primaryCompletion ? undefined : "border-border"} />
          {statusMenu}
        </ButtonGroup>
      ) : (
        <Button size="sm" variant={primaryCompletion ? "default" : "outline"} disabled={busy} onClick={openCompletion}>
          {completionContent}
        </Button>
      )) : null}
      {!splitCompletion && (separateStatus && statusMenu ? (
        // A finished task reads as a status, in the success tone the completed row buttons use.
        <ButtonGroup aria-label="업무 상태" data-finalized={document.finalized || undefined}
          className={cn("shrink-0 items-center rounded-md border",
            document.finalized
              ? "border-[var(--emr-status-success-border)] bg-[var(--emr-status-success-bg)] text-[var(--emr-status-success-text)]"
              : "border-border bg-card")}>
          <span className="flex items-center gap-1 px-2 text-sm">
            {document.finalized ? <CdsActionsCheckIcon className="size-4" aria-hidden="true" /> : null}
            {getInstructionStatusLabel(document)}
          </span>
          <ButtonGroupSeparator className={document.finalized ? "border-[var(--emr-status-success-border)]" : "border-border"} />
          {statusMenu}
        </ButtonGroup>
      ) : document.finalized ? (
        <span className="flex h-7 items-center gap-1 rounded-md border border-[var(--emr-status-success-border)] bg-[var(--emr-status-success-bg)] px-2 text-sm text-[var(--emr-status-success-text)]">
          <CdsActionsCheckIcon className="size-4" aria-hidden="true" />완료
        </span>
      ) : statusMenu)}
      {reopen && <ReopenConfirmation controller={controller} workspaceId={workspaceId} onChanged={onChanged} onClose={() => setReopen(false)} />}
      <CompletionConfirmation
        controller={controller}
        workspaceId={workspaceId}
        onChanged={onChanged}
        open={confirm}
        onClose={() => { setConfirm(false); onCompletionOpenChange?.(false); }}
      />
    </>
  );
}

export function InstructionBody({
  controller,
  focusedItemId,
  onChanged,
  workspaceId,
  routeFilter,
  onRouteFilterChange,
}: Props & {
  focusedItemId?: string;
  routeFilter?: InstructionRouteFilter;
  /** Lets "수정된 오더 보기" switch to 전체 when the 경구제/기타 tab hides a changed item. */
  onRouteFilterChange?: (filter: InstructionRouteFilter) => void;
}) {
  const [completion, setCompletion] = useState<{ itemId: string; revision: string } | null>(null);
  const [reopenItemId, setReopenItemId] = useState<string | null>(null);
  const [historyItemIds, setHistoryItemIds] = useState<readonly string[] | null | undefined>(
    undefined,
  );
  const [executionHistory, setExecutionHistory] = useState(false);
  const { session } = useAuthClient();
  const actorUserId = session && "userId" in session ? session.userId : null;
  const [editInstruction, setEditInstruction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const document = controller.document;
  const readOnly = Boolean(document && (document.pauseReason || isAssignedInstructionRerequest(document)));
  const confirmItem = completion && completion.revision === document?.revision ? completion.itemId : null;
  const view = document ? createInstructionView(document) : null;
  const changeReveal = useOrderChangeReveal();
  // "수정된 오더 보기": switch to 전체 if a tab hides a changed item, then open and highlight its rows.
  const showOrderChanges = (taskIds: readonly string[]) => {
    if (!document || !view) return false;
    const itemIds = document.items.filter(item => taskIds.includes(item.taskId)).map(item => item.id);
    if (!itemIds.length) return false;
    const tabs = getInstructionRouteGroups(view.orders)
      .filter(group => group.orders.some(order => order.items.some(item => itemIds.includes(item.id))))
      .map(group => group.tab);
    if (routeFilter && routeFilter !== "all" && tabs.some(tab => tab !== routeFilter)) onRouteFilterChange?.("all");
    changeReveal.reveal(itemIds);
    return true;
  };
  const historyEvents = (document?.changes ?? []).flatMap(change => {
    const event = view?.events.find(event => event.id === change.id && (
      !historyItemIds || event.changes.some(field => historyItemIds.includes(field.itemId))
    ));
    if (!event) return [];
    const fields = historyItemIds
      ? event.changes.filter(field => historyItemIds.includes(field.itemId))
      : event.changes;
    return fields.length ? [{ ...event, changes: fields }] : [];
  });
  return (
    <div
      className="instruction-document-surface flex flex-col gap-4"
      aria-busy={controller.loading || controller.busy}
    >
      {controller.error ? (
        <div
          role="alert"
          className="flex items-center gap-3 text-sm text-destructive"
        >
          <span>{controller.error}</span>
          <Button size="sm" variant="outline" onClick={controller.refresh}>
            다시 조회
          </Button>
        </div>
      ) : null}
      {controller.loading && !document ? <EmrContentLoadingState testId="instruction-document-loading" title="조제/처치 업무를 불러오는 중입니다" /> : null}
      {document?.pauseReason === "order_edit" && (
        <EmrInlineAlert
          className="border-[var(--emr-status-hold-border)] bg-[var(--emr-status-hold-bg)] text-[var(--emr-status-hold-text)]"
          severity="info"
          testId="order-edit-hold"
          title="수의사가 오더를 수정 중입니다."
          icon={<EmrSidePanelStateIcon state="hold" aria-hidden="true" />}
        >
          지시서는 볼 수 있습니다. 수정이 끝나면 업무를 이어갈 수 있습니다.
        </EmrInlineAlert>
      )}
      {document && !readOnly && isInstructionAwaitingFinalCompletion(document) && (
        <EmrInlineAlert
          severity="info"
          testId="instruction-awaiting-final-completion"
          title={`모든 항목이 완료되었습니다. ${document.queueType === "treatment" ? "처치" : "조제"} 완료를 눌러 업무를 마쳐 주세요.`}
        />
      )}
      {controller.instructionReview && <TaskInstructionReview controller={controller.instructionReview}
        overallPlacement="external"
        readOnly={Boolean(document?.pauseReason)}
        orderType={document?.queueType === "treatment" ? "처치" : "조제"}
        onShowOrderChanges={showOrderChanges}
        orderChanges={document
          ? getOrderRerequestChanges(document, controller.instructionReview.reviews)
          : undefined} />}
      {!controller.instructionReview && document?.oralInstruction && <OralInstructionInfobar key={document.oralInstruction.chartId} instruction={document.oralInstruction} />}
      {view ? (
        <InstructionDocumentTable
          {...view}
          focusedItemId={focusedItemId}
          reveal={changeReveal.request}
          highlightedItemIds={changeReveal.highlighted}
          routeFilter={routeFilter}
          refresh={controller.refresh}
          editSetInstruction={document?.canEditInstruction && !document.finalized && !readOnly
            ? () => setEditInstruction(document.revision) : undefined}
          openExecutionHistory={() => setExecutionHistory(true)}
          busy={controller.busy || controller.loading}
          names={{
            ...view.names,
            ...Object.fromEntries(
              controller.assignees.map((item) => [
                item.userId,
                item.displayName,
              ]),
            ),
          }}
          eligibleAssignees={controller.assignees}
          actorUserId={actorUserId}
          history={setHistoryItemIds}
          notify={setNotice}
          act={async (_orderId, action, extra) => {
            if (!extra?.itemId || !document || readOnly || controller.busy || controller.loading) return;
            const item = document.items.find(item => item.id === extra.itemId);
            if (action === "reopen") {
              if (item?.canReopen && item.status === "completed") setReopenItemId(item.id);
              return;
            }
            if (document.finalized) return;
            if (action === "complete") {
              if (item?.canComplete && item.status !== "completed") setCompletion({ itemId: item.id, revision: document.revision });
              return;
            }
            const assigneeId = extra.assignees?.[0];
            if (item?.canAssign && assigneeId && await controller.mutate({ action: "assign", itemId: item.id, assigneeId })) onChanged();
          }}
        />
      ) : null}
      {document && !document.items.length ? (
        <p className="p-6 text-sm text-muted-foreground">
          표시할 오더가 없습니다.
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm">
          {notice}
        </p>
      ) : null}
      <CompletionConfirmation
        controller={controller}
        workspaceId={workspaceId}
        onChanged={onChanged}
        itemId={confirmItem ?? undefined}
        open={confirmItem !== null && !readOnly}
        onClose={() => setCompletion(null)}
      />
      {reopenItemId && document && (
        <ReopenConfirmation
          key={reopenItemId}
          controller={controller}
          workspaceId={workspaceId}
          onChanged={onChanged}
          initialItemId={reopenItemId}
          onClose={() => setReopenItemId(null)}
        />
      )}
      <InstructionRevisionHistoryDialog
        open={historyItemIds !== undefined}
        onClose={() => setHistoryItemIds(undefined)}
        orderName={document?.name}
        orderType={document?.queueType === "treatment" ? "처치" : "조제"}
        reasons={collectOrderChangeReasons(controller.instructionReview?.reviews ?? [])}
        snapshots={collectInstructionSnapshots(controller.instructionReview?.reviews ?? [],
          document?.items.filter(item => !historyItemIds || historyItemIds.includes(item.id)).map(item => item.taskId))}
        events={historyEvents.map(event => ({
          id: event.id,
          at: event.at,
          actorName: view?.names[event.actor] ?? "작성자 정보 없음",
          changeType: document?.changes.find(change => change.id === event.id)?.changeType,
          changes: formatInstructionHistoryChanges(event, view?.orders.flatMap(order => order.items) ?? [], document?.queueType ?? "dispensing"),
        }))}
      />
      {executionHistory && (
        <InstructionRecords controller={controller} workspaceId={workspaceId} onChanged={onChanged}
          mode="history" onClose={() => setExecutionHistory(false)} />
      )}
      {document && !readOnly && editInstruction === document.revision && (
        <InstructionEdit controller={controller} workspaceId={workspaceId} onChanged={onChanged}
          onClose={() => setEditInstruction(null)} />
      )}
    </div>
  );
}

function InstructionEdit({ controller, onChanged, onClose, completed = false }: Props & { onClose: () => void; completed?: boolean }) {
  const document = controller.document!;
  const [draft, setDraft] = useState(document.instruction);
  const [revision] = useState(document.revision);
  const busy = controller.busy || controller.loading;
  const stale = revision !== document.revision || document.finalized !== completed;
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <EmrDialogShell
      variant="form"
      title={document.isSet ? "세트 공통 지시 수정" : "오더 지시 수정"}
      description="완료 상태는 유지됩니다."
      secondaryAction={<Button variant="outline" disabled={busy} onClick={onClose}>취소</Button>}
      primaryAction={<Button pending={controller.busy} disabled={busy || stale || !document.canEditInstruction || draft === document.instruction} onClick={async () => {
        if (await controller.mutate({ action: "edit_instruction", instruction: draft })) {
          onClose();
          onChanged();
        }
      }}>{controller.busy ? "저장 중" : "저장"}</Button>}>
      <Textarea aria-label="공통 지시" maxLength={5000} value={draft} disabled={busy || stale} onChange={event => setDraft(event.target.value)} />
      {(stale || controller.error) && <p role="alert" className="mt-2 text-sm text-destructive">
        {stale ? "지시서가 변경되었습니다. 창을 닫고 최신 내용을 확인해 주세요." : controller.error}
      </p>}
    </EmrDialogShell>
  </Dialog>;
}

function InstructionRecords({ controller, workspaceId, onChanged, onClose, mode }: Props & { onClose: () => void; mode: "history" | "amend" }) {
  const [itemId, setItemId] = useState<string | null>(null);
  const document = controller.document;
  const items = document?.items.filter(item => item.hasResult && (mode === "history" || (item.status === "completed" && item.canReopen))) ?? [];
  const item = items.find(item => item.id === itemId);
  const busy = controller.loading || controller.busy;
  return item ? <ExecutionResultDialog
    workspaceId={workspaceId}
    workItemId={item.id}
    open
    ownershipAllowed={!busy && !document?.pauseReason && (mode === "amend" ? !!document?.finalized : !document?.finalized && (item.canComplete || item.canReopen))}
    ownershipKey={document?.revision}
    authorityStatus={item.status}
    onOpenChange={open => { if (!open) setItemId(null); }}
    onSaved={async () => { controller.refresh(); onChanged(); }}
  /> : <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <EmrDialogShell variant="form" title={mode === "amend" ? "수행기록 정정" : "수행기록"} description={document?.name}>
      <ul className="space-y-2">
        {items.map(item => <li key={item.id}>
          <Button variant="ghost" disabled={busy} onClick={() => setItemId(item.id)}>{item.name}</Button>
        </li>)}
      </ul>
    </EmrDialogShell>
  </Dialog>;
}

type InstructionDocumentOutputMenuProps = Props & {
  onOpenChart?: () => void;
  onCopyLink: () => void;
};

export function InstructionDocumentOutputMenu(props: InstructionDocumentOutputMenuProps) {
  const document = props.controller.document;
  return <InstructionDocumentOutputActions key={`${props.workspaceId}:${document?.rootTaskId}:${document?.queueType}:${document?.finalized}`} {...props} />;
}

function InstructionDocumentOutputActions(props: InstructionDocumentOutputMenuProps) {
  const [action, setAction] = useState<"amend" | "edit" | null>(null);
  const { document, busy, loading } = props.controller;
  const canEdit = document?.finalized && document.canEditInstruction;
  const canAmend = document?.finalized && document.items.some(item => item.status === "completed" && item.canReopen && item.hasResult);
  return <>
    <EmrInstructionOutputMenu>
      <DropdownMenuItem disabled={!props.onOpenChart} onClick={props.onOpenChart}>
        <CdsFilesFileTextIcon aria-hidden="true" />
        오더 차트로 이동
      </DropdownMenuItem>
      <DropdownMenuItem onClick={props.onCopyLink}>
        <CdsContentLink2Icon aria-hidden="true" />
        지시서 링크 복사
      </DropdownMenuItem>
      {(canEdit || canAmend) && <DropdownMenuSeparator />}
      {canEdit && <DropdownMenuItem disabled={busy || loading} onClick={() => setAction("edit")}>{document.isSet ? "세트 공통 지시 수정" : "오더 지시 수정"}</DropdownMenuItem>}
      {canAmend && <DropdownMenuItem disabled={busy || loading} onClick={() => setAction("amend")}>수행기록 정정</DropdownMenuItem>}
    </EmrInstructionOutputMenu>
    {document?.finalized && action === "edit" && <InstructionEdit {...props} completed onClose={() => setAction(null)} />}
    {document?.finalized && action === "amend" && <InstructionRecords {...props} mode="amend" onClose={() => setAction(null)} />}
  </>;
}
