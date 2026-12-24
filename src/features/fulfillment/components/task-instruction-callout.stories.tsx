import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { TaskOrderChangeAlert, TaskOverallInstructionRows, type TaskOrderChange } from "./task-instruction-callout";
import type { TaskInstructionReview } from "../task-instruction-review-contract";

const chartId = "72000000-0000-4000-8000-000000000001";
const taskId = "71000000-0000-4000-8000-000000000001";
const review = (instruction: string, options: { previous?: string; requiresAcknowledgement?: boolean } = {}): TaskInstructionReview => ({
  taskId, requiresAcknowledgement: options.requiresAcknowledgement ?? true, snapshots: [],
  current: { chartId, scope: "dispensing", versions: { dispensing: 2 }, versionKey: "2".repeat(64),
    entries: [{ scope: "dispensing", revision: 2, instruction, deleted: false, actorName: "합성 수의사", createdAt: "2026-12-16T07:11:00Z" }] },
  previous: { chartId, scope: "dispensing", versions: { dispensing: 1 }, versionKey: "1".repeat(64),
    entries: options.previous ? [{ scope: "dispensing", revision: 1, instruction: options.previous, deleted: false, actorName: "합성 수의사", createdAt: "2026-12-16T06:00:00Z" }] : [] },
});

/** Overall instruction lines that sit under the document info bar. */
const meta = {
  title: "Features/Fulfillment/Task Overall Instruction Rows", component: TaskOverallInstructionRows, tags: ["autodocs"],
  args: { reviews: [review("피모벤단은 식전 1시간에 투약하도록 보호자에게 다시 설명해 주세요.")] },
  decorators: [Story => <div className="p-4" style={{ width: 1200 }}><Story /></div>],
} satisfies Meta<typeof TaskOverallInstructionRows>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NewInstruction: Story = { play: async ({ canvas }) => {
  const line = canvas.getByRole("region", { name: "조제 지시사항" });
  // A first instruction carries no badge.
  await expect(within(line).queryByText("새 지시")).not.toBeInTheDocument();
  await expect(within(line).getByText(/합성 수의사 · /)).toBeVisible();
  await expect(within(line).queryByRole("button", { name: /닫기|숨기기/ })).not.toBeInTheDocument();
} };
export const ChangedInstruction: Story = { args: { reviews: [review("하루 3회로 바뀌었습니다.", { previous: "하루 2회" })] }, play: async ({ canvas }) => {
  await expect(canvas.getByText("변경됨")).toBeVisible();
} };
export const AcknowledgedInstruction: Story = { args: { reviews: [review("하루 3회로 바뀌었습니다.", { previous: "하루 2회", requiresAcknowledgement: false })] }, play: async ({ canvas }) => {
  await expect(canvas.queryByText("변경됨")).not.toBeInTheDocument();
  await expect(canvas.queryByText("새 지시")).not.toBeInTheDocument();
} };
export const LongInstruction: Story = {
  args: { reviews: [review("긴 합성 지시사항 ".repeat(40) + "\n두 번째 문단")] },
  play: async ({ canvas }) => {
    const toggle = await canvas.findByRole("button", { name: "조제 지시사항 펼치기" });
    await userEvent.click(toggle);
    await expect(canvas.getByRole("button", { name: "조제 지시사항 접기" })).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText(/두 번째 문단/)).toBeVisible();
  },
};

const change = (index: number, kind?: TaskOrderChange["kind"]): TaskOrderChange => ({
  id: `change-${index}`, kind, orderName: `합성 조제 오더 ${index}`, reason: index === 1 ? "체중 변화로 빈도 조정" : "",
  fields: [{ key: "frequency", label: "빈도", before: "BID", after: "TID" }, { key: "requestQuantity", label: "요청 조제량", before: "60 TAB", after: "90 TAB" }],
  actorName: "합성 수의사", createdAt: "2026-12-16T06:57:00Z",
});
const clearDismissed = () => window.localStorage.removeItem("clair.order-change-alert.dismissed.v1");

