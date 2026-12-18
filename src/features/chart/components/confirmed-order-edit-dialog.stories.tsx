import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Input } from "@/components/clinical/input";
import { Button } from "@/components/clinical/button";
import { ConfirmedOrderEditDialog } from "./confirmed-order-edit-dialog";
import { confirmedOrderEditSchema, confirmedOrderEditSessionSchema, type ConfirmedOrderContext } from "../confirmed-order-edit-contract";
import { updateDispensingPrescriptionInput } from "../dispense-request-quantity";
import { OrderBillingChangeReview } from "@/features/billing/order-billing-change-review";
import { PartialOrderWorkDialog } from "@/features/fulfillment/components/partial-order-work-dialog";

type Scenario = "financial" | "clinical" | "manual" | "retry" | "conflict" | "readonly" | "billing" | "partial" | "late" | "treatment" | "billingAuto" | "billingTyped";
const id = (n: number) => `93000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let state: ReturnType<typeof createFixture>;
function createFixture(scenario: Scenario) {
  const context: ConfirmedOrderContext = { orderId: id(1), chartId: id(2), version: "synthetic-v1", detailInputs: { dose: 1, durationDays: 3 }, calculationOutputs: {}, detailSchemaVersion: 1, taskStatus: "in_progress", billingStage: "before", financial: { billingName: "합성 조제 청구", billingQuantity: 3, unitPriceKrw: 5000, taxClass: "non_taxable", billingReflectionEnabled: true, adjustmentSource: null, adjustmentAmountKrw: 0, adjustmentPercent: 0, adjustmentReason: "" }, pendingFinancial: null, canEditClinical: scenario !== "readonly", canEditFinancial: scenario !== "readonly", actualDispenseMode: "automatic", actualDispenseQuantity: 3 };
  context.calculationOutputs = { theoreticalTotalQuantity: 3, actualDispenseUnit: "tablet" };
  if (scenario === "clinical") {
    context.detailInputs = {
      ...context.detailInputs, frequency: "sid", totalOccurrences: 3,
      taperSchedule: "합성 증감 일정", extraLabelSpeciesConfirmed: true, extraLabelSpeciesReason: "합성 확인 기록",
    };
  }
  if (scenario === "billingAuto" || scenario === "billingTyped") {
    // 1 tablet once a day for 3 days, billed per tablet (#10).
    context.detailInputs = { ...context.detailInputs, frequency: "sid", doseUnit: "tablet", doseBasis: "head" };
    context.calculationOutputs = { ...context.calculationOutputs, theoreticalDispenseQuantity: 1, dispenseUnit: "tablet", totalRequiredDispenseQuantity: 3 };
    context.billingPriceBasis = "per_product_unit";
    context.billingQuantityAuto = 3;
    context.financial = { ...context.financial!, unitPriceKrw: 3300, billingQuantity: scenario === "billingTyped" ? 2 : 3 };
  }
  if (scenario === "manual") {
    context.actualDispenseMode = "manual";
    context.actualDispenseQuantity = 4;
  }
  const requests: Record<string, unknown>[] = [];
  let editSessionId: string | null = null;
  let failed = false, saved = 0, release: (() => void) | undefined;
  let changes = [{ orderId: id(1), proposalId: id(3), version: 1, before: context.financial!, proposed: { ...context.financial!, unitPriceKrw: 6000 }, canApprove: true, createdAt: "2026-11-03T00:00:00Z" }];
  const partial = { taskId: id(4), revision: 1, canRecord: true, notes: [] as { taskId: string; note: string; createdAt: string; actorName: string; attemptNo: number }[] };
  const install = () => {
    const old = globalThis.fetch;
    const handle: typeof fetch = async (input, init) => {
      const url = new URL(String(input), location.origin);
      if (!url.pathname.startsWith("/api/")) return old(input, init);
      if (!url.pathname.startsWith("/api/workspaces/synthetic-confirmed-edit/")) throw new Error("Unexpected workspace");
      const post = init?.method === "POST";
      const command = post ? JSON.parse(String(init?.body)) as Record<string, unknown> : null;
      if (command) requests.push(command);
      if (post && scenario === "late") await new Promise<void>(resolve => { release = resolve; });
      if (post && ["retry", "billing", "partial"].includes(scenario) && !failed) { failed = true; return Response.json({ ok: false, error: "unavailable" }, { status: 503 }); }
      if (url.pathname.endsWith("/confirmed-order-edit")) {
        if (init?.method === "PATCH") {
          const session = confirmedOrderEditSessionSchema.parse(JSON.parse(String(init.body)));
          if (session.chartId !== context.chartId || session.orderId !== context.orderId) throw new Error("Invalid hold target");
          if (scenario === "clinical") editSessionId = session.action === "release" ? null : session.sessionId;
          return Response.json({ ok: true, context, editSessionId });
        }
        if (command) {
          const parsed = confirmedOrderEditSchema.parse(command);
          if (scenario === "conflict") return Response.json({ ok: false, error: "revision_conflict" }, { status: 409 });
          if (parsed.expectedVersion !== context.version) throw new Error("Stale fixture version");
          if (parsed.financial) context.financial = { ...context.financial!, ...parsed.financial };
          if (parsed.clinical) context.detailInputs = parsed.clinical.detailInputs;
          // The database recalculates a per-tablet quantity unless one is sent (#10).
          if (parsed.clinical && context.billingPriceBasis === "per_product_unit" && !parsed.financial?.billingQuantity) {
            context.financial = { ...context.financial!, billingQuantity: Number(parsed.clinical.detailInputs.durationDays) };
          }
          context.version = `synthetic-v${requests.length + 1}`;
        }
        return Response.json({ ok: true, context });
      }
      if (url.pathname.endsWith("/order-changes")) { if (command) changes = []; return Response.json({ ok: true, changes }); }
      if (url.pathname.endsWith("/partial-work")) { if (command) { partial.notes.push({ taskId: id(4), note: String(command.note), createdAt: "2026-11-03T00:00:00Z", actorName: "합성 담당자", attemptNo: 1 }); partial.revision++; } return Response.json({ ok: true, document: partial }); }
      throw new Error("Unexpected synthetic endpoint");
    };
    globalThis.fetch = handle;
    return () => { release?.(); if (globalThis.fetch === handle) globalThis.fetch = old; };
  };
  return { context, requests, install, editSessionId: () => editSessionId, approveExternally: () => { changes = []; }, saved: () => saved, recordSaved: () => { saved++; }, release: () => release?.() };
}
function Example({ scenario }: { scenario: Scenario }) {
  const [open, setOpen] = useState(true), [count, setCount] = useState(0);
  const saved = () => { state.recordSaved(); setCount(n => n + 1); };
  return <div className="p-6"><output aria-label="합성 저장 횟수">{count}</output><Button onClick={() => setOpen(value => !value)}>{open ? "합성 화면 전환" : "수정 열기"}</Button>
    {open && (scenario === "billing" ? <OrderBillingChangeReview workspaceId="synthetic-confirmed-edit" invoiceId={id(5)} reviewKey="synthetic-story-invoice" onApplied={saved} /> : scenario === "partial" ? <PartialOrderWorkDialog workspaceId="synthetic-confirmed-edit" taskId={id(4)} name="합성 조제" onClose={() => setOpen(false)} onSaved={saved} /> : <ConfirmedOrderEditDialog workspaceId="synthetic-confirmed-edit" chartId={id(2)} orderId={id(1)} name={scenario === "treatment" ? "합성 처치" : "합성 조제"} clinicalType={scenario === "treatment" ? "treatment" : "dispensing"} fieldLabels={{ dose: "용량", durationDays: "일수" }} onClose={() => setOpen(false)} onSaved={() => { saved(); setOpen(false); }}
      renderClinical={(inputs, change, disabled) => ({
        fields: ([['dose', '용량'], ['durationDays', '일수']] as const).map(([key, label]) => <label className="grid gap-1.5 text-sm" key={key}>{label}<Input aria-label={label} disabled={disabled} type="number" value={Number(inputs[key])} onChange={e => change(updateDispensingPrescriptionInput(inputs, key, Number(e.target.value)))} /></label>),
      })} />)}
  </div>;
}
const meta = { title: "Features/Chart/Confirmed Order Edit", component: Example, args: { scenario: "financial" as Scenario }, tags: ["autodocs"], parameters: { docs: { story: { inline: false, height: "920px" }, description: { component: "실제 수정·수납 확인·부분 수행 컴포넌트의 합성 통신 검증. DB 권한·원자성은 SQL 회귀 테스트로 별도 확인합니다. 진료 용량 예시는 합성 데이터입니다." } } }, beforeEach: ({ args }) => { state = createFixture(args.scenario); return state.install(); } } satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
const body = (element: HTMLElement) => within(element.ownerDocument.body);
async function editPrice(element: HTMLElement) { const screen = body(element); const price = await screen.findByLabelText("단가 (원)"); await userEvent.clear(price); await userEvent.type(price, "6000"); return screen; }
export const FinancialOnlyAndSuccessiveEdit: Story = { play: async ({ canvasElement, canvas }) => {
 const screen = body(canvasElement); await screen.findByLabelText("단가 (원)"); await expect(screen.getByRole("button", { name: "수정 저장" })).toBeDisabled();
 await expect(screen.queryByText("변경된 내용이 없습니다.")).toBeNull();
 await expect(screen.queryByLabelText(/수정 사유/)).toBeNull();
 await expect(screen.getByLabelText("요청 조제량")).toHaveAttribute("readonly");
 await userEvent.click(screen.getByRole("button", { name: "수동으로 조정" }));
 await expect(screen.getByRole("spinbutton", { name: "요청 조제량" })).toBeEnabled();
 await expect(screen.getByRole("button", { name: "수정 저장" })).toBeDisabled();
 await userEvent.click(screen.getByRole("button", { name: /^닫기$/ }));
 await editPrice(canvasElement);
 await expect(screen.getByLabelText("수정 사유 (선택 입력)")).not.toBeRequired();
 await expect(screen.getByText("조제·처치 변경 안내는 보내지 않습니다.")).toBeVisible(); await userEvent.dblClick(screen.getByRole("button", { name: "수정 저장" }));
 await waitFor(() => expect(canvas.getByLabelText("합성 저장 횟수")).toHaveTextContent("1")); await expect(state.requests).toHaveLength(1); await expect(state.requests[0].clinical).toBeUndefined();
 await userEvent.click(canvas.getByRole("button", { name: "수정 열기" })); await expect(await screen.findByLabelText("단가 (원)")).toHaveValue(6000);
 await userEvent.clear(screen.getByLabelText("단가 (원)")); await userEvent.type(screen.getByLabelText("단가 (원)"), "7000"); await userEvent.click(screen.getByRole("button", { name: "수정 저장" })); await waitFor(() => expect(state.requests).toHaveLength(2)); await expect(state.requests[1].expectedVersion).toBe("synthetic-v2");
} };
export const ClinicalReason: Story = { args: { scenario: "clinical" }, play: async ({ canvasElement }) => {
  const screen = body(canvasElement);
  const days = await screen.findByLabelText("일수");
  await userEvent.clear(days);
  await userEvent.type(days, "5");
  await expect(screen.getByLabelText("총량")).toHaveValue("저장 시 자동 계산");
  await expect(screen.getByLabelText("요청 조제량")).toHaveValue("저장 시 자동 계산");
  await userEvent.clear(days);
  await userEvent.type(days, "3");
  await expect(screen.queryByText("변경된 내용이 없습니다.")).toBeNull();
  await expect(screen.getByRole("button", { name: "수정 저장" })).toBeDisabled();
  await userEvent.clear(days);
  await userEvent.type(days, "5");
  // The reason is optional: a clinical change saves with an empty reason.
  const reason = screen.getByLabelText("수정 사유 (선택 입력)");
  await expect(reason).not.toBeRequired();
  await expect(screen.getByRole("button", { name: "수정 후 재확정" })).toBeEnabled();
  // A typed reason must match the database rule (3-500 chars).
  await userEvent.type(reason, "짧");
  await expect(screen.getByRole("button", { name: "수정 후 재확정" })).toBeDisabled();
  await expect(screen.getByText("사유를 적으려면 3자 이상 입력해 주세요.")).toBeVisible();
  await userEvent.clear(reason);
  await userEvent.click(screen.getByRole("button", { name: "수정 후 재확정" }));
  await waitFor(() => expect(state.requests).toHaveLength(1));
  await expect(state.requests[0].reason).toBe("");
  await expect(state.editSessionId()).toBeTruthy();
  await expect(state.requests[0].editSessionId).toBe(state.editSessionId());
  await expect(state.requests[0].financial).toBeUndefined();
  await expect(state.requests[0].clinical).toEqual({
    detailInputs: {
      dose: 1, durationDays: 5, frequency: "sid",
      taperSchedule: "합성 증감 일정", extraLabelSpeciesConfirmed: true, extraLabelSpeciesReason: "합성 확인 기록",
    },
    detailSchemaVersion: 1,
    actualDispenseMode: "automatic",
  });
} };
export const ManualRequestReconfirmation: Story = { args: { scenario: "manual" }, play: async ({ canvasElement }) => {
  const screen = body(canvasElement);
  const days = await screen.findByLabelText("일수");
  await expect(screen.getByLabelText("요청 조제량")).toHaveValue("4 TAB");
  await userEvent.clear(days);
  await userEvent.type(days, "5");
  await userEvent.type(screen.getByLabelText("수정 사유 (선택 입력)"), "합성 일수 수정");
  const save = screen.getByRole("button", { name: "수정 후 재확정" });
  await expect(save).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "요청 조제량 확인" }));
  await expect(save).toBeEnabled();
  await userEvent.click(screen.getByRole("button", { name: "수동으로 조정" }));
  const quantity = screen.getByRole("spinbutton", { name: "요청 조제량" });
  await userEvent.clear(quantity);
  await expect(save).toBeDisabled();
  await userEvent.type(quantity, "6");
  await expect(save).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "요청 조제량 확인" }));
  await userEvent.click(save);
  await waitFor(() => expect(state.requests).toHaveLength(1));
  await expect(state.requests[0].clinical).toMatchObject({
    actualDispenseMode: "manual",
    actualDispenseQuantity: 6,
  });
} };
export const SaveFailureRetry: Story = { args: { scenario: "retry" }, play: async ({ canvasElement }) => { const screen = await editPrice(canvasElement); await userEvent.click(screen.getByRole("button", { name: "수정 저장" })); await screen.findByRole("alert"); await expect(screen.getByLabelText("단가 (원)")).toHaveValue(6000); await userEvent.click(screen.getByRole("button", { name: "수정 저장" })); await waitFor(() => expect(state.requests).toHaveLength(2)); await expect(state.requests[0].commandId).toBe(state.requests[1].commandId); } };
export const ConflictPreservesInput: Story = { args: { scenario: "conflict" }, play: async ({ canvasElement }) => { const screen = await editPrice(canvasElement); await userEvent.click(screen.getByRole("button", { name: "수정 저장" })); await screen.findByRole("alert"); await expect(screen.getByLabelText("단가 (원)")).toHaveValue(6000); await expect(screen.getByRole("button", { name: "수정 저장" })).toBeDisabled(); await userEvent.click(screen.getByRole("button", { name: "입력을 버리고 최신 내용 조회" })); await waitFor(() => expect(screen.getByLabelText("단가 (원)")).toHaveValue(5000)); } };
export const ReadOnly: Story = { args: { scenario: "readonly" }, play: async ({ canvasElement }) => { const screen = body(canvasElement); await expect(await screen.findByLabelText("단가 (원)")).toBeDisabled(); await expect(screen.getByLabelText("일수")).toBeDisabled(); } };
export const Treatment: Story = { args: { scenario: "treatment" }, play: async ({ canvasElement }) => { const screen = body(canvasElement); await screen.findByLabelText("일수"); await expect(screen.queryByLabelText("요청 조제량")).toBeNull(); } };
export const BillingReviewRetry: Story = { args: { scenario: "billing" }, play: async ({ canvasElement, canvas }) => { const screen = body(canvasElement); await userEvent.click(await screen.findByRole("button", { name: "확인 후 금액 반영" })); await screen.findByRole("alert"); await userEvent.click(screen.getByRole("button", { name: "확인 후 금액 반영" })); await waitFor(() => expect(canvas.getByLabelText("합성 저장 횟수")).toHaveTextContent("1")); await expect(screen.queryByText("청구 후 오더가 수정됨")).toBeNull(); } };
export const PartialWorkRetry: Story = { args: { scenario: "partial" }, play: async ({ canvasElement }) => { const screen = body(canvasElement); await userEvent.type(await screen.findByLabelText("이미 수행한 내용"), "합성 1회 수행 완료"); await userEvent.click(screen.getByRole("button", { name: "기록 저장" })); await screen.findByRole("alert"); await expect(screen.getByLabelText("이미 수행한 내용")).toHaveValue("합성 1회 수행 완료"); await userEvent.click(screen.getByRole("button", { name: "기록 저장" })); await screen.findByText("합성 1회 수행 완료"); await expect(state.requests[0].commandId).toBe(state.requests[1].commandId); } };
export const LateResponse: Story = { args: { scenario: "late" }, play: async ({ canvasElement, canvas }) => { const screen = await editPrice(canvasElement); await userEvent.click(screen.getByRole("button", { name: "수정 저장" })); await waitFor(() => expect(state.requests).toHaveLength(1)); canvas.getByRole("button", { name: "합성 화면 전환", hidden: true }).click(); state.release(); await new Promise(resolve => setTimeout(resolve, 50)); await expect(state.saved()).toBe(0); } };
export const Preview: Story = {};
export const BillingPendingPreview: Story = { args: { scenario: "billing" } };

export const BillingApprovalFromAnotherTab: Story = { args: { scenario: "billing" }, play: async ({ canvasElement }) => {
  const screen = body(canvasElement);
  await screen.findByRole("button", { name: "확인 후 금액 반영" });
  const events: unknown[] = [];
  const listener = (event: Event) => events.push((event as CustomEvent).detail);
  window.addEventListener("clair-billing-order-change", listener);
  try {
    state.approveExternally();
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(screen.queryByText("청구 후 오더가 수정됨")).toBeNull());
    await expect(events).toEqual([{ workspaceId: "synthetic-confirmed-edit", invoiceId: id(5) }]);
    window.dispatchEvent(new Event("focus"));
    await waitFor(() => expect(events).toHaveLength(1));
  } finally { window.removeEventListener("clair-billing-order-change", listener); }
} };

export const BillingFollowsPrescription: Story = { args: { scenario: "billingAuto" }, play: async ({ canvasElement, canvas }) => {
  const screen = body(canvasElement);
  const days = await screen.findByLabelText("일수");
  await userEvent.clear(days);
  await userEvent.type(days, "5");
  // The billing quantity follows the prescription before saving, with the change shown.
  await expect(screen.getByLabelText("청구 수량 · 자동 계산")).toHaveValue(5);
  const change = screen.getByLabelText("청구 변경");
  await expect(within(change).getByText("9,900원")).toBeVisible();
  await expect(within(change).getByText("16,500원")).toBeVisible();
  await expect(screen.getByText("청구: 수량 3 → 5 · 9,900원 → 16,500원")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "수정 후 재확정" }));
  await waitFor(() => expect(canvas.getByLabelText("합성 저장 횟수")).toHaveTextContent("1"));
  // No quantity is sent: the database recalculates it from the saved price basis.
  await expect(state.requests[0].financial).toBeUndefined();
} };
export const BillingTypedQuantityAsks: Story = { args: { scenario: "billingTyped" }, play: async ({ canvasElement, canvas }) => {
  const screen = body(canvasElement);
  const days = await screen.findByLabelText("일수");
  await userEvent.clear(days);
  await userEvent.type(days, "5");
  await expect(screen.getByText(/청구 수량을 직접 고친 오더입니다/)).toBeVisible();
  await expect(screen.getByRole("button", { name: "수정 후 재확정" })).toBeDisabled();
  await expect(screen.getByLabelText("청구 수량")).toHaveValue(2);
  await userEvent.click(screen.getByRole("radio", { name: "새 수량으로 다시 계산" }));
  await expect(screen.getByLabelText("청구 수량 · 자동 계산")).toHaveValue(5);
  await userEvent.click(screen.getByRole("radio", { name: "지금 금액 유지" }));
  await expect(screen.getByLabelText("청구 수량")).toHaveValue(2);
  await expect(screen.getByText("청구 수량은 지금 값(2)을 유지합니다.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "수정 후 재확정" }));
  await waitFor(() => expect(canvas.getByLabelText("합성 저장 횟수")).toHaveTextContent("1"));
  await expect((state.requests[0].financial as Record<string, unknown>).billingQuantity).toBe(2);
} };
