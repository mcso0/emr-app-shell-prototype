import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";

import { EmrStatusGroupTitle } from "./status-group-title";

const meta = {
  title: "Design System/EMR/EmrStatusGroupTitle",
  component: EmrStatusGroupTitle,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The title of a group of work in one state: the shared state icon, the label and the count, 6px apart. Side panel queues use the plain count; table sections such as the dispensing instruction use the badge count.",
      },
    },
  },
  args: { state: "done", label: "완료", count: 3, countVariant: "plain" },
  render: (args) => <div className="p-6 text-sm"><EmrStatusGroupTitle {...args} /></div>,
} satisfies Meta<typeof EmrStatusGroupTitle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {
  play: async ({ canvasElement }) => {
    const title = canvasElement.querySelector("[data-slot='status-group-title']");
    const icon = title?.querySelector("svg");
    const label = title?.querySelector(".truncate");
    if (!icon || !label) throw new Error("The icon and the label must be visible.");
    await expect(icon.getBoundingClientRect().width).toBe(16);
    await expect(label.getBoundingClientRect().left - icon.getBoundingClientRect().right).toBe(6);
  },
};

export const Badge: Story = { args: { state: "rework", label: "수정", count: 2, countVariant: "badge" } };

export const AllStates: Story = {
  render: () => (
    <div className="flex flex-col gap-3 p-6 text-sm">
      {(["request", "to-do", "in-progress", "hold", "rework", "done", "cancel"] as const).map((state) => (
        <EmrStatusGroupTitle key={state} state={state} label={state} count={1} countVariant="badge" />
      ))}
    </div>
  ),
};
