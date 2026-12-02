import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";

import { ToggleGroup, ToggleGroupItem } from "@/components/clinical/toggle-group";

const weekdays = ["월", "화", "수", "목", "금", "토", "일"];

const meta = {
  title: "Design System/UI/ToggleGroup",
  component: ToggleGroup,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "A joined row of on/off options. With multiple, several may be pressed. For a choice that always has exactly one answer, use a segmented control.",
      },
    },
  },
  args: { "aria-label": "운영 요일" },
} satisfies Meta<typeof ToggleGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

export const OperatingDays: Story = {
  render: () => (
    <ToggleGroup aria-label="운영 요일" multiple size="sm" defaultValue={["월", "화", "수", "목", "금"]}>
      {weekdays.map((day) => (
        <ToggleGroupItem key={day} value={day} aria-label={`${day}요일 운영`}>{day}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  ),
  play: async ({ canvas }) => {
    const saturday = canvas.getByRole("button", { name: "토요일 운영" });
    await userEvent.click(saturday);
    await expect(saturday).toHaveAttribute("aria-pressed", "true");
  },
};
