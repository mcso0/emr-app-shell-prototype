import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, spyOn, userEvent, within, waitFor } from "storybook/test";
import { syntheticInstruction } from "../instruction-fixtures";
import type { InstructionItem } from "@/features/fulfillment/instruction-contract";
import type { InstructionIntent } from "../use-fulfillment-instruction";
import { InstructionActions, InstructionBody, InstructionDocumentOutputMenu } from "./instruction-workspace";

const detailInputs = syntheticInstruction.items[0].plan.detailInputs as Record<string, unknown>;

const mixedStatuses: Array<[string, InstructionItem["status"]]> = [
  ["합성 다", "in_progress"],
  ["합성 가", "paused"],
  ["합성 나", "in_progress"],
  ["합성 대기", "requested"],
  ["합성 완료", "completed"],
  ["합성 취소", "cancelled"],
  ["합성 반려", "returned"],
];

function Example({
  single = false,
  readOnly = false,
  failed = false,
  orderEditHold = false,
  busy = false,
  splitRoutes = false,
  queueType = "dispensing",
  displayConditions = false,
  width = 1100,
  detailedHistory = false,
  longQuantities = false,
  onOpenChart,
  onCopyLink,
}: {
  single?: boolean;
  readOnly?: boolean;
  failed?: boolean;
  orderEditHold?: boolean;
  busy?: boolean;
  splitRoutes?: boolean;
  queueType?: typeof syntheticInstruction.queueType;
  displayConditions?: boolean;
  width?: number;
  detailedHistory?: boolean;
  longQuantities?: boolean;
  onOpenChart: () => void;
  onCopyLink: () => void;
}) {
  const [document, setDocument] = useState(() => ({
    ...structuredClone(syntheticInstruction),
    queueType,
    pauseReason: orderEditHold ? ("order_edit" as const) : undefined,
    oralInstruction: queueType === "dispensing" ? {
      chartId: "28110000-0000-4000-8000-000000000011", revision: 1,
      instruction: "현재 차트 경구제 전체 지시입니다.\n여러 줄이어도 지시사항을 모두 확인할 수 있어요.",
      history: [], snapshots: [],
    } : undefined,
    isSet: !single,
    items: displayConditions ? [
      ...mixedStatuses.map(([name, status], index) => {
        const id = `synthetic-filter-${index}`;
        return { ...structuredClone(syntheticInstruction.items[0]), id, orderId: id, taskId: id, name, status };
      }),
      { ...structuredClone(syntheticInstruction.items[0]), name: "합성 수정" },
    ] : structuredClone(single ? syntheticInstruction.items.slice(0, 1) : syntheticInstruction.items)
      .map((item, index) => splitRoutes && index === 1 ? {
        ...item, plan: { ...item.plan, detailInputs: { ...item.plan.detailInputs as object, route: "topical" } },
      } : detailedHistory && index === 0 ? {
        ...item, plan: { ...item.plan, detailInputs: { ...detailInputs, durationDays: 5, totalQuantity: 5, guardianNote: "식후 바로 먹여 주세요." } },
      } : longQuantities && index === 0 ? {
        ...item, name: "합성 아목시실린·클라불란산 250/62.5mg 츄어블 정", plan: { ...item.plan, detailInputs: { ...detailInputs, dose: 10.25, totalQuantity: 143.5 } },
      } : longQuantities && index === 1 ? {
        ...item, plan: { ...item.plan, detailInputs: { ...detailInputs, frequency: "bid", totalQuantity: 28 } },
      } : item),
    changes: longQuantities ? [{
      ...syntheticInstruction.changes[0],
      before: { detailInputs: { ...detailInputs, dose: 12.75, totalQuantity: 178.5 }, instruction: syntheticInstruction.items[0].instruction },
      after: { detailInputs: { ...detailInputs, dose: 10.25, totalQuantity: 143.5 }, instruction: syntheticInstruction.items[0].instruction },
    }, {
      ...syntheticInstruction.changes[0],
      id: "synthetic-total-change",
      orderId: syntheticInstruction.items[1].orderId,
      before: { detailInputs: { ...detailInputs, frequency: "sid", totalQuantity: 14 } },
      after: { detailInputs: { ...detailInputs, frequency: "bid", totalQuantity: 28 } },
    }] : splitRoutes ? [
      ...syntheticInstruction.changes,
      {
        ...syntheticInstruction.changes[0],
        id: "synthetic-internal-change",
        orderId: syntheticInstruction.items[1].orderId,
        before: { calculationOutputs: { internalValue: 1 } },
        after: { calculationOutputs: { internalValue: 2 } },
      },
    ] : detailedHistory ? [
      ...syntheticInstruction.changes,
      // #14: a new 일수 that also changed the request quantity, and one memo of the note column.
      {
        ...syntheticInstruction.changes[0],
        id: "synthetic-days-change",
        createdAt: "2026-10-27T03:00:00Z",
        before: { detailInputs: { ...detailInputs, durationDays: 3, totalQuantity: 3, guardianNote: "식후 30분에 먹여 주세요." }, instruction: syntheticInstruction.items[0].instruction },
        after: { detailInputs: { ...detailInputs, durationDays: 5, totalQuantity: 5, guardianNote: "식후 바로 먹여 주세요." }, instruction: syntheticInstruction.items[0].instruction },
      },
    ] : syntheticInstruction.changes,
  }));
  const [error, setError] = useState<string | null>(null);
  const controller = {
    document: readOnly
      ? {
          ...document,
          canUnassign: false,
          canCompleteAll: false,
          canEditInstruction: false,
          items: document.items.map((item) => ({
            ...item,
            canAssign: false,
            canComplete: false,
            canReopen: false,
          })),
        }
      : document,
    assignees: [
      { userId: "synthetic-main", displayName: "담당 A" },
      { userId: "synthetic-sub", displayName: "담당 B" },
    ],
    loading: false,
    busy,
    error,
    refresh: () => setError(null),
    mutate: async (intent: InstructionIntent) => {
      if (failed) {
        setError("변경을 저장하지 못했습니다. 다시 시도해 주세요.");
        return false;
      }
      setDocument((previous) => ({
        ...previous,
        finalized:
          intent.action === "edit_instruction"
            ? previous.finalized
            : intent.action === "complete_all" ||
              (!previous.isSet && intent.action === "complete"),
        instruction:
          intent.action === "edit_instruction"
            ? intent.instruction
            : previous.instruction,
        changes: intent.action === "edit_instruction" ? [
          ...previous.changes,
          {
            id: "synthetic-common-instruction-change",
            orderId: previous.rootOrderId,
            createdAt: "2026-10-27T02:00:00Z",
            actorName: "합성 수의사",
            changeType: "amendment",
            before: { instruction: previous.instruction },
            after: { instruction: intent.instruction },
          },
        ] : previous.changes,
        items: previous.items.map((item) => {
          if (item.status === "cancelled") return item;
          if (
            intent.action === "complete_all" ||
            (intent.action === "complete" && item.id === intent.itemId)
          )
            return {
              ...item,
              status: "completed",
              canComplete: false,
              canReopen: true,
            };
          if (intent.action === "reopen" && item.id === intent.itemId)
            return {
              ...item,
              status: "in_progress",
              canComplete: true,
              canReopen: false,
            };
          if (intent.action === "assign" && item.id === intent.itemId)
            return {
              ...item,
              assigneeId: intent.assigneeId,
              assigneeName:
                intent.assigneeId === "synthetic-main" ? "담당 A" : "담당 B",
            };
          return item;
        }),
      }));
      return true;
    },
  };
  return (
    <div style={{ width, maxWidth: "100%" }}>
      <div className="flex items-center justify-end gap-2">
        <InstructionActions inDocumentToolbar workspaceId="synthetic-workspace" controller={controller} onChanged={() => {}} />
        <InstructionDocumentOutputMenu workspaceId="synthetic-workspace" controller={controller} onChanged={() => {}} onOpenChart={onOpenChart} onCopyLink={onCopyLink} />
      </div>
      <InstructionBody
        controller={controller}
        workspaceId="synthetic-workspace"
        onChanged={() => {}}
      />
    </div>
  );
}

