import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";

import { RadioGroup, RadioGroupItem } from "@/components/clinical/radio-group";

function DispensingState() {
  const [value, setValue] = useState("waiting");
  return (
    <div className="grid justify-items-start gap-3">
      <RadioGroup aria-label="조제 상태" value={value} onValueChange={(next) => setValue(String(next))}>
        <RadioGroupItem value="waiting">대기</RadioGroupItem>
        <RadioGroupItem value="in_progress">진행 중</RadioGroupItem>
        <RadioGroupItem value="done" disabled>완료</RadioGroupItem>
      </RadioGroup>
      <output aria-label="합성 조제 상태">{value}</output>
    </div>
  );
}

const meta = {
  title: "Design System/UI/RadioGroup",
  component: RadioGroup,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component: "One choice out of a few options that all stay visible, inside a form. Each item carries its own label.",
      },
    },
  },
  args: { "aria-label": "조제 상태" },
  render: () => <DispensingState />,
} satisfies Meta<typeof RadioGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "진행 중" }));
    await expect(canvas.getByLabelText("합성 조제 상태")).toHaveTextContent("in_progress");
  },
};
