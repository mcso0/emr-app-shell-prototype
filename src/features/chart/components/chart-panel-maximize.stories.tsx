import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "@/components/clinical/button";
import { Input } from "@/components/clinical/input";
import { ChartPanelActionGroup, ChartPanelMaximizeButton } from "./chart-figma-workspace";
import { ChartPanelMaximize, ChartPanelMaximizedHeader, chartPanelMaximizedBodyClassName, type ChartPanelMaximizeContext } from "./chart-panel-maximize";

const context: ChartPanelMaximizeContext = { patientName: "합성 환자", patientMeta: "합성 품종 · 암컷 · 7세", chartDate: "26.10.11", visitLabel: "재진", doctorName: "합성 수의사" };

function Example({ title }: { title: string }) {
  const [maximized, setMaximized] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const actions = <Button type="button" variant="ghost" size="sm" onClick={() => setDetailOpen((current) => !current)}>합성 상세 {detailOpen ? "닫기" : "열기"}</Button>;
  return <div className="flex h-[640px] w-full max-w-[960px] flex-col gap-2 p-4">
    <p className="text-sm text-muted-foreground">패널 밖 합성 영역</p>
    <ChartPanelMaximize maximized={maximized} title={title} onMaximizedChange={setMaximized} onEscape={() => { if (!detailOpen) return false; setDetailOpen(false); return true; }}>
      <div className={maximized ? "flex min-h-0 flex-1 flex-col" : "contents"}>
        {maximized ? <ChartPanelMaximizedHeader title={title} context={context} actions={actions} onMinimize={() => setMaximized(false)} /> : null}
        <div className={maximized ? chartPanelMaximizedBodyClassName : "contents"}>
          <section aria-label={`${title} 패널`} className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-border bg-background p-3">
            {maximized ? null : <div className="flex h-7 items-center justify-between">
              <h2 className="text-sm font-semibold leading-5 text-foreground">{title}</h2>
              <ChartPanelActionGroup><ChartPanelMaximizeButton panelLabel={title} onClick={() => setMaximized(true)} />{actions}</ChartPanelActionGroup>
            </div>}
            <Input aria-label="합성 입력" placeholder="입력한 내용은 크게 보기에서도 그대로입니다." />
            {detailOpen ? <output aria-label="합성 상세">합성 상세가 열려 있습니다.</output> : null}
          </section>
        </div>
      </div>
    </ChartPanelMaximize>
  </div>;
}

const meta = {
  title: "Features/Chart/Panel Maximize",
  component: Example,
  tags: ["autodocs"],
  args: { title: "Plan/Order" },
  parameters: { docs: { description: { component: "차트 패널의 크게 보기 틀입니다. 패널을 다시 만들지 않고 화면 전체를 덮는 창으로 옮기므로 입력 중인 내용과 열린 상태가 그대로 남습니다. S/O와 Plan/Order 패널만 사용합니다. 윗줄에는 패널 이름, 환자와 차트 정보, 패널의 원래 동작, 담당의, 작게 보기 버튼이 놓입니다." } } },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

export const KeepsStateAndRestoresFocus: Story = {
  parameters: { docs: { description: { story: "입력한 값을 유지한 채 크게 보기로 열고, Esc는 열린 상세부터 닫은 뒤 크게 보기를 닫습니다. 닫으면 포커스가 크게 보기 버튼으로 돌아옵니다." } } },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.type(canvas.getByRole("textbox", { name: "합성 입력" }), "합성 메모");
    await userEvent.click(canvas.getByRole("button", { name: "Plan/Order 크게 보기" }));
    const dialog = within(await body.findByRole("dialog", { name: "Plan/Order 크게 보기" }));
    const input = dialog.getByRole("textbox", { name: "합성 입력" });
    await expect(input).toHaveValue("합성 메모");
    await waitFor(() => expect(dialog.getByRole("button", { name: "작게 보기" })).toHaveFocus());
    await expect(dialog.getByRole("heading", { name: "Plan/Order" })).toBeVisible();
    await expect(dialog.getByText("합성 품종 · 암컷 · 7세")).toBeVisible();
    await expect(dialog.getByText("차트 26.10.11")).toBeVisible();
    await userEvent.type(input, " 추가");
    await userEvent.click(dialog.getByRole("button", { name: "합성 상세 열기" }));
    await expect(dialog.getByLabelText("합성 상세")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog.queryByLabelText("합성 상세")).not.toBeInTheDocument());
    await expect(body.getByRole("dialog", { name: "Plan/Order 크게 보기" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog", { name: "Plan/Order 크게 보기" })).not.toBeInTheDocument());
    await expect(canvas.getByRole("textbox", { name: "합성 입력" })).toHaveValue("합성 메모 추가");
    await waitFor(() => expect(canvas.getByRole("button", { name: "Plan/Order 크게 보기" })).toHaveFocus());
  },
};

export const MinimizeButton: Story = {
  args: { title: "Subject/Object" },
  parameters: { docs: { description: { story: "작게 보기 버튼으로 원래 화면에 돌아옵니다." } } },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Subject/Object 크게 보기" }));
    const dialog = within(await body.findByRole("dialog", { name: "Subject/Object 크게 보기" }));
    await userEvent.click(dialog.getByRole("button", { name: "작게 보기" }));
    await waitFor(() => expect(body.queryByRole("dialog", { name: "Subject/Object 크게 보기" })).not.toBeInTheDocument());
    await expect(canvas.getByRole("region", { name: "Subject/Object 패널" })).toBeVisible();
  },
};
