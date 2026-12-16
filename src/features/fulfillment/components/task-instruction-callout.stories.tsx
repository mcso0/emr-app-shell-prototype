import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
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

const change = (index: number): TaskOrderChange => ({
  id: `change-${index}`, orderName: `합성 조제 오더 ${index}`, reason: index === 1 ? "체중 변화로 빈도 조정" : "",
  fields: [{ key: "frequency", label: "빈도", before: "BID", after: "TID" }, { key: "requestQuantity", label: "요청 조제량", before: "60 TAB", after: "90 TAB" }],
  actorName: "합성 수의사", createdAt: "2026-12-16T06:57:00Z",
});
export const OrderChangeAlert: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [change(1)], orderType: "조제", dismissKey: "story:single" },
  play: async ({ canvasElement }) => {
    window.localStorage.removeItem("clair.order-change-alert.dismissed.v1");
    const canvas = within(canvasElement);
    const alert = await canvas.findByRole("status", { name: "조제 오더가 수정되었습니다" });
    await expect(alert).toHaveTextContent("체중 변화로 빈도 조정");
    await expect(alert).toHaveTextContent(/합성 수의사 · .+ 수정/);
    await expect(within(alert).getByText("내용")).toHaveAttribute("data-slot", "badge");
    await expect(within(alert).getByText("사유")).toHaveAttribute("data-slot", "badge");
    const changeLine = alert.querySelector<HTMLElement>('[data-slot="order-change-content"]')!;
    for (const part of changeLine.querySelectorAll("span")) await expect(getComputedStyle(part).fontWeight).toBe("400");
    await expect(within(alert).queryByRole("button", { name: "변경 내용 보기" })).not.toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: "수정 알림 닫기" }));
    await waitFor(() => expect(canvas.queryByRole("status")).not.toBeInTheDocument());
    window.localStorage.removeItem("clair.order-change-alert.dismissed.v1");
  },
};
export const ManyOrderChanges: StoryObj<typeof TaskOrderChangeAlert> = {
  render: args => <TaskOrderChangeAlert {...args} />,
  args: { changes: [1, 2, 3, 4, 5].map(change), orderType: "조제", dismissKey: "story:many" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "외 2건 펼치기" }));
    await expect(canvas.getByText("합성 조제 오더 5")).toBeVisible();
  },
};