const meta = {
  title: "Features/Dispensing/Instruction workspace",
  component: Example,
  args: { onOpenChart: fn(), onCopyLink: fn() },
  parameters: { layout: "padded" },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SetInstruction: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole("button", { name: "합성 품목 A 완료" }),
    );
    await waitFor(() => expect(body.getByRole("dialog")).toBeVisible());
    await userEvent.click(
      within(body.getByRole("dialog")).getByRole("button", { name: "완료" }),
    );
    // A completed row button stays pressable and reopens only that item.
    const completedA = canvas.getByRole("button", { name: "합성 품목 A 완료" });
    await expect(completedA).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(completedA);
    const rowReopen = within(await body.findByRole("dialog", { name: "합성 품목 A 완료를 취소하시겠습니까?" }));
    await expect(rowReopen.getByText("이 항목만 진행중으로 돌아갑니다.")).toBeVisible();
    await userEvent.click(rowReopen.getByRole("button", { name: "완료 취소" }));
    await waitFor(() => expect(canvas.getByRole("button", { name: "합성 품목 A 완료" })).toHaveAttribute("aria-pressed", "false"));
    await userEvent.click(canvas.getByRole("button", { name: "합성 품목 A 완료" }));
    await waitFor(() => expect(body.getByRole("dialog")).toBeVisible());
    await userEvent.click(within(body.getByRole("dialog")).getByRole("button", { name: "완료" }));
    await waitFor(() => expect(canvas.getByRole("button", { name: "합성 품목 A 완료" })).toHaveAttribute("aria-pressed", "true"));
    const completion = within(canvas.getByRole("group", { name: "조제 완료 보조 작업" }));
    await expect(completion.getByRole("button", { name: "조제 완료" })).toBeEnabled();
    await userEvent.click(completion.getByRole("button", { name: "업무 상태 변경" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "완료 항목 다시 진행" }));
    const reopen = within(await body.findByRole("dialog", { name: "진행 중으로 변경하시겠습니까?" }));
    await userEvent.click(reopen.getByRole("radio", { name: "합성 품목 A" }));
    await userEvent.click(reopen.getByRole("button", { name: "진행 중으로 변경" }));
    await expect(canvas.getByRole("button", { name: "합성 품목 A 완료" })).toBeEnabled();
    await expect(canvas.getByRole("button", { name: "합성 완료 품목 완료" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() =>
      expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  },
};
export const SingleInstruction: Story = {
  args: { single: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    // A one-item card has nothing to filter or sort and no status subheadings; density and more stay.
    await expect(canvas.getByRole("rowheader", { name: "합성 품목 A" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /^필터/ })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: /^정렬/ })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: /^테이블 보기 밀도/ })).toBeVisible();
    await expect(canvasElement.querySelectorAll("[data-instruction-section-heading]")).toHaveLength(0);
    await userEvent.click(canvas.getByRole("button", { name: /더 보기$/ }));
    await waitFor(async () => expect(await body.findByRole("menuitem", { name: "내용 복사" })).toBeVisible());
    // The copied text carries the same columns as the table, names first.
    const writeText = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      await userEvent.click(body.getByRole("menuitem", { name: "내용 복사" }));
      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
      const [, header, row] = String(writeText.mock.calls[0][0]).split("\n").map(line => line.split("\t"));
      await expect(header[0]).toBe("항목");
      await expect(header).toContain("빈도");
      await expect(row[0]).toBe("합성 품목 A");
      await expect(row).toHaveLength(header.length);
    } finally {
      writeText.mockRestore();
    }
  },
};
export const Compact: Story = {
  args: { width: 760 },
  play: async ({ args, canvasElement }) => {
    const more = within(canvasElement).getByRole("button", { name: "문서 추가 작업" });
    const body = within(canvasElement.ownerDocument.body);
    more.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(await body.findByRole("menuitem", { name: "오더 차트로 이동" }));
    await expect(args.onOpenChart).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(getComputedStyle(more).pointerEvents).not.toBe("none"));
    await userEvent.click(more);
    await userEvent.click(await body.findByRole("menuitem", { name: "지시서 링크 복사" }));
    await expect(args.onCopyLink).toHaveBeenCalledTimes(1);
  },
};
export const TreatmentWithHistory: Story = {
  args: { queueType: "treatment" },
  play: async ({ canvasElement }) => {
    // 처치 orders have neither 일수 nor 회분.
    await expect(canvasElement.querySelector('th[data-column-id="frequency"]')).not.toBeNull();
    await expect(canvasElement.querySelector('th[data-column-id="days"], th[data-column-id="doseCount"]')).toBeNull();
  },
};
const testFilterAndSort: NonNullable<Story["play"]> = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const clickMenuOption = async (name: string) => {
    const option = await body.findByRole("menuitemradio", { name });
    await waitFor(() => expect(option).toHaveStyle({ pointerEvents: "auto" }));
    await userEvent.click(option);
  };
  const visibleNames = () => Array.from(canvasElement.querySelectorAll('td[data-column-id="name"]'), (cell) => cell.textContent);
  const original = ["합성 다", "합성 가", "합성 나"];
  const groups = [
    ["새로 추가", ["합성 대기"]],
    ["수정됨", ["합성 수정"]],
    ["대기", original],
    ["완료", ["합성 완료"]],
    ["취소됨", ["합성 취소", "합성 반려"]],
  ] as const;
  const allNames = groups.flatMap(([, names]) => [...names]);
  await expect(visibleNames()).toEqual(allNames);

  const filter = canvas.getByRole("button", { name: "필터" });
  filter.focus();
  await userEvent.keyboard("{Enter}");
  const options = await body.findAllByRole("menuitemradio");
  // The shared view-control menu leads with 전체, then one option per order group.
  await expect(options).toHaveLength(6);
  await expect(options[0]).toHaveAccessibleName("전체");
  // One group of choices needs no menu title; the trigger already names it.
  await expect(body.queryByText("오더 그룹 필터")).not.toBeInTheDocument();
  await expect(options[0]).toHaveAttribute("aria-checked", "true");
  for (const [index, [label, names]] of groups.entries()) {
    await expect(options[index + 1]).toHaveAccessibleName(label);
    await expect(options[index + 1]).toHaveAttribute("aria-checked", "false");
    const count = within(options[index + 1]).getByText(String(names.length), { exact: true });
    await waitFor(() => expect(count).toBeVisible());
  }
  await userEvent.keyboard("{Escape}");

  for (const [label, names] of groups) {
    await userEvent.click(canvas.getByRole("button", { name: /^필터(?:,|$)/ }));
    await clickMenuOption(label);
    await expect(canvas.getByRole("button", { name: `필터, ${label}, 조건 1개 적용 중` })).toBeVisible();
    await expect(visibleNames()).toEqual(names);
    const headings = canvasElement.querySelectorAll("[data-instruction-section-heading]");
    await expect(headings).toHaveLength(1);
    await expect(within(headings[0] as HTMLElement).getByText(label, { exact: true })).toBeVisible();
  }
  await expect(canvas.getByText("1/8 완료")).toBeVisible();

  await userEvent.click(canvas.getByRole("button", { name: /^필터,/ }));
  await clickMenuOption("대기");
  const activeFilter = canvas.getByRole("button", { name: "필터, 대기, 조건 1개 적용 중" });

  for (const [label, order] of [
    ["오더명 오름차순", ["합성 가", "합성 나", "합성 다"]],
    ["오더명 내림차순", ["합성 다", "합성 나", "합성 가"]],
    ["작업 안 한 것 먼저", original],
    ["처방순", original],
  ] as const) {
    await userEvent.click(canvas.getByRole("button", { name: /^정렬,/ }));
    await clickMenuOption(label);
    await expect(canvas.getByRole("button", { name: `정렬, ${label}` })).toHaveTextContent(label);
    await waitFor(() => expect(visibleNames()).toEqual(order));
  }
  await userEvent.click(activeFilter);
  const selectedGroup = await body.findByRole("menuitemradio", { name: "대기", checked: true });
  await expect(selectedGroup).toHaveAttribute("aria-checked", "true");
  await clickMenuOption("전체");
  await waitFor(() => expect(visibleNames()).toEqual(allNames));
  await expect(canvas.getByRole("button", { name: /^필터$/ })).toBeVisible();
};

