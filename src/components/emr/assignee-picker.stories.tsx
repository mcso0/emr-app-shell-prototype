import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { EmrAssigneeCell, EmrAssigneeIdentity, type EmrAssigneeOption } from "./assignee-picker";
import { EmrWorkEntryAction } from "./work-entry-action";

// Synthetic staff shaped like clair_list_fulfillment_eligible_assignees (15 people, 4 departments).
const staff: EmrAssigneeOption[] = [
  { userId: "u-me", displayName: "송민재", title: "테크니션", department: "진료지원" },
  { userId: "u-t2", displayName: "합성 테크니션 B", title: "테크니션", department: "진료지원" },
  { userId: "u-t3", displayName: "합성 테크니션 C", title: "테크니션", department: "진료지원" },
  ...["A", "B", "C", "D", "E", "F"].map((suffix) => ({ userId: `u-v${suffix}`, displayName: `합성 수의사 ${suffix}`, title: "수의사", department: "진료" })),
  ...["A", "B", "C", "D"].map((suffix) => ({ userId: `u-d${suffix}`, displayName: `합성 데스크 ${suffix}`, title: "데스크", department: "데스크" })),
  { userId: "u-h1", displayName: "합성 원장 A", title: "병원장", department: "경영" },
  { userId: "u-h2", displayName: "합성 원장 B", title: "병원장", department: "경영" },
];

function CellExample({ allowUnassigned = false, initial = "u-vA" as string | null, options = staff }) {
  const [assignee, setAssignee] = useState<string | null>(initial);
  const name = options.find((person) => person.userId === assignee)?.displayName ?? null;
  return (
    <div className="flex items-center gap-6 p-6">
      <EmrAssigneeCell
        name={name}
        label="피모벤단 1.25mg 정 담당자"
        options={options}
        currentUserId={assignee}
        actorUserId="u-me"
        allowUnassigned={allowUnassigned}
        onSelect={setAssignee}
      />
      <EmrAssigneeIdentity name={name} label="읽기 전용 담당자" />
      <span data-testid="selected" className="text-sm">{name ?? "미지정"}</span>
    </div>
  );
}

const meta = {
  title: "Design System/EMR/EmrAssigneeCell",
  component: CellExample,
  parameters: {
    docs: {
      description: {
        component:
          "조제·처치·차트·임상·영상 공통 담당자 셀. 24px 둥근 아바타만 보이고 이름은 툴팁. 선택 목록: 나 맨 위, 부서별 묶음(진료지원·진료 먼저), 현재 담당자 진한 글자+체크, 8명 이상이면 검색, 최대 높이 후 스크롤.",
      },
    },
  },
} satisfies Meta<typeof CellExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DispensingItem: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "피모벤단 1.25mg 정 담당자 합성 수의사 A" }));
    const picker = await page.findByTestId("emr-assignee-picker");
    const list = within(picker);
    await expect(list.getByRole("combobox", { name: "담당자 검색" })).toBeInTheDocument();
    const options = list.getAllByRole("option");
    await expect(options[0]).toHaveTextContent("송민재(나)");
    await expect(list.getByRole("option", { name: /^합성 수의사 A\s?· 수의사$/ })).toHaveAttribute("aria-current", "true");
    await userEvent.type(list.getByRole("combobox", { name: "담당자 검색" }), "데스크 B");
    await userEvent.click(list.getByRole("option", { name: /^합성 데스크 B\s?· 데스크$/ }));
    await waitFor(() => expect(canvas.getByTestId("selected")).toHaveTextContent("합성 데스크 B"));
  },
};

export const ChartPlanningWithUnassigned: Story = {
  args: { allowUnassigned: true, initial: null },
};

export const ShortListWithoutSearch: Story = {
  args: { options: staff.slice(0, 4), initial: "u-me" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: /^피모벤단 1.25mg 정 담당자/ }));
    const picker = within(await page.findByTestId("emr-assignee-picker"));
    await expect(picker.queryByRole("combobox", { name: "담당자 검색" })).toBeNull();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(page.queryByTestId("emr-assignee-picker")).toBeNull());
  },
};

/** #4 담당하기 확인 창: 담당자 미지정 → 나, 업무 [조제] 오더명 · 환자. */
export const ClaimDialog: Story = {
  render: () => (
    <div className="flex gap-3 p-6">
      <EmrWorkEntryAction
        mode="claim"
        scopeKey="story:claim-one"
        authorityKey="story:claim-one"
        description="나를 담당자로 지정하고 바로 조제를 시작합니다."
        assignment={{ actorName: "송민재", kind: "조제", items: ["피모벤단 1.25mg 정"], patientName: "콩이" }}
        onConfirm={() => Promise.resolve(true)}
      />
      <EmrWorkEntryAction
        mode="claim"
        scopeKey="story:claim-many"
        authorityKey="story:claim-many"
        description="나를 담당자로 지정하고 바로 조제를 시작합니다."
        assignment={{ actorName: "송민재", kind: "조제", items: ["피모벤단 1.25mg 정", "푸로세미드 10mg 정", "에날라프릴 2.5mg 정"], patientName: "콩이" }}
        onConfirm={() => Promise.resolve(true)}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getAllByRole("button", { name: "담당하기" })[0]);
    const dialog = within(await page.findByRole("dialog", { name: "이 업무를 담당하시겠습니까?" }));
    await expect(dialog.getAllByRole("definition")[0]).toHaveTextContent("미지정 → 송민재(나)");
    await expect(dialog.getAllByRole("definition")[1]).toHaveTextContent("조제피모벤단 1.25mg 정· 콩이");
  },
};
