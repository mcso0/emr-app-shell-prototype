import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { ChartOrderConfirmationBadge, ChartOrderWorkStatus } from "./chart-order-status";
import type { ChartOrderPresentationRow } from "../chart-order-table-presentation";

const meta = {
  parameters: { docs: { description: { component: "차트 오더의 확정 상태와 수행 상태를 구분해 표시합니다. ChartOrderConfirmationBadge는 state와 onOpenDetail을 받고, ChartOrderWorkStatus는 row를 받고, menu가 있으면 업무 상태가 바로가기 메뉴 버튼이 됩니다. rows와 합성 콜백은 예제 설정입니다. 실제 확정, 취소와 업무 상태 판단은 차트 기능이 담당합니다." } } },
  title: "Features/Chart/Order status",
  component: ChartOrderConfirmationBadge,
  tags: ["autodocs"],
  args: { state: "ready", onOpenDetail: fn() },
} satisfies Meta<typeof ChartOrderConfirmationBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ConfirmationStates: Story = {
  parameters: { docs: { description: { story: "미확정, 미입력, 확정 배지를 비교하고 미입력 버튼의 상세 열기 콜백을 확인합니다." } } },
  render: args => <div className="flex gap-4 p-6">
    <ChartOrderConfirmationBadge {...args} state="ready" />
    <ChartOrderConfirmationBadge {...args} state="invalid" />
    <ChartOrderConfirmationBadge {...args} state="confirmed" />
  </div>,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const beforeBadge = canvas.getByText("미확정");
    const confirmedBadge = canvas.getByText("확정", { exact: true });
    const invalidBadge = canvas.getByRole("button", { name: "미입력" });
    const beforeStyle = getComputedStyle(beforeBadge);
    await expect({
      backgroundColor: beforeStyle.backgroundColor,
      borderRadius: beforeStyle.borderRadius,
      color: beforeStyle.color,
      fontSize: beforeStyle.fontSize,
      fontWeight: beforeStyle.fontWeight,
      height: beforeStyle.height,
      letterSpacing: beforeStyle.letterSpacing,
      paddingLeft: beforeStyle.paddingLeft,
      paddingBottom: beforeStyle.paddingBottom,
      paddingRight: beforeStyle.paddingRight,
      paddingTop: beforeStyle.paddingTop,
    }).toEqual({
      backgroundColor: "rgb(247, 250, 252)",
      borderRadius: "6px",
      color: "rgb(74, 85, 104)",
      fontSize: "12px",
      fontWeight: "500",
      height: "22px",
      letterSpacing: "0.3px",
      paddingLeft: "8px",
      paddingBottom: "3px",
      paddingRight: "8px",
      paddingTop: "3px",
    });
    await expect(Number.parseFloat(beforeStyle.lineHeight)).toBeCloseTo(16, 2);
    await expect(beforeStyle.boxShadow).toContain(
      "rgb(237, 242, 247) 0px 0px 0px 1px inset",
    );
    await expect(confirmedBadge.offsetWidth).toBeLessThan(beforeBadge.offsetWidth);
    await expect(confirmedBadge).toHaveStyle({
      backgroundColor: "rgb(240, 255, 244)",
      color: "rgb(39, 103, 73)",
    });
    await expect(getComputedStyle(confirmedBadge).boxShadow).toContain(
      "rgb(198, 246, 213) 0px 0px 0px 1px inset",
    );
    await expect(invalidBadge).toHaveStyle({
      backgroundColor: "rgb(255, 250, 240)",
      color: "rgb(192, 86, 33)",
    });
    await expect(getComputedStyle(invalidBadge).boxShadow).toContain(
      "rgb(254, 235, 200) 0px 0px 0px 1px inset",
    );
    await userEvent.click(invalidBadge);
    await expect(args.onOpenDetail).toHaveBeenCalledOnce();
    await expect(beforeBadge).toBeVisible();
    await expect(confirmedBadge).toBeVisible();
  },
};
const rows: ChartOrderPresentationRow[] = [
  { order: { id: "draft", status: "requested" }, runtimeRow: { orderConfirmationStatus: "draft" } },
  { order: { id: "no-task", status: "confirmed" } },
  { order: { id: "done", status: "confirmed" }, executionTask: { status: "complete", clinicalOrderType: "clinical_lab", attemptNo: 1 } },
  { order: { id: "cancelled-complete", status: "cancelled" }, executionTask: { status: "complete", clinicalOrderType: "clinical_lab", attemptNo: 1 } },
  { order: { id: "cancelled-no-task", status: "cancelled" } },
];
export const WorkStates: Story = {
  parameters: { docs: { description: { story: "합성 오더의 완료, 취소, 확정 전 상태와 키보드로 읽는 도움말을 확인합니다." } } },
  render: () => <div className="flex gap-8 p-8">{rows.map(row => <ChartOrderWorkStatus key={row.order.id} row={row} />)}</div>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("취소")).toHaveLength(2);
    await expect(canvas.getByText("완료")).toBeVisible();
    await userEvent.hover(canvas.getByLabelText("확정 후 업무 상태가 표시됩니다"));
    await userEvent.tab();
    await expect(canvas.getByLabelText("확정 후 업무 상태가 표시됩니다")).toHaveFocus();
    await expect(await within(canvasElement.ownerDocument.body).findByRole("tooltip")).toHaveTextContent("확정 후 업무 상태가 표시됩니다");
  },
};