export const DispensingFilterAndSort: Story = {
  args: { displayConditions: true },
  play: testFilterAndSort,
};

export const TreatmentFilterAndSort: Story = {
  args: { displayConditions: true, queueType: "treatment", width: 760 },
  play: testFilterAndSort,
};

export const HistoryByRoute: Story = {
  args: { splitRoutes: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const oral = canvas.getByRole("button", { name: "합성 품목 A 완료" }).closest<HTMLElement>("[data-instruction-card]");
    const topical = canvas.getByRole("button", { name: "합성 품목 B 완료" }).closest<HTMLElement>("[data-instruction-card]");
    if (!oral || !topical) throw new Error("Expected separate oral and topical cards");

    await expect(within(topical).queryByRole("button", { name: "수정이력" })).not.toBeInTheDocument();
    await expect(topical.querySelector("[data-instruction-history-divider]")).toBeNull();
    await expect(oral.querySelector("[data-instruction-history-divider]")).toBeVisible();
    // The tooltip of a changed quantity names the field, the change with its unit, and the difference.
    const changedDose = oral.querySelector<HTMLElement>('[data-instruction-change="dose"]');
    if (!changedDose) throw new Error("Expected a changed dose");
    await userEvent.hover(changedDose);
    const tooltip = await waitFor(() => {
      const element = canvasElement.ownerDocument.querySelector<HTMLElement>('[data-slot="instruction-change-tooltip"]');
      if (!element) throw new Error("Expected the change tooltip");
      return element;
    });
    await expect(tooltip).toHaveTextContent(/^1회 용량수정 내용0\.25 → 0\.5 \S+수정 차이\+0\.25 \S+$/);
    await userEvent.unhover(changedDose);
    await userEvent.click(within(oral).getByRole("button", { name: "수정이력" }));
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    await expect(dialog).toHaveTextContent(/1회 용량0\.25 [A-Za-z]+0\.5 [A-Za-z]+차이 \+0\.25/);
    await waitFor(() => expect(within(dialog).getByRole("heading", { name: "합성 품목 A" })).toBeVisible());
    await expect(dialog).not.toHaveTextContent(/오후|오전/);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    await userEvent.click(within(topical).getByRole("button", { name: "합성 조제 세트 더 보기" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "세트 공통 지시 수정" }));
    const edit = within(await body.findByRole("dialog", { name: "세트 공통 지시 수정" }));
    const instruction = edit.getByRole("textbox", { name: "공통 지시" });
    await userEvent.clear(instruction);
    await userEvent.type(instruction, "변경된 공통 지시");
    await userEvent.click(edit.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());

    await expect(topical.querySelector("[data-instruction-history-divider]")).toBeVisible();
    await userEvent.click(within(topical).getByRole("button", { name: "수정이력" }));
    const topicalHistory = await body.findByRole("dialog", { name: "수정 이력" });
    await expect(topicalHistory).toHaveTextContent("공통 지시세트 공통 지시사항입니다.변경된 공통 지시");
    await expect(topicalHistory).not.toHaveTextContent("1회 용량");
  },
};
/** A changed quantity keeps every digit in view, and the 수정됨 group shows how much it changed. */
export const LongChangedQuantities: Story = {
  args: { longQuantities: true },
  play: async ({ canvasElement }) => {
    for (const [field, text] of [["dose", "12.75 → 10.25"], ["total", "178.5 → 143.5"]]) {
      const changed = canvasElement.querySelector<HTMLElement>(`[data-instruction-change="${field}"]`)!;
      await expect(changed).toHaveTextContent(text);
      await waitFor(() => {
        const cell = changed.closest("td")!.getBoundingClientRect();
        const range = canvasElement.ownerDocument.createRange();
        range.selectNodeContents(changed.firstElementChild!);
        expect(range.getBoundingClientRect().left).toBeGreaterThanOrEqual(cell.left);
        expect(range.getBoundingClientRect().right).toBeLessThanOrEqual(cell.right);
      });
    }
    const modified = canvasElement.querySelector<HTMLElement>('[data-instruction-section="modified"]')!;
    const headers = within(modified).getAllByRole("columnheader").map((header) => header.textContent);
    await expect(headers.slice(2, 11)).toEqual(["일수", "빈도", "회분", "1회 용량", "(차이)", "단위", "요청 조제량", "(차이)", "단위"]);
    // The other tables keep an empty place for the difference, so the same column lines up in all of them.
    const lefts = (root: Element) =>
      Array.from(root.querySelectorAll("th[data-column-id]"), (header) => Math.round(header.getBoundingClientRect().left));
    const others = [...canvasElement.querySelectorAll('[data-instruction-section]:not([data-instruction-section="modified"])')];
    await expect(others.length).toBeGreaterThan(0);
    for (const other of others) {
      await expect(other.querySelector('th[data-column-id="doseDifference"]')).toHaveTextContent(/^$/);
      await expect(other.querySelector('th[data-column-id="medicationGuide"]')).toHaveTextContent("복약지도");
      await waitFor(() => expect(lefts(other)).toEqual(lefts(modified)));
    }
    const differences = (field: string) =>
      Array.from(modified.querySelectorAll(`td[data-column-id="${field}Difference"]`), (cell) => cell.textContent);
    // An unchanged dose stays empty.
    await expect(differences("dose").sort()).toEqual(["", "(-2.5)"]);
    await expect(differences("total").sort()).toEqual(["(+14)", "(-35)"]);
    // The difference reads as part of its quantity and never covers it.
    for (const field of ["dose", "total"]) {
      const quantity = modified.querySelector(`[data-instruction-change="${field}"]`)!.getBoundingClientRect();
      const difference = modified.querySelector(`[data-instruction-difference="${field}"]`)!.getBoundingClientRect();
      await expect(difference.left - quantity.right).toBeGreaterThanOrEqual(2);
      await expect(difference.left - quantity.right).toBeLessThanOrEqual(6);
    }
    // Only the 수정됨 group names the difference; every group calls both units 단위.
    for (const section of canvasElement.querySelectorAll<HTMLElement>('[data-instruction-section]:not([data-instruction-section="modified"])')) {
      await expect(within(section).queryByRole("columnheader", { name: /차이/ })).not.toBeInTheDocument();
      await expect(within(section).getAllByRole("columnheader", { name: "단위" })).toHaveLength(2);
    }
  },
};

