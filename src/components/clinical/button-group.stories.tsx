import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { CdsNavigationChevronDownIcon } from "@/components/cds-icons/navigation";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";

const meta = {
  title: "Design System/UI/ButtonGroup",
  component: ButtonGroup,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Joins a main action and a narrow menu button. Every button in a group uses the same variant and size. Add ButtonGroupSeparator between buttons without a visible border.",
      },
    },
  },
  args: { "aria-label": "업무 액션" },
} satisfies Meta<typeof ButtonGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SplitAction: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <ButtonGroup aria-label="조제 상태 액션">
        <Button size="sm">조제 시작</Button>
        <ButtonGroupSeparator />
        <Button size="icon-sm" aria-label="조제 상태 액션 열기"><CdsNavigationChevronDownIcon aria-hidden="true" /></Button>
      </ButtonGroup>
      <ButtonGroup aria-label="검사 상태 액션">
        <Button size="sm" variant="outline">검사 완료</Button>
        <Button size="icon-sm" variant="outline" aria-label="검사 상태 액션 열기"><CdsNavigationChevronDownIcon aria-hidden="true" /></Button>
      </ButtonGroup>
    </div>
  ),
};
