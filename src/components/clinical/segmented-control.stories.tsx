import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";

import { SegmentedControl } from "@/components/clinical/segmented-control";

type Range = "today" | "week" | "month";

const items = [
  { value: "today", label: "오늘", count: 12 },
  { value: "week", label: "이번 주", count: 48 },
  { value: "month", label: "이번 달" },
] as const;

function RangeFilter({ size }: { size?: "sm" | "md" }) {
  const [value, setValue] = useState<Range>("today");
  return (
    <div className="grid justify-items-start gap-3">
      <SegmentedControl aria-label="조회 기간" items={items} value={value} onValueChange={setValue} size={size} />
      <output aria-label="합성 조회 기간">{value}</output>
    </div>
  );
}

const meta = {
  title: "Design System/UI/SegmentedControl",
  component: SegmentedControl,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "One choice out of a few, to narrow data or switch a view in place. It is not navigation. Arrow keys move inside the group.",
      },
    },
  },
  args: { "aria-label": "조회 기간", items: [...items], value: "today", onValueChange: () => undefined },
  render: () => <RangeFilter />,
} satisfies Meta<typeof SegmentedControl>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("radio", { name: /이번 주/ }));
    await expect(canvas.getByLabelText("합성 조회 기간")).toHaveTextContent("week");
  },
};

export const Small: Story = { render: () => <RangeFilter size="sm" /> };
