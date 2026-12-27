import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { InstructionRevisionHistoryDialog } from "./instruction-revision-history";

const latestAt = "2026-11-27T01:52:20.000Z";
const sameMinuteAt = "2026-11-27T01:52:05.000Z";
const earlierAt = "2026-11-27T01:46:00.000Z";

const itemA = { itemName: "합성 품목 A", productName: "Synthetic tablet A" };

const meta = {
  title: "Features/Dispensing/Instruction Revision History",
  component: InstructionRevisionHistoryDialog,
  args: {
    open: true,
    onClose: () => {},
    orderName: "합성 조제 세트",
    orderType: "조제",
    reasons: new Map([
      [latestAt, "가려움이 줄어 용량을 줄임"],
      [earlierAt, "가려움이 심해 복용 횟수를 늘림"],
    ]),
    events: [
      {
        id: "common", at: "2026-11-26T08:20:00.000Z", actorName: "합성 테크니션",
        changes: [{ key: "instruction", label: "공통 지시", before: "없음", after: "분쇄 조제" }],
      },
      {
        id: "earlier", at: earlierAt, actorName: "합성 수의사 A",
        changes: [
          { key: "frequency", label: "복용 빈도", before: "SID", after: "BID", ...itemA },
          { key: "total", label: "요청 조제량", before: "22.54 TAB", after: "45.08 TAB", ...itemA },
        ],
      },
      {
        id: "same-minute", at: sameMinuteAt, actorName: "합성 수의사 B",
        changes: [{ key: "dose", label: "1회 용량", before: "1 PKT", after: "2 PKT", itemName: "합성 품목 B" }],
      },
      {
        id: "latest", at: latestAt, actorName: "합성 수의사 A",
        changes: [
          { key: "dose", label: "1회 용량", before: "3.22 TAB", after: "2.47 TAB", ...itemA },
          { key: "total", label: "요청 조제량", before: "45.08 TAB", after: "34.58 TAB", ...itemA },
          { key: "memo", label: "조제 메모", before: "가루 형태로 조제해주세요.", after: "알약을 반으로 분할해 가루 형태로 조제해주세요.", ...itemA },
        ],
      },
    ],
  },
} satisfies Meta<typeof InstructionRevisionHistoryDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    const days = within(dialog).getAllByTestId("instruction-revision-day");
    await waitFor(() => expect(within(days[0]).getByRole("heading", { name: "2026년 11월 27일" })).toBeVisible());
    await expect(within(days[1]).getByRole("heading", { name: "2026년 11월 26일" })).toBeVisible();

    // Orders edited in the same minute share one time line, each with its own requester.
    const [latest, earlier, common] = within(dialog).getAllByTestId("instruction-revision-event");
    await expect(latest).toHaveTextContent(/^10:52 수정 요청2오더 2건/);
    const [first, second] = within(latest).getAllByTestId("instruction-revision-item");
    await expect(within(first).getByRole("heading", { name: "합성 품목 A · Synthetic tablet A" })).toBeVisible();
    await expect(first).toHaveTextContent("요청자 합성 수의사 A");
    await expect(second).toHaveTextContent("요청자 합성 수의사 B");

    // The difference belongs to numbers only, and the reason is the last row when there is one.
    await expect(within(first).getByRole("row", { name: /1회 용량/ })).toHaveTextContent("1회 용량3.22 TAB2.47 TAB차이 -0.75");
    await expect(within(first).getByRole("row", { name: /조제 메모/ })).not.toHaveTextContent("차이");
    await expect(within(first).getAllByRole("row").at(-1)).toHaveTextContent("수정 사유가려움이 줄어 용량을 줄임");
    await expect(second).not.toHaveTextContent("수정 사유");
    await expect(within(earlier).getByRole("row", { name: /복용 빈도/ })).toHaveTextContent(/BID$/);

    // The set's common instruction is edited here, not requested.
    await expect(common).toHaveTextContent(/^17:20 수정1오더 1건세트 공통 지시수정자 합성 테크니션/);
  },
};

