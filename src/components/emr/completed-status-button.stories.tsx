import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

import { EmrCompletedStatusButton } from "./completed-status-button";

const meta = {
  title: "Design System/EMR/EmrCompletedStatusButton",
  component: EmrCompletedStatusButton,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The header status of finished work. Dispensing, treatment, lab and imaging all show this green ✓ 완료. Pass menu items when finished work can still change, such as going back in progress; without them it only shows the state.",
      },
    },
  },
  args: { label: "완료" },
  render: (args) => <div className="p-6"><EmrCompletedStatusButton {...args} /></div>,
} satisfies Meta<typeof EmrCompletedStatusButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const StatusOnly: Story = {
  args: { label: "검사완료" },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "검사완료" });
    await expect(button).toBeDisabled();
    await expect(getComputedStyle(button).opacity).toBe("1");
  },
};

export const WithMenu: Story = {
  args: { label: "조제 완료", menu: <DropdownMenuItem>진행 중으로 변경</DropdownMenuItem> },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "조제 완료, 업무 상태 변경" }));
    await expect(await within(canvasElement.ownerDocument.body).findByRole("menuitem", { name: "진행 중으로 변경" })).toBeVisible();
  },
};
