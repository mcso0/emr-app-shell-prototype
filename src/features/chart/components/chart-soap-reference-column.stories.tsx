import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Toaster } from "@/components/ui/sonner";
import { createDefaultWorkspaceVitalSettingsSnapshot } from "@/features/patient-vitals/workspace-vital-settings";
import { ChartSoapReferenceColumn, type ChartSoapReferenceChart } from "./chart-soap-reference-column";

type State = "full" | "first-visit" | "partial" | "pending-only" | "read-error" | "no-permission";
type ExampleArgs = { canPaste: boolean; onOpenChart: (encounterId: string, chartId: string) => void; onOpenLabResult: (target: { date?: string; orderId: string; workItemId: string }) => void; onPaste: (text: string) => void; state: State };

const workspaceId = "storybook-soap-reference";
const patientId = "synthetic-reference-patient";
const encounterId = "97000000-0000-4000-8000-000000000001";
const priorEncounterId = "97000000-0000-4000-8000-000000000002";
const vitalSettings = createDefaultWorkspaceVitalSettingsSnapshot(false);
const charts: ChartSoapReferenceChart[] = [
  { chartId: "synthetic-chart-2", encounterId: priorEncounterId, clinicalAt: "2026-10-09T02:00:00Z", detail: "합성 이전 평가", groups: [
    { key: "s", label: "S · 주관적", text: "합성 보호자 설명 첫째 줄\n합성 보호자 설명 둘째 줄" },
    { key: "o", label: "O · 객관적", text: "합성 관찰 기록" },
  ] },
  { chartId: "synthetic-chart-1", encounterId: "97000000-0000-4000-8000-000000000003", clinicalAt: "2026-10-07T02:00:00Z", detail: "합성 초기 평가 외 1", groups: [
    { key: "s", label: "S · 주관적", text: "합성 초기 설명" },
  ] },
];
const workItem = (index: number, createdAt: string, status: string, name: string) => ({
  id: `97000000-0000-4000-9000-00000000000${index}`, orderId: `97000000-0000-4000-a000-00000000000${index}`, encounterId: index === 1 ? encounterId : priorEncounterId,
  workspaceId, patientId, queueType: "lab", orderType: "lab", status, priority: "normal", createdAt, updatedAt: createdAt, requestCycle: 1, rowRevision: 1,
  requestedByUserId: "synthetic-vet", sourceSnapshot: { billingReflectionEnabled: false, detail: {}, orderDisplayName: name },
});
const resultRows = [
  { id: "r1", analyteName: "합성 항목 가", value: "18.2", unit: "K/µL", referenceRange: "6.0 ~ 17.0", judgment: "high", resultValueKind: "numeric" },
  { id: "r2", analyteName: "합성 항목 나", value: "62", unit: "U/L", referenceRange: "10 ~ 125", judgment: "normal", resultValueKind: "numeric" },
  { id: "r3", analyteName: "합성 항목 다", value: "4.1", unit: "g/dL", referenceRange: "5.2 ~ 8.2", judgment: "low", resultValueKind: "numeric" },
];