export const WorkStatusShortcutMenu: Story = {
  parameters: { docs: { description: { story: "업무 상태를 누르면 그 오더에 맞는 바로가기 메뉴가 열립니다. menu가 없거나 항목이 없으면 글자로만 표시합니다. 합성 오더와 합성 콜백을 사용하며 실제 이동, 완료, 재요청, 취소와 권한 확인은 차트 기능이 담당합니다." } } },
  render: args => <div className="flex items-center gap-8 p-8">
    <ChartOrderWorkStatus
      row={{ order: { id: "with-menu", status: "confirmed" }, executionTask: { status: "in_progress", clinicalOrderType: "dispensing", attemptNo: 1 } }}
      menu={{ orderName: "합성 조제 오더", items: [
        { key: "open-work-screen", label: "지시서 보러가기", onSelect: args.onOpenDetail },
        { key: "complete", label: "완료 처리", onSelect: fn() },
        { key: "re-request", label: "재요청하기", separatorBefore: true, disabled: true, onSelect: fn() },
        { key: "cancel", label: "취소하기", variant: "destructive", onSelect: fn() },
      ] }}
    />
    <ChartOrderWorkStatus
      row={{ order: { id: "plain", status: "confirmed" }, executionTask: { status: "in_progress", clinicalOrderType: "other", attemptNo: 1 } }}
    />
    <ChartOrderWorkStatus
      row={{ order: { id: "empty-menu", status: "confirmed" }, executionTask: { status: "in_progress", clinicalOrderType: "other", attemptNo: 1 } }}
      menu={{ orderName: "합성 기타 오더", items: [] }}
    />
  </div>,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: /^합성 조제 오더 업무 상태 .+, 바로가기 메뉴$/ });
    await expect(canvas.getAllByRole("button")).toHaveLength(1);
    await expect(trigger).toHaveAttribute("data-instruction-order-id", "with-menu");
    await expect(getComputedStyle(trigger).paddingLeft).toBe("4px");
    await expect(getComputedStyle(trigger).paddingRight).toBe("4px");
    await userEvent.click(trigger);
    const items = await body.findAllByRole("menuitem");
    await expect(items.map(item => item.textContent)).toEqual(["지시서 보러가기", "완료 처리", "재요청하기", "취소하기"]);
    await expect(items[2]).toHaveAttribute("aria-disabled", "true");
    await expect(body.getAllByRole("separator")).toHaveLength(1);
    await userEvent.click(items[0]);
    await expect(args.onOpenDetail).toHaveBeenCalledOnce();
    await expect(args.onOpenDetail).toHaveBeenCalledWith(trigger);
  },
};
