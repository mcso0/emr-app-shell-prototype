import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "@/components/clinical/button";
import type { ChartOrderSetPreview, ChartOrderSetPreviewItem } from "@/features/hospital-admin/server-order-catalog-core";
import {
  ChartOrderSetConfigurationDialog,
  type ChartOrderSetConfigurationEntry,
} from "./chart-order-set-configuration-dialog";

type SyntheticItem = {
  name: string;
  english?: string;
  optional?: boolean;
  excluded?: boolean;
  quantitySource?: ChartOrderSetPreviewItem["quantitySource"];
};

function entry(key: string, displayName: string, items: SyntheticItem[], change: Partial<ChartOrderSetConfigurationEntry> = {}): ChartOrderSetConfigurationEntry {
  const id = (index: number) => `${key}-item-${index}`;
  return {
    key,
    displayName,
    isRangePrice: false,
    rangeInput: "",
    loading: false,
    englishNames: Object.fromEntries(items.flatMap((item, index) => (item.english ? [[id(index), item.english]] : []))),
    preview: {
      items: items.map((item, index) => ({
        revisionItemId: id(index),
        workspaceCatalogItemId: id(index),
        defaultSelected: !item.optional,
        selected: !item.optional && !item.excluded,
        speciesCompatible: !item.excluded,
        quantity: 1,
        quantitySource: item.quantitySource ?? "fixed_one",
        appliedSnapshot: { displayName: item.name, targetSpecies: item.excluded ? ["cat"] : ["dog", "cat"] },
      })),
    } as unknown as ChartOrderSetPreview,
    ...change,
  };
}

const dispensing = entry("a", "합성 간 보호 조제 세트", [
  { name: "합성 조제약 가 10mg", english: "Synthetic Tablet A 10 mg" },
  { name: "Synthetic Syrup B", english: "Synthetic Syrup B" },
  { name: "합성 조제약 다 5mg", english: "Synthetic Capsule C 5 mg", optional: true },
  { name: "합성 고양이 조제약 라", english: "Synthetic Feline Tablet D", optional: true, excluded: true },
]);
const longName = entry("b", "합성 만성 신장질환 3단계 고혈압 동반 노령 환자 장기 유지 관리 조제 세트", [
  { name: "합성 조제약 마 2.5mg", english: "Synthetic Tablet E 2.5 mg" },
  { name: "합성 조제약 바", english: "Synthetic Powder F", optional: true },
]);
const lab = entry("c", "합성 건강검진 검사 세트", Array.from({ length: 11 }, (_, index) => ({ name: `합성 검사 항목 ${index + 1}` })));

function Example({ entries, failApply = false }: { entries: ChartOrderSetConfigurationEntry[]; failApply?: boolean }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(entries);
  const [result, setResult] = useState("선택 전");
  const update = (key: string, change: Partial<ChartOrderSetConfigurationEntry>) =>
    setCurrent((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));
  return (
    <div className="grid gap-3">
      <Button onClick={() => setOpen(true)} size="sm" variant="outline">합성 세트 고르기</Button>
      <p aria-label="합성 세트 추가 결과">{result}</p>
      <ChartOrderSetConfigurationDialog
        applying={false}
        entries={current}
        open={open}
        onApply={(selections) => {
          if (failApply) {
            update(selections[0].key, { error: "합성 저장 오류입니다. 다시 시도해 주세요." });
            return;
          }
          setResult(selections.map(({ key, intent }) => `${key}:${intent.items.filter((item) => item.selected).length}`).join(" "));
          setOpen(false);
        }}
        onOpenChange={setOpen}
        onPreview={(key) => update(key, { error: undefined, preview: dispensing.preview })}
        onRangeInputChange={(key, rangeInput) => update(key, { rangeInput })}
      />
    </div>
  );
}