export const HistoryShowsChangedCells: Story = {
  args: { detailedHistory: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    // #8: the row note marks only the memo that changed; the other memos read as usual.
    const changedNotes = canvasElement.querySelectorAll('[data-instruction-note-change="note"]');
    // 일수 and the 회분 it changes read in their own cells, so the note does not repeat them.
    await expect(canvas.getByRole("button", { name: "일수 5, 변경 내용 보기" })).toHaveTextContent("3 → 5");
    await expect(canvas.getByRole("button", { name: "회분 10, 변경 내용 보기" })).toHaveTextContent("6 → 10");
    await expect(canvasElement.querySelector('[data-instruction-note-change="days"]')).toBeNull();
    await expect(changedNotes).toHaveLength(1);
    await expect(changedNotes[0]).toHaveTextContent("보호자 전달 메모: 식후 30분에 먹여 주세요. → 식후 바로 먹여 주세요.");
    await expect(changedNotes[0]).not.toHaveTextContent("오더별 지시");
    await expect(changedNotes[0].closest("td")).toHaveTextContent("오더별 지시: 합성 지시사항입니다.");
    await expect(canvas.getByRole("button", { name: "보호자 전달 메모 식후 바로 먹여 주세요., 변경 내용 보기" })).toBeVisible();
    // A changed line reads like a changed cell: no band behind it, the old value in gray.
    for (const line of canvasElement.querySelectorAll<HTMLElement>("[data-instruction-note-change]")) {
      await expect(getComputedStyle(line).backgroundColor).toBe("rgba(0, 0, 0, 0)");
      await expect(getComputedStyle(line.firstElementChild!).color).not.toBe(getComputedStyle(line.children[1]).color);
    }
    await userEvent.click(canvas.getByRole("button", { name: "수정이력" }));
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    const events = within(dialog).getAllByTestId("instruction-revision-event");
    await expect(events).toHaveLength(2);
    const latest = within(events[0]);
    // When and who, the item it changed, and only the changed cells by their screen names.
    await waitFor(() => expect(latest.getByRole("heading", { name: "합성 품목 A" })).toBeVisible());
    await expect(events[0]).toHaveTextContent(/12:00 수정 요청.*요청자 합성 수의사/);
    await expect(latest.queryByText("수정", { exact: true })).not.toBeInTheDocument();
    const grid = latest.getByLabelText("조제 오더 변경 내용");
    await expect(grid).toHaveTextContent(/일수35차이 \+2요청 조제량3 [A-Za-z]+5 [A-Za-z]+차이 \+2/);
    await expect(grid).toHaveTextContent("보호자 전달 메모식후 30분에 먹여 주세요.식후 바로 먹여 주세요.");
    await expect(grid).not.toHaveTextContent("오더별 지시");
    // Both edits are on one day, which is named once.
    await expect(within(dialog).getAllByText("2026년 10월 27일")).toHaveLength(1);
    await expect(events[1]).toHaveTextContent(/10:00 수정 요청/);
    await expect(dialog).not.toHaveTextContent("오더 수정");
  },
};
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("button", { name: "합성 품목 A 완료" }),
    ).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "수정이력" }));
    await waitFor(() =>
      expect(
        within(canvasElement.ownerDocument.body).getByRole("dialog"),
      ).toBeVisible(),
    );
  },
};