/** Answers the column's reads with synthetic data for one state. Returns the cleanup. */
function installReads(state: State) {
  const oldFetch = globalThis.fetch;
  let failing = state === "read-error";
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.origin);
    const root = `/api/workspaces/${workspaceId}`;
    if (!url.pathname.startsWith(root)) return oldFetch(input, init);
    if (url.pathname === `${root}/staff`) return Response.json({ ok: true, staff: [] });
    if (url.pathname === `${root}/fulfillment/work-items`) {
      if (state === "no-permission") return Response.json({ ok: false, denialReason: "permission_missing" }, { status: 403 });
      if (failing) { failing = false; return Response.json({ ok: false, error: "db_read_failed" }, { status: 500 }); }
      const workItems = state === "first-visit" ? []
        : state === "pending-only" ? [workItem(5, "2026-10-11T01:00:00Z", "in_progress", "합성 혈액 검사"), workItem(3, "2026-10-11T01:05:00Z", "requested", "합성 화학 검사")]
        // The newest day has no result yet, so it is not offered. The day before has one result and two orders still open.
        : state === "partial" ? [workItem(5, "2026-10-11T01:00:00Z", "requested", "합성 오늘 검사"), workItem(2, "2026-10-09T01:00:00Z", "completed", "합성 지난 검사"), workItem(3, "2026-10-09T01:05:00Z", "in_progress", "합성 혈액 검사"), workItem(6, "2026-10-09T01:10:00Z", "requested", "합성 화학 검사")]
        : [workItem(1, "2026-10-11T01:00:00Z", "completed", "합성 혈액 검사"), workItem(2, "2026-10-09T01:00:00Z", "completed", "합성 지난 검사"), workItem(4, "2026-10-08T01:00:00Z", "cancelled", "합성 취소 검사")];
      return Response.json({ ok: true, status: 200, workItems });
    }
    if (url.pathname === `${root}/lab-imaging/result-entries`) {
      const item = [1, 2].map((index) => workItem(index, "", "completed", "")).find((candidate) => candidate.id === url.searchParams.get("workItemId"));
      if (!item) return Response.json({ ok: true, status: 200, savedResult: null });
      return Response.json({ ok: true, status: 200, workspaceId, workItemId: item.id, orderId: item.orderId, encounterId: item.encounterId, resultId: `synthetic-result-${item.id}`,
        entryWriteRevision: 1, resultDefinitionSnapshot: { schemaVersion: 1 }, rows: item.encounterId === encounterId ? resultRows : resultRows.slice(1, 2), priorResults: [] });
    }
    if (url.pathname === `${root}/patient-vitals/history`) {
      if (state === "read-error") return Response.json({ ok: false, error: "db_read_failed" }, { status: 500 });
      const current = { id: "v2", encounterId, patientId, measuredAt: "2026-10-11T05:02:00Z", weightKg: 12, temperatureC: 39.2, heartRateBpm: 123, respiratoryRateRpm: 28, bloodPressureSystolicMmhg: 123, bloodPressureDiastolicMmhg: 111 };
      const previous = { id: "v1", encounterId: priorEncounterId, patientId, measuredAt: "2026-10-09T05:00:00Z", weightKg: 12.1, temperatureC: 38.9, heartRateBpm: 118, respiratoryRateRpm: 26 };
      return Response.json({ ok: true, status: 200, measurements: state === "first-visit" ? [] : state === "partial" ? [current] : [current, previous], nextCursor: null, canWriteVitals: false });
    }
    return Response.json({ ok: false, error: "storybook-unhandled-api" }, { status: 503 });
  };
  return () => { globalThis.fetch = oldFetch; };
}

function Example({ canPaste, onOpenChart, onOpenLabResult, onPaste, state }: ExampleArgs) {
  const [chartsStatus, setChartsStatus] = useState<"ready" | "error">(state === "read-error" ? "error" : "ready");
  return (
    <>
      <div className="grid h-[900px] w-[400px] bg-[var(--emr-surface-workspace)]">
        <ChartSoapReferenceColumn
          id="synthetic-soap-reference"
          workspaceId={workspaceId}
          patientId={patientId}
          encounterId={encounterId}
          charts={state === "first-visit" ? [] : state === "partial" ? charts.slice(1) : charts}
          chartsStatus={chartsStatus}
          firstVisit={state === "first-visit"}
          vitalSettings={vitalSettings}
          canPaste={canPaste}
          onPaste={onPaste}
          onOpenChart={onOpenChart}
          onOpenLabResult={onOpenLabResult}
          onRetryCharts={() => setChartsStatus("ready")}
        />
      </div>
      <Toaster />
    </>
  );
}

