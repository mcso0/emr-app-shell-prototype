import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";
import { EmrFilterToggle } from "@/components/emr/filter-toggle";
import homeStyles from "@/features/home/components/home-workspace-layout.module.css";

import { CdsActionsPinIcon } from "@/components/cds-icons/actions-and-controls";

import { Toggle } from "@/components/clinical/toggle";

function HomeCompletedToggleCaller() {
  const [pressed, setPressed] = useState(false);
  return <div className="grid justify-items-start gap-3">
    <EmrFilterToggle className={`${homeStyles.compactAction} ${homeStyles.actionButton}`} aria-label="완료 포함" title={`완료 포함 · ${pressed ? "켜짐" : "꺼짐"}`}
      pressed={pressed} onPressedChange={setPressed}>완료 포함</EmrFilterToggle>
    <output aria-label="합성 완료 포함 설정">{pressed ? "완료 포함" : "완료 제외"}</output>
  </div>;
}

const meta = {
  title: "Design System/UI/Toggle",
  component: Toggle,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Use Toggle for one independently pressed state, such as a filter. Use ToggleGroup for a related set and Switch for a setting that applies at once. Icon-only toggles need an aria-label.",
      },
    },
  },
  argTypes: {
    size: { control: "radio", options: ["default", "sm", "icon", "icon-sm"] },
  },
  args: { children: "고정", defaultPressed: false, disabled: false, size: "default" },
} satisfies Meta<typeof Toggle>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Toggle size="sm">작게</Toggle>
      <Toggle>기본</Toggle>
      <Toggle size="icon-sm" aria-label="작은 고정"><CdsActionsPinIcon aria-hidden="true" /></Toggle>
      <Toggle size="icon" aria-label="고정" defaultPressed><CdsActionsPinIcon aria-hidden="true" /></Toggle>
    </div>
  ),
};

export const FilterToggleCaller: Story = {
  parameters: { controls: { disable: true } },
  render: () => <HomeCompletedToggleCaller />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "완료 포함" }));
    await expect(canvas.getByLabelText("합성 완료 포함 설정")).toHaveTextContent("완료 포함");
  },
};
