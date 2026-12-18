import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "@/components/clinical/button";
import { ChartOrderDuplicateDialog, type ChartOrderExistingEntry } from "./chart-order-duplicate-dialog";

const id = (n: number) => `94000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const individualEntries: ChartOrderExistingEntry[] = [
  { orderId: id(1), name: "합성 조제약 A", confirmed: true, statusLabel: "조제중", timeLabel: "12/18 09:30" },
  { orderId: id(2), name: "합성 조제약 A", confirmed: false },
];
const setMemberEntries: ChartOrderExistingEntry[] = [
  { orderId: id(3), name: "합성 주사 B", confirmed: true, statusLabel: "대기", timeLabel: "12/18 10:05", setName: "합성 처치 세트" },
];

function Example({ dispensing = false, entries = individualEntries, title = "이미 추가된 오더입니다" }: {
  dispensing?: boolean;
  entries?: ChartOrderExistingEntry[];
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState("선택 전");
  const close = (next: string) => { setResult(next); setOpen(false); };
  return (
    <div className="grid gap-3">
      <Button onClick={() => setOpen(true)} size="sm" variant="outline">합성 오더 다시 고르기</Button>
      <p aria-label="합성 중복 확인 결과">{result}</p>
      <ChartOrderDuplicateDialog
        description="‘합성 조제약 A’ 오더가 이 차트에 이미 있습니다. 다른 시간대에 한 번 더 내리려면 ‘한 번 더 추가’를 눌러 주세요."
        editExisting={dispensing ? { onClick: () => close("기존 오더 수정") } : undefined}
        entries={entries}
        onAddAgain={() => close("한 번 더 추가")}
        onCancel={() => close("취소")}
        open={open}
        title={title}
      />
    </div>
  );
}

const meta = {
  title: "Features/Chart/Order Duplicate Dialog",
  component: Example,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component: "차트 오더 추가에서 이미 차트에 있는 오더를 다시 고를 때 묻는 창입니다. 같은 오더를 다른 시간대에 다시 내리는 것은 정상이라 막지 않고, 기존 오더(확정 여부·업무 상태·확정 시각·포함된 세트)를 보여 준 뒤 ‘한 번 더 추가’ 또는 ‘취소’를 고르게 합니다. 조제 개별 오더만 ‘기존 오더 수정하기’를 함께 보여 줍니다. 모든 값은 합성 데이터입니다.",
      },
    },
  },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

async function openDialog(canvasElement: HTMLElement, title: string) {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "합성 오더 다시 고르기" }));
  const popup = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: title });
  await waitFor(() => expect(popup).toBeVisible());
  return popup;
}

export const ConfirmedAndDraft: Story = {
  args: {},
  parameters: { docs: { description: { story: "확정 오더 1건(조제중·확정 시각)과 미확정 오더 1건이 이미 있는 경우입니다. 취소는 아무것도 더하지 않고, ‘한 번 더 추가’만 새 줄을 더합니다." } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    let popup = await openDialog(canvasElement, "이미 추가된 오더입니다");
    const list = within(popup).getByRole("list", { name: "이미 추가된 오더" });
    await expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await expect(list).toHaveTextContent("조제중");
    await expect(list).toHaveTextContent("12/18 09:30");
    await expect(within(popup).queryByRole("button", { name: "기존 오더 수정하기" })).toBeNull();
    await userEvent.click(within(popup).getByRole("button", { name: "취소" }));
    await waitFor(() => expect(popup).not.toBeVisible());
    await expect(canvas.getByLabelText("합성 중복 확인 결과")).toHaveTextContent("취소");
    popup = await openDialog(canvasElement, "이미 추가된 오더입니다");
    await userEvent.click(within(popup).getByRole("button", { name: "한 번 더 추가" }));
    await waitFor(() => expect(popup).not.toBeVisible());
    await expect(canvas.getByLabelText("합성 중복 확인 결과")).toHaveTextContent("한 번 더 추가");
  },
};

export const DispensingEditExisting: Story = {
  args: { dispensing: true },
  parameters: { docs: { description: { story: "조제 개별 오더는 ‘기존 오더 수정하기’로 이미 있는 오더를 고치러 갈 수 있습니다." } } },
  play: async ({ canvasElement }) => {
    const popup = await openDialog(canvasElement, "이미 추가된 오더입니다");
    await userEvent.click(within(popup).getByRole("button", { name: "기존 오더 수정하기" }));
    await waitFor(() => expect(popup).not.toBeVisible());
    await expect(within(canvasElement).getByLabelText("합성 중복 확인 결과")).toHaveTextContent("기존 오더 수정");
  },
};

export const SetMemberOverlap: Story = {
  args: { entries: setMemberEntries, title: "이미 추가된 오더가 세트에 있습니다" },
  parameters: { docs: { description: { story: "세트에서 체크한 항목이 개별 오더나 다른 세트 항목과 겹칠 때입니다. 기존 오더가 어느 세트에 들어 있는지 함께 보여 줍니다." } } },
  play: async ({ canvasElement }) => {
    const popup = await openDialog(canvasElement, "이미 추가된 오더가 세트에 있습니다");
    await expect(within(popup).getByRole("list", { name: "이미 추가된 오더" })).toHaveTextContent("합성 처치 세트에 포함");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(popup).not.toBeVisible());
    await expect(within(canvasElement).getByLabelText("합성 중복 확인 결과")).toHaveTextContent("취소");
  },
};