const verifyDisabledCompletion: NonNullable<Story["play"]> = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const group = canvas.getByRole("group", { name: "조제 완료 보조 작업" });
  const complete = within(group).getByRole("button", { name: "조제 완료" });
  const arrow = within(group).getByRole("button", { name: "업무 상태 변경" });
  await expect(complete).toBeDisabled();
  await expect(arrow).toBeDisabled();
  await expect(getComputedStyle(group).backgroundColor).toBe("rgb(245, 245, 245)");
  await expect(getComputedStyle(complete).backgroundColor).toBe(getComputedStyle(arrow).backgroundColor);
  await expect(getComputedStyle(complete).color).toBe(getComputedStyle(arrow).color);
};

export const OrderEditHold: Story = {
  args: { orderEditHold: true },
  play: async (context) => {
    await verifyDisabledCompletion(context);
    await expect(within(context.canvasElement).getByText("수의사가 오더를 수정 중입니다.")).toBeVisible();
  },
};

export const SavingCompletion: Story = {
  args: { busy: true },
  play: verifyDisabledCompletion,
};

export const SaveFailure: Story = {
  args: { failed: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "조제 완료" }));
    const dialog = within(body.getByRole("dialog"));
    await waitFor(() =>
      expect(
        dialog.getByText("미완료 항목 2개도 함께 완료됩니다."),
      ).toBeVisible(),
    );
    await userEvent.click(dialog.getByRole("button", { name: "완료" }));
    await expect(dialog.getByRole("alert")).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "취소" }));
    await waitFor(() =>
      expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await expect(
      canvas.getByRole("button", { name: "합성 품목 A 완료" }),
    ).toBeEnabled();
  },
};

