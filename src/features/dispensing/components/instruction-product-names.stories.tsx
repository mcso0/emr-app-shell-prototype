import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { syntheticInstruction } from "../instruction-fixtures";
import { InstructionBody } from "./instruction-workspace";

type Row = { name: string; en: string; ko: string; compound: string; guardian: string; d: Record<string, unknown> };
const rows: Row[] = [
  { name: "Prednisolone 정", en: "Prednicare 1 mg Tablets", ko: "Prednisolone 정", compound: "총 정수와 분할 단위를 확인하고, 분할 정제는 확정된 수의사 지시와 대조한다.", guardian: "0.5정을 한 번 투여하세요.",
    d: { dose: 0.5, doseUnit: "tablet", frequency: "once", durationDays: 1, totalQuantity: 0.5, totalQuantityUnit: "tablet", route: "PO", medicationInstruction: "any_time", storageMethod: "room_temp_light_protected" } },
  { name: "Maropitant 정", en: "Cerenia 16 mg Tablets for Dogs", ko: "Maropitant 정", compound: "총 정수와 분할 단위를 확인하고, 분할 정제는 확정된 수의사 지시와 대조한다.", guardian: "식전에 1회 1정씩 하루 1회, 3일간 투여하세요.",
    d: { dose: 1, doseUnit: "tablet", frequency: "sid", durationDays: 3, totalQuantity: 3, totalQuantityUnit: "tablet", route: "PO", medicationInstruction: "before_meal", storageMethod: "room_temp" } },
  { name: "Bromhexine Hydrochloride 경구용산제", en: "Bisolvon 10 mg/g Oral Powder", ko: "Bromhexine Hydrochloride 경구용산제", compound: "제품명·함량·1회량·빈도·총량을 확정된 오더와 대조한다.", guardian: "정해진 시간에 1회 2g씩 하루 1회, 5일간 투여하세요.",
    d: { dose: 2, doseUnit: "g", frequency: "sid", durationDays: 5, totalQuantity: 10, totalQuantityUnit: "g", route: "PO", medicationInstruction: "any_time", storageMethod: "room_temp" } },
];

// Master UK VMD orders: Korean item name in the table, licensed English product name beside it,
// and memos without a product-name prefix (production review 2026-12-18).
function Example() {
  const base = syntheticInstruction.items[0];
  const document = {
    ...structuredClone(syntheticInstruction),
    name: "만성 기관지염 조제 세트",
    instruction: "",
    changes: [],
    items: rows.map((row, index) => ({
      ...structuredClone(base),
      id: `opt-${index}`, orderId: `opt-${index}`, taskId: `opt-${index}`,
      name: row.name, instruction: "",
      plan: { detailInputs: { ...row.d, guardianNote: row.guardian, compoundNote: row.compound } },
      sourceSnapshot: { dispensingLineage: { dispensingProfileSnapshot: { englishProductName: row.en, koreanDraftName: row.ko } } },
    })),
  };
  const controller = {
    document, assignees: [{ userId: "synthetic-main", displayName: "담당 A" }],
    loading: false, busy: false, error: null, refresh: () => {}, mutate: async () => true,
  };
  return <div style={{ width: 1400 }}><InstructionBody controller={controller} workspaceId="synthetic-workspace" onChanged={() => {}} /></div>;
}
const meta = { title: "Features/Dispensing/Instruction product names", component: Example, parameters: { layout: "padded" } } satisfies Meta<typeof Example>;
export default meta;
export const KoreanAndEnglishNames: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("rowheader", { name: "Prednisolone 정 · Prednicare 1 mg Tablets" })).toBeVisible();
    await expect(canvas.queryByText(/Prednicare 1 mg Tablets:/)).not.toBeInTheDocument();
  },
};