const meta = {
  title: "Features/Chart/Order Set Configuration Dialog",
  component: Example,
  tags: ["autodocs"],
  args: { entries: [dispensing] },
  parameters: {
    docs: {
      description: {
        component: "차트 오더 추가에서 고른 세트의 구성을 정하는 창입니다. 고른 세트를 모두 한 화면에 보여 주고 마지막 버튼으로 한 번에 추가하므로, 추가하기 전에는 어느 세트든 다시 고칠 수 있습니다. 항목은 기본 항목과 추가 항목으로 나누고, 항목을 모두 해제한 세트는 추가에서 빠집니다. 항목이 9개 이상이면 두 열로 보여 주고, 세트가 여러 개일 때는 접어 둡니다. 모든 값은 합성 데이터입니다.",
      },
    },
  },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

async function openDialog(canvasElement: HTMLElement) {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "합성 세트 고르기" }));
  const popup = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: /^세트 구성 선택/ });
  await waitFor(() => expect(popup).toBeVisible());
  return within(popup);
}

export const SingleSet: Story = {
  name: "세트 한 개",
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog.queryByText("세트 1개")).not.toBeInTheDocument();
    await expect(dialog.queryByRole("button", { name: /접기|펼치기/ })).not.toBeInTheDocument();
    await expect(dialog.getByText("2/3 선택됨")).toBeVisible();
    // The two lines stay even when both names are the same.
    await expect(dialog.getAllByText("Synthetic Syrup B")).toHaveLength(2);
    await expect(dialog.getByRole("checkbox", { name: "합성 고양이 조제약 라 구성 선택" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(dialog.getByText("합성 조제약 다 5mg"));
    await expect(dialog.getByText("3/3 선택됨")).toBeVisible();
  },
};

export const MultipleSets: Story = {
  name: "세트 여러 개",
  args: { entries: [dispensing, longName, lab] },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog.getByText("세트 3개")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "합성 건강검진 검사 세트 항목 펼치기" })).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(dialog.getByText("합성 조제약 마 2.5mg"));
    await expect(dialog.getByText("0/2 선택됨")).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "세트 2개 추가" }));
    await waitFor(() => expect(within(canvasElement).getByLabelText("합성 세트 추가 결과")).toHaveTextContent("a:2 c:11"));
  },
};

export const LongLabSet: Story = {
  name: "항목이 많은 검사 세트",
  args: { entries: [lab] },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog.getByText("차트에 추가할 항목을 선택해 주세요.")).toBeVisible();
    await expect(dialog.getByText("11/11 선택됨")).toBeVisible();
  },
};

export const LoadFailed: Story = {
  name: "한 세트를 불러오지 못했을 때",
  args: { entries: [dispensing, { ...longName, preview: null, error: "합성 조회 오류입니다. 다시 시도해 주세요." }] },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog.getByRole("button", { name: "세트 1개 추가" })).toBeEnabled();
    await userEvent.click(dialog.getByRole("button", { name: "다시 불러오기" }));
    await expect(dialog.getByRole("button", { name: "세트 2개 추가" })).toBeEnabled();
  },
};

export const EditableQuantityAndRange: Story = {
  name: "수량과 가격 범위 입력",
  args: {
    entries: [
      entry("d", "합성 수액 세트", [{ name: "합성 수액", english: "Synthetic Fluid", quantitySource: "manual_at_apply" }], {
        isRangePrice: true,
        rangeBasis: "patient_weight_kg",
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    const add = dialog.getByRole("button", { name: "세트 추가" });
    await expect(add).toBeDisabled();
    await userEvent.type(dialog.getByLabelText("합성 수액 세트 가격 범위 입력"), "4.2");
    await expect(add).toBeEnabled();
    const quantity = dialog.getByLabelText("합성 수액 구성 수량");
    await userEvent.clear(quantity);
    await expect(add).toBeDisabled();
    await userEvent.type(quantity, "2");
    await expect(add).toBeEnabled();
  },
};