export const CommonInstruction: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "조제 완료" }));
    await userEvent.click(
      within(body.getByRole("dialog")).getByRole("button", { name: "완료" }),
    );
    await waitFor(() =>
      expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await userEvent.click(canvas.getByRole("button", { name: "문서 추가 작업" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "세트 공통 지시 수정" }));
    const dialog = within(body.getByRole("dialog"));
    await userEvent.clear(dialog.getByRole("textbox", { name: "공통 지시" }));
    await userEvent.type(
      dialog.getByRole("textbox", { name: "공통 지시" }),
      "변경된 공통 지시",
    );
    await userEvent.click(dialog.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await expect(
      canvas.getAllByText("변경된 공통 지시", { exact: true })[0],
    ).toBeVisible();
    // After the whole task is completed the row buttons stay pressed; pressing one offers to reopen that item and the task.
    const completedA = canvas.getByRole("button", { name: "합성 품목 A 완료" });
    await expect(completedA).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("button", { name: "합성 품목 B 완료" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(completedA);
    const rowReopen = within(await body.findByRole("dialog", { name: "합성 품목 A 완료를 취소하시겠습니까?" }));
    await expect(rowReopen.getByText("이 항목과 조제 업무가 진행중으로 돌아갑니다.")).toBeVisible();
    await userEvent.click(rowReopen.getByRole("button", { name: "닫기" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const OralInstructionVisibility: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("complementary", { name: "경구제 전체 지시사항" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "경구제 전체 지시사항 숨기기" }));
    await expect(canvas.queryByRole("complementary")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "경구제 전체 지시사항 보기" }));
    await expect(canvas.getByRole("complementary")).toHaveTextContent("현재 차트 경구제 전체 지시입니다.");
  },
};

let executionReads: string[] = [];
export const ExecutionHistoryInRow: Story = {
  name: "Card menu without execution history",
  beforeEach: () => {
    const original = globalThis.fetch;
    executionReads = [];
    globalThis.fetch = async (input, init) => {
      const path = String(input);
      if (!path.endsWith('/synthetic-item-a/execution')) return original(input, init);
      executionReads.push(path);
      return Response.json({ ok: true, context: {
        workspaceId: "synthetic-row-history", workItemId: "synthetic-item-a",
        taskId: "28150000-0000-4000-8000-000000000001", orderId: "28140000-0000-4000-8000-000000000001", encounterId: "28120000-0000-4000-8000-000000000001",
        attemptNo: 1, clinicalOrderType: "dispensing", workItemRevision: 1,
        status: "completed", isCurrentAttempt: true, resultRequired: true,
        canRecord: false, planSnapshot: {}, planSha256: "a".repeat(64), results: [],
      } });
    };
    return () => { globalThis.fetch = original; };
  },
  render: () => <InstructionBody workspaceId="synthetic-row-history" onChanged={() => {}} controller={{
    document: { ...structuredClone(syntheticInstruction), canEditInstruction: false,
      items: syntheticInstruction.items.map((item, index) => ({ ...item, resultRequired: false, hasResult: index === 0, canComplete: false, canReopen: false, canAssign: false })) },
    assignees: [], loading: false, busy: false, error: null, refresh: () => {},
    mutate: async () => { throw new Error("History-only access must not mutate work"); },
  }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
    await expect(canvas.queryByRole("button", { name: "합성 품목 A 수행기록·이력" })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "합성 조제 세트 더 보기" }));
    // The card menu keeps only copy actions (#19); it no longer opens 수행기록 or refreshes the document.
    await waitFor(async () => expect(await body.findByRole("menuitem", { name: "내용 복사" })).toBeVisible());
    await expect(body.queryByRole("menuitem", { name: "수행기록" })).not.toBeInTheDocument();
    await expect(body.queryByRole("menuitem", { name: "지시서 새로고침" })).not.toBeInTheDocument();
    await expect(executionReads).toEqual([]);
  },
};


