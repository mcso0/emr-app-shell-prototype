import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { InstructionRevisionHistoryDialog } from "./instruction-revision-history";

const latestAt = "2026-11-27T01:52:00.000Z";

const meta = {
  title: "Features/Dispensing/Instruction Revision History",
  component: InstructionRevisionHistoryDialog,
  args: {
    open: true,
    onClose: () => {},
    orderName: "합성 조제 세트",
    orderType: "조제",
    reasons: new Map([[latestAt, "체중 감소로 용량을 다시 계산했습니다."]]),
    events: [
      {
        id: "first", at: "2026-11-25T05:10:00.000Z", actorName: "합성 수의사 B",
        changes: [{ key: "frequency", label: "복용 빈도", before: "BID", after: "TID", itemName: "합성 품목 B" }],
      },
      {
        id: "latest", at: latestAt, actorName: "합성 수의사 A",
        changes: [
          { key: "dose", label: "1회 용량", before: "3.22 TAB", after: "2.47 TAB", itemName: "합성 품목 A" },
          { key: "days", label: "일수", before: "3", after: "5", detail: "요청 조제량 18 → 25 TAB", itemName: "합성 품목 A" },
          { key: "memo", label: "보호자 전달 메모", before: "식후 30분에 먹여 주세요.", after: "식후 바로 먹이고, 토하면 다시 먹이지 말고 병원으로 연락해 주세요.", itemName: "합성 품목 A" },
        ],
      },
      {
        id: "common", at: "2026-11-26T08:30:00.000Z", actorName: "합성 테크니션",
        changes: [{ key: "instruction", label: "공통 지시", before: "없음", after: "분쇄 조제" }],
      },
    ],
  },
} satisfies Meta<typeof InstructionRevisionHistoryDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Timeline: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    const events = within(dialog).getAllByTestId("instruction-revision-event");
    await waitFor(() => expect(within(events[0]).getByRole("heading", { name: "합성 품목 A" })).toBeVisible());
    // Newest first, each with its own date; a common instruction is edited here, an order is requested by the vet.
    await expect(events[0]).toHaveTextContent("11.27 · 10:52 · 합성 수의사 A 요청");
    await expect(events[1]).toHaveTextContent("11.26 · 17:30 · 합성 테크니션 수정");
    await expect(events[2]).toHaveTextContent("11.25 · 14:10 · 합성 수의사 B 요청");
    // The reason lines up with the values instead of sitting in its own box.
    const reason = within(events[0]).getByText("체중 감소로 용량을 다시 계산했습니다.");
    const dose = within(events[0]).getByText("2.47 TAB").closest("dd")!;
    await expect(reason.getBoundingClientRect().left).toBe(dose.getBoundingClientRect().left);
  },
};

export const Empty: Story = {
  args: { events: [] },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    await waitFor(() => expect(within(dialog).getByText("수정 이력이 없습니다.")).toBeVisible());
  },
};
