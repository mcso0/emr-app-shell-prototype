import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { getOrderRerequestChanges } from "@/features/dispensing/instruction-view-model";
import { syntheticInstruction } from "@/features/dispensing/instruction-fixtures";
import type { InstructionDocument } from "../instruction-contract";
import { TaskInstructionReview } from "./task-instruction-review";
import { useTaskInstructionReview } from "../use-task-instruction-review";
import { instructionReviewListSchema, type TaskInstructionReview as Review } from "../task-instruction-review-contract";

const workspace = "synthetic-instruction-review";
const first = "71000000-0000-4000-8000-000000000001";
const second = "71000000-0000-4000-8000-000000000002";
const editTime = "2026-11-09T11:47:00Z";
const before = { detailInputs: { frequency: "bid" }, calculationOutputs: { plannedPracticalTotalQuantity: 6, dispenseUnit: "APPL" } };
const after = { detailInputs: { frequency: "tid" }, calculationOutputs: { plannedPracticalTotalQuantity: 9, dispenseUnit: "APPL" } };
const dispensingDocument: InstructionDocument = {
  ...syntheticInstruction,
  isSet: false,
  items: [{ ...syntheticInstruction.items[0], taskId: first, orderId: first, name: "합성 조제 오더 A", attemptNo: 2, plan: after }],
  changes: [{ id: "synthetic-edit", orderId: first, createdAt: editTime, actorName: "합성 수의사", changeType: "re_request", before, after }],
};
type Scenario = "dispensing-rerequest" | "history-normal" | "multiline" | "normal" | "conflict" | "deleted" | "read-failure" | "late-response" | "legacy-history" | "history-denied" | "history-failure" | "history-late" | "history-wrong-chart";
function createFixture(scenario: Scenario) {
  let revision = scenario.includes("history") ? 2 : 1, posts = 0, reads = 0, failed = scenario === "read-failure", held = scenario === "late-response";
  let release: (() => void) | undefined;
  let historyFailed = scenario === "history-failure", holdHistory = scenario === "history-late";
  const acknowledgements = new Set<string>();
  const review = (taskId: string): Review => {
    const base: Review = {
      taskId, requiresAcknowledgement: !acknowledgements.has(String(revision)), snapshots: scenario === "legacy-history" ? [{
        phase: "requested", legacy: true, taskId, attemptNo: 1, capturedAt: "2026-10-31T03:00:00Z",
        document: { chartId: "72000000-0000-4000-8000-000000000001", scope: "dispensing", versions: { legacyPO: 1 }, versionKey: "c".repeat(64),
          entries: [{ scope: "dispensing", revision: 1, instruction: "이전 경구제 전용 합성 기록", deleted: false, legacy: true, actorName: "합성 수의사", createdAt: "2026-10-31T02:00:00Z" }] },
      }] : [],
      current: { chartId: "72000000-0000-4000-8000-000000000001", scope: "dispensing", versions: { overall: revision, dispensing: 0 }, versionKey: String(revision).repeat(64),
        entries: [{ scope: "overall", revision, instruction: scenario === "deleted" ? "" : `${taskId === first ? "첫 작업" : "둘째 작업"} 합성 지시 ${revision}${scenario === "multiline" ? "\n추가 지시" : ""}`, deleted: scenario === "deleted", actorName: "합성 수의사", createdAt: "2026-11-01T03:00:00Z" }] },
      previous: { chartId: "72000000-0000-4000-8000-000000000001", scope: "dispensing", versions: { overall: 0, dispensing: 0 }, versionKey: "0".repeat(64), entries: [] },
    };
    if (scenario !== "dispensing-rerequest") return base;
    const current = base.current!;
    return {
      ...base,
      current: {
        ...current,
        entries: [{ scope: "dispensing", kind: "clinical_edit", orderId: first, revision: 1,
          instruction: "빈도: bid → tid\n사유: 합성 복용 주기 조정", deleted: false, actorName: "합성 수의사", createdAt: editTime }],
        partialWork: [{ taskId, attemptNo: 1, note: "합성 수행 기록", actorName: "합성 담당자", createdAt: editTime }],
      },
      snapshots: [
        { phase: "requested", attemptNo: 1, taskId, capturedAt: editTime, document: current },
        { phase: "requested", attemptNo: 2, taskId, capturedAt: editTime, document: base.previous! },
      ],
    };
  };
  const install = () => {
    const original = globalThis.fetch;
    const intercept: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.origin);
      if (url.pathname.startsWith(`/api/workspaces/${workspace}/chart/charts/`)) {
        if (init?.method && init.method !== "GET") throw new Error("History must stay read-only");
        if (scenario === "history-denied") return Response.json({ ok: false, error: "permission_missing" }, { status: 403 });
        if (historyFailed) { historyFailed = false; return Response.json({ ok: false }, { status: 503 }); }
        if (holdHistory) { holdHistory = false; await new Promise<void>(resolve => { release = resolve; }); }
        return Response.json({ ok: true, document: {
          chartId: scenario === "history-wrong-chart" ? second : "72000000-0000-4000-8000-000000000001", canEdit: false, readOnlyReason: "permission_missing", eligibleScopes: ["overall"], current: [],
          history: [{ scope: "overall", revision: 1, instruction: "합성 전체 변경 기록", deleted: false, actorName: "합성 작성자", actorId: first, applyId: null, createdAt: "2026-11-01T03:00:00Z" }],
        } });
      }
      if (url.pathname !== `/api/workspaces/${workspace}/fulfillment/instruction-review`) return original(input, init);
      if (init?.method === "POST") {
        posts++;
        const body = JSON.parse(String(init.body));
        if (scenario === "conflict" && posts === 1) { revision++; return Response.json({ ok: false, error: "instruction_version_conflict" }, { status: 409 }); }
        if (body.versionKey !== String(revision).repeat(64)) throw new Error("Fixture received wrong version");
        acknowledgements.add(String(revision));
        return Response.json({ ok: true, reviews: [review(body.taskId)] });
      }
      reads++;
      if (failed) return Response.json({ ok: false }, { status: 503 });
      const ids = (url.searchParams.get("taskIds") ?? "").split(",");
      const reviews = ids.map(review);
      if (held && ids.includes(first)) { held = false; await new Promise<void>(resolve => { release = resolve; }); }
      instructionReviewListSchema.parse(reviews);
      return Response.json({ ok: true, reviews });
    };
    globalThis.fetch = intercept;
    return () => { release?.(); if (globalThis.fetch === intercept) globalThis.fetch = original; };
  };
  return { install, get posts() { return posts; }, get reads() { return reads; }, advance: () => { revision++; }, recover: () => { failed = false; release?.(); } };
}
let fixture: ReturnType<typeof createFixture>;
let continuationGate: { promise: Promise<void>; release: () => void } | undefined;
const holdContinuation = () => { let release = () => {}; const promise = new Promise<void>(resolve => { release = resolve; }); continuationGate = { promise, release }; };
function Example({ scenario }: { scenario: Scenario }) {
  const [taskId, setTaskId] = useState(first);
  const [starts, setStarts] = useState(0);
  const controller = useTaskInstructionReview(workspace, [taskId]);
  return <div className="mx-auto max-w-3xl space-y-4 p-6" data-scenario={scenario}>
    <div className="flex gap-3"><button onClick={async () => { if (await controller.check()) setStarts(count => count + 1); }}>수행 시작</button>
      <button onClick={async () => { if (await controller.check(undefined, undefined, { preferLoaded: true })) setStarts(count => count + 1); }}>읽은 내용으로 시작</button>
      <button onClick={() => controller.requireReview({ label: "업무 이어가기", restartOrder: "조제", run: async () => {
        await continuationGate?.promise; setStarts(count => count + 1); return true;
      } })}>업무 이어가기 열기</button>
      <button onClick={() => { fixture.advance(); window.dispatchEvent(new Event("clair-instructions-changed")); }}>다음 버전</button>
      <button onClick={() => setTaskId(second)}>작업 전환</button>
      <button onClick={() => { fixture.recover(); void controller.refresh(); }}>응답 복구</button></div>
    <output aria-label="합성 시작 횟수">{starts}</output>
    <TaskInstructionReview controller={controller} orderChanges={scenario === "dispensing-rerequest"
      ? getOrderRerequestChanges(dispensingDocument, controller.reviews)
      : undefined} />
  </div>;
}
const meta = {
  title: "Features/Fulfillment/Task Instruction Review", component: Example, args: { scenario: "normal" as Scenario }, tags: ["autodocs"],
  parameters: { docs: { description: { component: "Actual shared review controller/UI with an isolated synthetic HTTP transport. No real task, acknowledgement, notification or patient data is written." } } },
  beforeEach: ({ args }) => { fixture = createFixture(args.scenario); return fixture.install(); },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ExplicitAcknowledgement: Story = {
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await canvas.findByText("첫 작업 합성 지시 1");
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    await body.findByRole("button", { name: "지시 확인" });
    await userEvent.click(body.getByRole("button", { name: "닫기" }));
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
    await expect(fixture.posts).toBe(0);
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    await userEvent.dblClick(await body.findByRole("button", { name: "지시 확인" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(fixture.posts).toBe(1);
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("1");
  },
};
export const ChangedWhileAcknowledging: Story = {
  args: { scenario: "conflict" },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await canvas.findByText("첫 작업 합성 지시 1");
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    await userEvent.click(await body.findByRole("button", { name: "지시 확인" }));
    await body.findByText("지시가 다시 변경되었습니다. 최신 내용을 확인해 주세요.");
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
    await userEvent.click(body.getByRole("button", { name: "지시 확인" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(fixture.posts).toBe(2);
  },
};
export const DeletedInstruction: Story = {
  args: { scenario: "deleted" },
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvas.queryByRole("alert")).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole("button", { name: "지시 확인" });
    await waitFor(() => expect(body.getByText("지시 삭제됨")).toBeVisible());
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
  },
};
export const NewVersionReplacesLine: Story = {
  play: async ({ canvas }) => {
    await canvas.findByText("첫 작업 합성 지시 1");
    await expect(canvas.queryByRole("button", { name: /숨기기|닫기/ })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "다음 버전" }));
    await canvas.findByText("첫 작업 합성 지시 2");
    await expect(fixture.posts).toBe(0);
  },
};
export const ReadFailureBlocksStart: Story = {
  args: { scenario: "read-failure" },
  play: async ({ canvas }) => {
    await canvas.findByRole("alert");
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
    await userEvent.click(canvas.getByRole("button", { name: "응답 복구" }));
    await canvas.findByText("첫 작업 합성 지시 1");
  },
};
export const LateResponseCannotReplaceAnotherTask: Story = {
  args: { scenario: "late-response" },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "작업 전환" }));
    await canvas.findByText("둘째 작업 합성 지시 1");
    await userEvent.click(canvas.getByRole("button", { name: "응답 복구" }));
    await waitFor(() => expect(canvas.queryByText("첫 작업 합성 지시 1")).not.toBeInTheDocument());
    await expect(canvas.getByText("둘째 작업 합성 지시 1")).toBeVisible();
  },
};
export const LegacyPoSnapshot: Story = {
  args: { scenario: "legacy-history" },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await canvas.findByText("첫 작업 합성 지시 2");
    await userEvent.click(canvas.getByRole("button", { name: "전체 지시사항 변경 이력" }));
    await body.findByText("합성 전체 변경 기록");
    await userEvent.click(body.getByRole("button", { name: "요청·완료 당시 기록" }));
    await userEvent.click(await body.findByText("요청·완료 당시 기록"));
    await waitFor(() => expect(body.getByText("이전 경구제 전용 합성 기록")).toBeVisible());
    await expect(body.getByText(/이전 경구제 기록 · 1회차/)).toBeVisible();
    await expect(fixture.posts).toBe(0);
  },
};