export const LongInstructionRows: Story = {
  render: () => <div style={{ width: 760, maxWidth: "100%" }}><InstructionBody workspaceId="synthetic-long-instructions" onChanged={() => {}} controller={{
    document: { ...structuredClone(syntheticInstruction), canEditInstruction: false,
      instruction: "세트 공통 지시의 첫 번째 줄입니다.\n세트 공통 지시의 두 번째 줄입니다.",
      items: syntheticInstruction.items.map((item, index) => ({
        ...item,
        name: index === 0 ? "긴 이름의 합성 오더 품목 ".repeat(5).trim() : item.name,
        instruction: "개별 지시의 첫 번째 줄입니다.\n개별 지시의 두 번째 줄입니다.",
        plan: {
          ...item.plan,
          detailInputs: {
            ...item.plan.detailInputs as object,
            doseUnit: index === 0 ? "application" : "T",
            totalQuantityUnit: index === 1 ? "synthetic long dispensing unit" : "APPL",
          },
        },
        canComplete: false, canReopen: false, canAssign: false,
      })) },
    assignees: [], loading: false, busy: false, error: null, refresh: () => {}, mutate: async () => false,
  }} /></div>,
};

const guidanceValues = [
  { medicationInstruction: "with_meal", storageMethod: "room_temp_light_protected" },
  { medicationInstruction: "any_time", storageMethod: "refrigerated_light_protected" },
  { medicationInstruction: "before_meal", storageMethod: "refrigerated" },
  { medicationInstruction: "after_meal", storageMethod: "room_temp" },
];

