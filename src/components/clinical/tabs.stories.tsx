import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/clinical/tabs";

const meta = {
  title: "Design System/UI/Tabs",
  component: Tabs,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component: "Underline tabs that switch the panel below them. The active tab keeps a 2px ink underline. Name the list with aria-label.",
      },
    },
  },
  render: () => (
    <Tabs defaultValue="profile">
      <TabsList aria-label="환자 정보">
        <TabsTab value="profile">기본 정보</TabsTab>
        <TabsTab value="history">진료 이력</TabsTab>
        <TabsTab value="billing" disabled>수납</TabsTab>
      </TabsList>
      <TabsPanel value="profile">합성 기본 정보</TabsPanel>
      <TabsPanel value="history">합성 진료 이력</TabsPanel>
    </Tabs>
  ),
} satisfies Meta<typeof Tabs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "진료 이력" }));
    await expect(canvas.getByText("합성 진료 이력")).toBeVisible();
  },
};