export const HistoryDoesNotAcknowledge: Story = { args: { scenario: "history-normal" }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await canvas.findByText("첫 작업 합성 지시 2");
  await userEvent.click(canvas.getByRole("button", { name: "전체 지시사항 변경 이력" }));
  await body.findByText("합성 전체 변경 기록");
  await userEvent.click(body.getByRole("button", { name: "닫기" }));
  await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
  await expect(canvas.getByRole("button", { name: "전체 지시사항 변경 이력" })).toHaveFocus();
  await expect(fixture.posts).toBe(0);
  await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
  await body.findByRole("button", { name: "지시 확인" });
  await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
} };
export const HistoryPermissionDenied: Story = { args: { scenario: "history-denied" }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "전체 지시사항 변경 이력" }));
  await body.findByText("변경 이력을 조회할 권한이 없습니다.");
  await expect(fixture.posts).toBe(0);
} };
export const HistoryRetry: Story = { args: { scenario: "history-failure" }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "전체 지시사항 변경 이력" }));
  await userEvent.click(await body.findByRole("button", { name: "다시 조회" }));
  await body.findByText("합성 전체 변경 기록");
  await expect(fixture.posts).toBe(0);
} };
export const HistoryRejectsWrongChart: Story = { args: { scenario: "history-wrong-chart" }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "전체 지시사항 변경 이력" }));
  await body.findByRole("alert");
  await expect(body.queryByText("합성 전체 변경 기록")).not.toBeInTheDocument();
} };
export const LateHistoryCannotReopen: Story = { args: { scenario: "history-late" }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "전체 지시사항 변경 이력" }));
  const history = await body.findByRole("dialog", { name: "변경 이력" });
  await waitFor(() => expect(history.querySelector('[aria-busy="true"]')).not.toBeNull());
  await userEvent.click(within(history).getByRole("button", { name: /^닫기$/ }));
  await userEvent.click(canvas.getByRole("button", { name: "응답 복구" }));
  await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
  await expect(body.queryByText("합성 전체 변경 기록")).not.toBeInTheDocument();
} };
export const NewVersionResetsSummary: Story = { args: { scenario: "multiline" }, play: async ({ canvas }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "전체 지시사항 펼치기" }));
  await expect(canvas.getByRole("button", { name: "전체 지시사항 접기" })).toHaveAttribute("aria-expanded", "true");
  await userEvent.click(canvas.getByRole("button", { name: "다음 버전" }));
  await expect(await canvas.findByText(/첫 작업 합성 지시 2/, { selector: "p" })).toBeVisible();
  await expect(await canvas.findByRole("button", { name: "전체 지시사항 펼치기" })).toHaveAttribute("aria-expanded", "false");
  await expect(fixture.posts).toBe(0);
} };