/** Every 복약지도 and 보관 value stays readable when the columns shrink to their minimum width. */
export const GuidanceValuesFit: Story = {
  render: () => <div style={{ width: 760, maxWidth: "100%" }}><InstructionBody workspaceId="synthetic-guidance-values" onChanged={() => {}} controller={{
    document: { ...structuredClone(syntheticInstruction), changes: [],
      items: guidanceValues.map((values, index) => {
        const id = `synthetic-guidance-${index}`;
        return {
          ...structuredClone(syntheticInstruction.items[0]), id, orderId: id, taskId: id, name: `합성 품목 ${index + 1}`,
          plan: { detailInputs: { ...detailInputs, ...values } },
        };
      }) },
    assignees: [], loading: false, busy: false, error: null, refresh: () => {}, mutate: async () => false,
  }} /></div>,
  play: async ({ canvasElement }) => {
    await canvasElement.ownerDocument.fonts.ready;
    const texts = (column: string) => Array.from(canvasElement.querySelectorAll<HTMLElement>(`td[data-column-id="${column}"] [data-emr-cell-text-mode]`));
    await waitFor(() => expect(texts("medicationGuide").map((text) => text.textContent)).toEqual(["식사와 함께", "시간 무관", "식전", "식후"]));
    await expect(texts("storage").map((text) => text.textContent)).toEqual(["실온·차광", "냉장·차광", "냉장", "실온"]);
    for (const text of [...texts("medicationGuide"), ...texts("storage")]) {
      await expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
    }
  },
};