/** Within the hour the time line says how long ago; the day heading stays. */
export const JustChanged: Story = {
  args: {
    reasons: new Map(),
    events: [0, 5].map(minutes => ({
      id: `recent-${minutes}`, at: new Date(Date.now() - minutes * 60_000 - 1_000).toISOString(), actorName: "합성 수의사 A",
      changes: [{ key: "dose", label: "1회 용량", before: "1 TAB", after: "2 TAB", ...itemA }],
    })),
  },
  play: async ({ canvasElement }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "수정 이력" });
    const [now, earlier] = within(dialog).getAllByTestId("instruction-revision-event");
    await waitFor(() => expect(within(now).getByText(/^방금 전 수정 요청 · \d{2}:\d{2}$/)).toBeVisible());
    await expect(within(earlier).getByText(/^5분 전 수정 요청 · \d{2}:\d{2}$/)).toBeVisible();
  },
};

/** Long names stay on one line: the licensed name is cut first, then the hospital name, and never the requester. */
export const LongOrderNames: Story = {
  args: {
    reasons: new Map(),
    events: [{
      id: "long", at: latestAt, actorName: "합성 수의사 A",
      changes: [
        { itemName: "합성 아목시실린·클라불란산 정", productName: "Synthetic Amoxicillin and Clavulanate Potassium 250/62.5 mg Chewable Tablets for Dogs" },
        { itemName: "합성 아목시실린·클라불란산칼륨 250/62.5mg 소고기 맛 츄어블 정 소형견 및 고양이용", productName: "Synthetic Chewable Tablets" },
        itemA,
      ].map((item, index) => ({ key: `dose-${index}`, label: "1회 용량", before: "1 TAB", after: "2 TAB", ...item })),
    }],
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    await waitFor(() => expect(within(dialog).getByRole("heading", { name: /Synthetic tablet A$/ })).toBeVisible());
    const texts = within(dialog).getAllByTestId("instruction-revision-item")
      .map(item => item.querySelector<HTMLElement>("h4 [data-emr-cell-text-mode]")!);
    await expect(new Set(texts.map(text => text.getBoundingClientRect().height)).size).toBe(1);
    await expect(texts.map(text => text.scrollWidth > text.clientWidth)).toEqual([true, true, false]);
    for (const requester of within(dialog).getAllByText("합성 수의사 A")) {
      await expect(requester.getBoundingClientRect().right).toBeLessThanOrEqual(dialog.getBoundingClientRect().right);
    }
    // A cut line shows both names.
    await userEvent.hover(texts[0]);
    await waitFor(() => expect(body.getByText(/^합성 아목시실린·클라불란산 정 · Synthetic Amoxicillin .* for Dogs$/, { selector: "[data-slot=tooltip-content], [data-slot=tooltip-content] *" })).toBeVisible());
  },
};

/** Treatment uses the same dialog. */
export const Treatment: Story = {
  args: {
    orderType: "처치",
    orderName: "합성 처치",
    reasons: new Map(),
    events: [{
      id: "treatment", at: latestAt, actorName: "합성 수의사 A",
      changes: [{ key: "note", label: "처치 방법", before: "합성 처치 방법", after: "수정된 합성 처치 방법", itemName: "합성 처치" }],
    }],
  },
  play: async ({ canvasElement }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "수정 이력" });
    await waitFor(() => expect(within(dialog).getByRole("table", { name: "처치 오더 변경 내용" })).toBeVisible());
    await expect(dialog).not.toHaveTextContent("수정 사유");
  },
};

export const Empty: Story = {
  args: { events: [] },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog", { name: "수정 이력" });
    await waitFor(() => expect(within(dialog).getByText("수정 이력이 없습니다.")).toBeVisible());
  },
};