/**
 * The alert only says what changed and how many: the changed rows, the change
 * dialog and the revision history carry the fields and the reason.
 */
export const OrderChangeAlert: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [change(1)], orderType: "조제", dismissKey: "story:single", onShow: fn() },
  beforeEach: clearDismissed,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = await canvas.findByRole("status", { name: "수정된 조제 오더 1건이 있습니다" });
    await expect(alert).toHaveTextContent(/합성 수의사 · .+ 수정/);
    // No body: no 내용/사유 badges, changed fields or reason.
    await expect(alert).not.toHaveTextContent("합성 조제 오더 1");
    await expect(alert).not.toHaveTextContent("체중 변화로 빈도 조정");
    await expect(within(alert).queryByText("내용")).not.toBeInTheDocument();
    const show = within(alert).getByRole("button", { name: "수정된 오더 보기" });
    // Same 28px height as the close button next to it.
    await expect(show.getBoundingClientRect().height).toBe(within(alert).getByRole("button", { name: "변경 알림 닫기" }).getBoundingClientRect().height);
    await userEvent.click(show);
    await expect(args.onShow).toHaveBeenCalledWith(["change-1"]);
    await userEvent.click(within(alert).getByRole("button", { name: "변경 알림 닫기" }));
    await waitFor(() => expect(canvas.queryByRole("status")).not.toBeInTheDocument());
    clearDismissed();
  },
};
export const ManyOrderChanges: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [1, 2, 3, 4, 5].map(index => change(index)), orderType: "조제", dismissKey: "story:many", onShow: fn() },
  beforeEach: clearDismissed,
  play: async ({ args, canvas }) => {
    const alert = await canvas.findByRole("status", { name: "수정된 조제 오더 5건이 있습니다" });
    await expect(within(alert).queryByRole("button", { name: /펼치기/ })).not.toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: "수정된 오더 보기" }));
    await expect(args.onShow).toHaveBeenCalledWith(["change-1", "change-2", "change-3", "change-4", "change-5"]);
  },
};
/** 수정·취소·추가 together read "변경된 …" with a small breakdown. */
export const MixedOrderChanges: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [change(1), change(2, "cancelled"), change(3, "added")], orderType: "조제", dismissKey: "story:mixed", onShow: fn() },
  beforeEach: clearDismissed,
  play: async ({ canvas }) => {
    const alert = await canvas.findByRole("status", { name: "변경된 조제 오더 3건이 있습니다" });
    await expect(within(alert).getByText("수정 1 · 취소 1 · 추가 1")).toBeVisible();
    await expect(alert).toHaveTextContent(/합성 수의사 · .+ 변경/);
    await expect(within(alert).getByRole("button", { name: "변경된 오더 보기" })).toBeVisible();
  },
};
export const CancelledOrders: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [change(1, "cancelled"), change(2, "cancelled")], orderType: "처치", dismissKey: "story:cancelled", onShow: fn() },
  beforeEach: clearDismissed,
  play: async ({ canvas }) => {
    const alert = await canvas.findByRole("status", { name: "취소된 처치 오더 2건이 있습니다" });
    await expect(within(alert).getByRole("button", { name: "취소된 오더 보기" })).toBeVisible();
    await expect(alert.querySelector('[data-slot="order-change-breakdown"]')).toBeNull();
  },
};
/** Without somewhere to show the orders, the alert has no button. */
export const WithoutShowAction: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [change(1)], orderType: "임상병리", dismissKey: "story:no-action" },
  beforeEach: clearDismissed,
  play: async ({ canvas }) => {
    const alert = await canvas.findByRole("status", { name: "수정된 임상병리 오더 1건이 있습니다" });
    await expect(within(alert).queryByRole("button", { name: /오더 보기/ })).not.toBeInTheDocument();
  },
};