export const RevisionBadge: Story = { play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const line = await canvas.findByRole("region", { name: "전체 지시사항" });
  // A first revision has no badge and nothing earlier to show in its history.
  await expect(within(line).queryByText("새 지시")).not.toBeInTheDocument();
  await expect(within(line).getByText(/합성 수의사 · /)).toBeVisible();
  await expect(within(line).queryByRole("button", { name: "전체 지시사항 변경 이력" })).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
  await waitFor(() => expect(body.getByRole("dialog", { name: "총괄 지시사항 확인" })).toBeVisible());
  await userEvent.click(body.getByRole("button", { name: "지시 확인" }));
  await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
} };

export const DispensingRerequest: Story = {
  args: { scenario: "dispensing-rerequest" },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const banner = await canvas.findByRole("status", { name: "수정된 조제 오더 1건이 있습니다" });
    // The banner only announces the change; fields and reason stay in the dialog.
    await expect(banner).not.toHaveTextContent("요청 조제량");
    await expect(banner).not.toHaveTextContent("합성 복용 주기 조정");
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    // The dialog uses the banner's wording, one line per order, and the editor once at the top.
    const review = within(await body.findByRole("dialog", { name: "수정된 조제 오더 1건이 있습니다" }));
    const fields = review.getByRole("list", { name: "조제 오더 변경 내용" });
    await waitFor(() => expect(fields).toHaveTextContent(/빈도 BID→에서 TID/));
    await expect(within(fields).getAllByRole("listitem")).toHaveLength(1);
    await waitFor(() => expect(review.getByText("합성 복용 주기 조정")).toBeVisible());
    await expect(review.getByText(/^합성 수의사 · .+ 수정$/)).toBeVisible();
    await expect(review.getByText(/합성 수행 기록/)).toBeVisible();
    // Request-time records moved to the revision history.
    await expect(review.queryByText("요청·완료 당시 기록")).not.toBeInTheDocument();
    await expect(review.getByRole("button", { name: "변경·남은 작업 범위 확인" })).toBeVisible();
    await userEvent.click(review.getByRole("button", { name: /^닫기$/ }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(fixture.posts).toBe(0);
    // A caller with no rows to reveal opens the same change dialog from the banner.
    await userEvent.click(within(banner).getByRole("button", { name: "수정된 오더 보기" }));
    const reopened = await body.findByRole("dialog", { name: "수정된 조제 오더 1건이 있습니다" });
    await waitFor(() => expect(reopened).toBeVisible());
    await userEvent.click(body.getByRole("button", { name: /^닫기$/ }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(within(banner).getByRole("button", { name: "변경 알림 닫기" }));
    await waitFor(() => expect(canvas.queryByRole("status", { name: "수정된 조제 오더 1건이 있습니다" })).not.toBeInTheDocument());
  },
};

export const ConfirmedChangeLeavesAlert: Story = {
  args: { scenario: "dispensing-rerequest" },
  // The rerequest story above dismisses the same alert, which the browser remembers.
  beforeEach: () => window.localStorage.removeItem("clair.order-change-alert.dismissed.v1"),
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await canvas.findByRole("status", { name: "수정된 조제 오더 1건이 있습니다" });
    await userEvent.click(canvas.getByRole("button", { name: "수행 시작" }));
    const review = within(await body.findByRole("dialog", { name: "수정된 조제 오더 1건이 있습니다" }));
    await userEvent.click(await review.findByRole("button", { name: "변경·남은 작업 범위 확인" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(fixture.posts).toBe(1);
    // #17: the alert counts only changes not yet confirmed, as the dialog does.
    await waitFor(() => expect(canvas.queryByRole("status", { name: /오더 \d+건이 있습니다/ })).not.toBeInTheDocument());
  },
};

export const ContinuationStaysBusyUntilDone: Story = {
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await canvas.findByText("첫 작업 합성 지시 1");
    holdContinuation();
    await userEvent.click(canvas.getByRole("button", { name: "업무 이어가기 열기" }));
    const review = within(await body.findByRole("dialog"));
    await waitFor(() => expect(review.getByRole("button", { name: "업무 이어가기" })).toBeEnabled());
    await userEvent.click(review.getByRole("button", { name: "업무 이어가기" }));
    // The acknowledgement is saved, and the dialog shows progress while the work restarts.
    await waitFor(() => expect(review.getByRole("button", { name: "진행 중" })).toBeDisabled());
    await expect(fixture.posts).toBe(1);
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
    continuationGate?.release();
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("1");
  },
};

export const LoadedReviewsAnswerWithoutReread: Story = {
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await canvas.findByText("첫 작업 합성 지시 1");
    const reads = fixture.reads;
    await userEvent.click(canvas.getByRole("button", { name: "읽은 내용으로 시작" }));
    // Already-read reviews still require acknowledgement, so the review opens without a new read.
    await body.findByRole("dialog");
    await expect(fixture.reads).toBe(reads);
    await expect(canvas.getByLabelText("합성 시작 횟수")).toHaveTextContent("0");
  },
};