const meta = {
  title: "Features/Chart/SOAP Reference Column",
  component: Example,
  tags: ["autodocs"],
  args: { state: "full", canPaste: true, onPaste: fn(), onOpenChart: fn(), onOpenLabResult: fn() },
  argTypes: { state: { control: "select", options: ["full", "first-visit", "partial", "pending-only", "read-error", "no-permission"] } },
  beforeEach: ({ args }) => installReads(args.state),
  parameters: { docs: { description: { component: "S/O 크게 보기의 참고 기록 칸입니다. 같은 환자의 지난 차트 S/O, 검사 결과, 바이탈을 읽기 전용으로 보여 주고, 각 패널의 내용을 S/O 본문에 붙여 넣을 수 있습니다. 날짜 목록에는 기록이 있는 날짜만 나옵니다." } } },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PasteAndChooseDate: Story = {
  parameters: { docs: { description: { story: "세 패널에 기록이 있는 경우입니다. 복사 아이콘과 더보기 메뉴로 본문에 붙여 넣고, 날짜 목록에서 다른 날짜의 기록을 고릅니다. 취소된 검사는 날짜 목록에 나오지 않습니다." } } },
  play: async ({ args, canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const soap = within(canvas.getByRole("heading", { name: "지난 차트 S/O" }).closest("section")!);
    await expect(soap.getByText("합성 관찰 기록")).toBeVisible();
    await userEvent.click(soap.getByRole("button", { name: "본문에 붙여넣기" }));
    await expect(args.onPaste).toHaveBeenLastCalledWith("지난 차트 S/O · 26.10.09\nS · 주관적\n합성 보호자 설명 첫째 줄\n합성 보호자 설명 둘째 줄\nO · 객관적\n합성 관찰 기록");
    await userEvent.click(soap.getByRole("combobox", { name: "지난 차트 날짜" }));
    await userEvent.click(await body.findByRole("option", { name: /26\.10\.07/ }));
    await expect(soap.getByText("합성 초기 설명")).toBeVisible();
    await userEvent.click(soap.getByRole("button", { name: "지난 차트 S/O 더보기" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "해당 차트로 이동하기" }));
    await expect(args.onOpenChart).toHaveBeenLastCalledWith("97000000-0000-4000-8000-000000000003", "synthetic-chart-1");

    const lab = within(canvas.getByRole("heading", { name: "검사 결과" }).closest("section")!);
    await waitFor(() => expect(lab.getByText("합성 항목 가")).toBeVisible());
    await expect(lab.getByText("높음")).toBeVisible();
    await userEvent.click(lab.getByRole("button", { name: "검사 결과 더보기" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "S/O에 붙여넣기" }));
    await expect(args.onPaste).toHaveBeenLastCalledWith("검사 결과 · 26.10.11\n합성 항목 가: 18.2 K/µL (참고 범위 6.0 ~ 17.0, 높음)\n합성 항목 나: 62 U/L (참고 범위 10 ~ 125, 정상)\n합성 항목 다: 4.1 g/dL (참고 범위 5.2 ~ 8.2, 낮음)");
    await userEvent.click(lab.getByRole("combobox", { name: "검사일" }));
    await expect(body.queryByRole("option", { name: /26\.10\.08/ })).not.toBeInTheDocument();
    await userEvent.click(await body.findByRole("option", { name: /26\.10\.09/ }));
    await waitFor(() => expect(lab.queryByText("합성 항목 가")).not.toBeInTheDocument());
    await expect(lab.getByText("합성 항목 나")).toBeVisible();
    await userEvent.click(lab.getByRole("button", { name: "검사 결과 더보기" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "해당 결과지로 이동하기" }));
    await expect(args.onOpenLabResult).toHaveBeenLastCalledWith({ date: "2026-10-09", orderId: "97000000-0000-4000-a000-000000000002", workItemId: "97000000-0000-4000-9000-000000000002" });

    const vital = within(canvas.getByRole("heading", { name: "바이탈" }).closest("section")!);
    await waitFor(() => expect(vital.getByRole("table", { name: "바이탈 비교" })).toBeVisible());
    await expect(vital.getByRole("columnheader", { name: "26.10.09" })).toBeVisible();
    await userEvent.click(vital.getByRole("button", { name: "본문에 붙여넣기" }));
    await expect(args.onPaste).toHaveBeenLastCalledWith(expect.stringContaining("체중: 12.00 kg (26.10.09 12.10 kg)"));
  },
};

export const FirstVisit: Story = {
  args: { state: "first-visit" },
  parameters: { docs: { description: { story: "첫 방문 환자입니다. 세 패널이 높이를 똑같이 나누고 빈 상태를 보여 줍니다. 가져올 내용이 없으므로 붙여넣기 버튼은 나오지 않습니다." } } },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("지난 차트가 없습니다")).toBeVisible());
    await waitFor(() => expect(canvas.getByText("검사 결과가 없습니다")).toBeVisible());
    await waitFor(() => expect(canvas.getByText("바이탈 기록이 없습니다")).toBeVisible());
    await expect(canvas.queryByRole("button", { name: "본문에 붙여넣기" })).not.toBeInTheDocument();
  },
};

