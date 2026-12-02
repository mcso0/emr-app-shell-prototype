import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";

import { LineTabs, type LineTabItem } from "./line-tabs";

const items: LineTabItem<string>[] = [
  { value: "all", label: "전체", count: 8 },
  { value: "waiting", label: "대기", count: 3 },
  { value: "done", label: "완료", count: 5 },
  { value: "canceled", label: "취소", disabled: true },
];

function Caller() {
  const [value, setValue] = useState("all");
  return (
    <div className="grid w-full max-w-lg gap-3">
      <LineTabs aria-label="합성 목록 필터" items={items} value={value} onValueChange={setValue} />
      <output aria-label="합성 선택 필터">{value}</output>
    </div>
  );
}

const meta = {
  title: "Design System/UI/LineTabs",
  component: LineTabs,
  tags: ["autodocs"],
  parameters: {
    docs: { description: { component: "Underline tabs built from a list of items, for filters above a list. Built on the open source Tabs." } },
  },
  args: { "aria-label": "합성 목록 필터", items, value: "all", onValueChange: () => undefined },
  render: () => <Caller />,
} satisfies Meta<typeof LineTabs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("tab", { name: /대기/ }));
    await expect(canvas.getByLabelText("합성 선택 필터")).toHaveTextContent("waiting");
  },
};
