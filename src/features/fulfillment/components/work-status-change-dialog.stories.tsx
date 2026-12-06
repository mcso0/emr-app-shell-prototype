import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "@/components/clinical/button";
import { WorkStatusChangeDialog } from "./work-status-change-dialog";
import { buildWorkStatusNoticeTarget, markLocalWorkChange, useWorkStatusChangeNotice } from "../work-status-change-notice";

const workspace = "synthetic-work-status-notice";
const ackStorageKey = "clair.work-status-notice.v2";
const cancelledAt = "2026-12-05T14:05:48Z";
const completedAt = "2026-12-05T14:30:00Z";
type Item = { status: string; reason?: string | null; cancelledAt?: string | null; completedAt?: string | null };

/** One open lab sheet whose work item another user changes from the chart. */
function Harness({ initial, assignedToMe, id }: { initial: Item; assignedToMe: boolean; id: string }) {
  const [item, setItem] = useState<Item>(initial);
  const { notice, close } = useWorkStatusChangeNotice(workspace, "synthetic-actor", buildWorkStatusNoticeTarget({
    id, status: item.status, orderName: "합성 CBC 검사", members: [item],
    assignee: assignedToMe ? { assignedToUserId: "synthetic-actor", canManage: true } : null,
  }));
  return (
    <div className="flex gap-2 p-4">
      <p data-testid="work-status">{item.status}</p>
      <Button variant="outline" onClick={() => setItem({ status: "cancelled", reason: "합성 취소 사유", cancelledAt })}>다른 사용자가 취소</Button>
      <Button variant="outline" onClick={() => setItem({ status: "completed", completedAt })}>다른 사용자가 완료</Button>
      <Button variant="outline" onClick={() => { markLocalWorkChange(); setItem({ status: "completed", completedAt }); }}>내가 완료</Button>
      <WorkStatusChangeDialog notice={notice} onClose={close} orderType="임상병리" />
    </div>
  );
}

const meta = {
  title: "Features/Fulfillment/WorkStatusChangeDialog",
  component: Harness,
  parameters: { layout: "fullscreen" },
  beforeEach: () => {
    window.localStorage.removeItem(ackStorageKey);
  },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The assignee opens work that was cancelled from the chart. Once confirmed it stays closed. */
export const CancelledOnEntry: Story = {
  args: { id: "entry", assignedToMe: true, initial: { status: "cancelled", reason: "이 검사 필요없어요", cancelledAt } },
  play: async () => {
    const body = within(document.body);
    const dialog = await body.findByRole("dialog", { name: "임상병리 오더 취소 안내" });
    await expect(within(dialog).getByText("합성 CBC 검사")).toBeVisible();
    await expect(within(dialog).getByText("이 검사 필요없어요")).toBeVisible();
    await userEvent.click(within(dialog).getByRole("button", { name: "확인" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(JSON.parse(window.localStorage.getItem(ackStorageKey) ?? "[]")).toHaveLength(1);
  },
};

/** Someone who is not the assignee is not interrupted by work that was already cancelled. */
export const CancelledNotAssignee: Story = {
  args: { id: "other", assignedToMe: false, initial: { status: "cancelled", reason: "합성 사유", cancelledAt } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId("work-status")).toHaveTextContent("cancelled");
    await expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument();
  },
};

/** Whoever has the work open sees a cancellation or completion the moment it happens. */
export const ChangedWhileOpen: Story = {
  args: { id: "live", assignedToMe: false, initial: { status: "in_progress" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", { name: "다른 사용자가 완료" }));
    const completed = await body.findByRole("dialog", { name: "임상병리 오더 완료 안내" });
    await userEvent.click(within(completed).getByRole("button", { name: "확인" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole("button", { name: "다른 사용자가 취소" }));
    const cancelled = await body.findByRole("dialog", { name: "임상병리 오더 취소 안내" });
    await expect(within(cancelled).getByText("합성 취소 사유")).toBeVisible();
  },
};

/** The user's own completion in this tab does not open a notice. */
export const OwnCompletion: Story = {
  args: { id: "own", assignedToMe: true, initial: { status: "in_progress" } },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "내가 완료" }));
    await expect(within(canvasElement).getByTestId("work-status")).toHaveTextContent("completed");
    await expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument();
  },
};