export const PendingLabAndNoPreviousVital: Story = {
  args: { state: "partial" },
  parameters: { docs: { description: { story: "검사일 목록에는 결과가 나온 날만 나옵니다. 오늘 낸 검사가 요청뿐이면 오늘은 목록에 없고, 가장 최근에 결과가 나온 날이 먼저 보입니다. 그날의 다른 검사가 아직 진행 중이면 오더 이름과 업무 상태만 함께 보여 줍니다. 지난 바이탈이 없으면 비교 칸은 비어 있습니다." } } },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const lab = within(canvas.getByRole("heading", { name: "검사 결과" }).closest("section")!);
    await waitFor(() => expect(lab.getByText("합성 항목 나")).toBeVisible());
    await expect(lab.getByRole("combobox", { name: "검사일" })).toHaveTextContent("26.10.09");
    await expect(lab.getByText("합성 혈액 검사")).toBeVisible();
    await expect(lab.getByText("진행중")).toBeVisible();
    await expect(lab.getByText("요청")).toBeVisible();
    await expect(lab.queryByText("합성 오늘 검사")).not.toBeInTheDocument();
    await userEvent.click(lab.getByRole("combobox", { name: "검사일" }));
    await expect(await body.findByRole("option", { name: /26\.10\.09/ })).toBeInTheDocument();
    await expect(body.queryByRole("option", { name: /26\.10\.11/ })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    const vital = within(canvas.getByRole("heading", { name: "바이탈" }).closest("section")!);
    await waitFor(() => expect(vital.getByRole("columnheader", { name: "지난 기록" })).toBeVisible());
  },
};

export const PendingLabOnly: Story = {
  args: { state: "pending-only" },
  parameters: { docs: { description: { story: "결과가 나온 검사가 하나도 없으면 요청되거나 진행 중인 검사가 있어도 검사 결과는 빈 상태를 보여 줍니다. 검사일 목록과 붙여넣기는 나오지 않습니다." } } },
  play: async ({ canvas }) => {
    const lab = within(canvas.getByRole("heading", { name: "검사 결과" }).closest("section")!);
    await waitFor(() => expect(lab.getByText("검사 결과가 없습니다")).toBeVisible());
    await expect(lab.queryByRole("combobox", { name: "검사일" })).not.toBeInTheDocument();
    await expect(lab.queryByText("합성 혈액 검사")).not.toBeInTheDocument();
    await expect(lab.queryByRole("button", { name: "본문에 붙여넣기" })).not.toBeInTheDocument();
  },
};

export const ReadOnlyChart: Story = {
  args: { canPaste: false },
  parameters: { docs: { description: { story: "완료된 차트처럼 본문을 고칠 수 없을 때는 붙여넣기가 꺼지고, 전체 복사와 이동은 그대로 쓸 수 있습니다." } } },
  play: async ({ args, canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const soap = within(canvas.getByRole("heading", { name: "지난 차트 S/O" }).closest("section")!);
    await expect(soap.getByLabelText("본문을 수정할 수 없어 붙여 넣을 수 없습니다")).toBeVisible();
    await expect(soap.queryByRole("button", { name: "본문에 붙여넣기" })).not.toBeInTheDocument();
    await userEvent.click(soap.getByRole("button", { name: "지난 차트 S/O 더보기" }));
    await expect(await body.findByRole("menuitem", { name: "S/O에 붙여넣기" })).toHaveAttribute("aria-disabled", "true");
    await expect(body.getByRole("menuitem", { name: "전체 복사하기" })).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await expect(args.onPaste).not.toHaveBeenCalled();
  },
};

export const ReadErrorAndRetry: Story = {
  args: { state: "read-error" },
  parameters: { docs: { description: { story: "읽지 못한 패널만 오류와 다시 불러오기를 보여 줍니다. 다른 패널과 S/O 본문은 그대로 쓸 수 있습니다." } } },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("지난 차트를 불러오지 못했습니다")).toBeVisible());
    await waitFor(() => expect(canvas.getByText("검사 결과를 불러오지 못했습니다")).toBeVisible());
    await waitFor(() => expect(canvas.getByText("바이탈을 불러오지 못했습니다")).toBeVisible());
    const lab = within(canvas.getByRole("heading", { name: "검사 결과" }).closest("section")!);
    await userEvent.click(lab.getByRole("button", { name: "다시 불러오기" }));
    await waitFor(() => expect(lab.getByText("합성 항목 가")).toBeVisible());
    const soap = within(canvas.getByRole("heading", { name: "지난 차트 S/O" }).closest("section")!);
    await userEvent.click(soap.getByRole("button", { name: "다시 불러오기" }));
    await expect(soap.getByText("합성 관찰 기록")).toBeVisible();
  },
};

export const NoLabPermission: Story = {
  args: { state: "no-permission" },
  parameters: { docs: { description: { story: "검사 결과를 볼 권한이 없는 사용자에게는 서버가 결과를 내주지 않고, 패널은 권한 안내만 보여 줍니다." } } },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("검사 결과를 볼 권한이 없습니다")).toBeVisible());
    await expect(canvas.queryByRole("combobox", { name: "검사일" })).not.toBeInTheDocument();
  },
};
