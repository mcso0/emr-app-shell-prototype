import { Toaster } from "@/components/ui/sonner";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { getModule } from "@/modules/registry";
import { WorkspaceDocumentLayout } from "@/shell/workspace-document-layout";
import { ChartSlotAvailabilityProvider } from "./module";
import { createChartWorkspaceFixture, type ChartWorkspaceScenario } from "./chart-workspace.stories.fixture";

let fixture: ReturnType<typeof createChartWorkspaceFixture>;
function Example({ width }: { scenario: ChartWorkspaceScenario; width: number }) {
  const instance = fixture;
  const [mounted, setMounted] = useState(true);
  const [route, setRoute] = useState("");
  useEffect(() => { instance.setUnmount(() => flushSync(() => setMounted(false))); }, [instance]);
  const props = { workspaceId: instance.workspaceId, moduleId: "treatment", moduleLabel: "진료/차트", onNavigateWorkspaceSurface: (href: string) => { instance.routes.push(href); setRoute(href); } };
  // Keep route context local to this synthetic mount. The framework's current
  // App Router decorator lacks the Next.js 16.4 parentRenderTree fixture.
  const navigation = instance.editable ? {
    pathname: `/w/${instance.workspaceId}/treatment`,
    query: { date: "2026-10-11", encounterId: instance.current.encounter.id, chartId: instance.chart.id },
  } : meta.parameters.nextjs.navigation;
  const [router] = useState(() => ({ bfcacheId: "synthetic-chart", back: fn(), forward: fn(), refresh: fn(), prefetch: fn(), push: fn((href: string) => { instance.routes.push(href); }), replace: fn((href: string) => { instance.routes.push(href); }) }));
  const [searchParams] = useState(() => new URLSearchParams(navigation.query));
  return <AppRouterContext.Provider value={router}><PathnameContext.Provider value={navigation.pathname}><SearchParamsContext.Provider value={searchParams}><div className="flex h-[960px] max-w-full flex-col" style={{ width }}>
    {mounted ? <ChartSlotAvailabilityProvider {...props}>{availability => <WorkspaceDocumentLayout moduleDefinition={getModule("treatment")} slotProps={{ ...props, ...availability }} />}</ChartSlotAvailabilityProvider> : null}
    {instance.editable ? <Toaster /> : null}
    {route ? <output aria-label="합성 차트 이동 경로">{route}</output> : null}
  </div></SearchParamsContext.Provider></PathnameContext.Provider></AppRouterContext.Provider>;
}
const meta = {
  title: "Features/Chart/Actual Workspace", component: Example, tags: ["autodocs"], args: { scenario: "historical" as ChartWorkspaceScenario, width: 1580 }, argTypes: { scenario: { control: false }, width: { control: { type: "number", min: 1040, max: 1900 } } },
  parameters: { nextjs: { appDirectory: false, navigation: { pathname: "/w/storybook-chart/treatment", query: { date: "2026-10-11", encounterId: "98000000-0000-4000-8001-000000000001", historyEncounterId: "98000000-0000-4000-8001-000000000002", chartId: "98000000-0000-4000-8002-000000000001" } } }, layout: "fullscreen", docs: { story: { inline: false, height: "1000px" }, description: { component: "실제 ChartSlotAvailabilityProvider와 WorkspaceDocumentLayout에서 ChartContent와 private 처방/오더 표를 렌더합니다. 현재 접수와 완료한 과거 접수는 같은 합성 환자에 속합니다. 실제 main의 과거 차트 읽기 전용 상태를 사용합니다. 실제 과거 차트 경로의 encounterId, historyEncounterId, chartId를 사용하므로 대기열 조회 뒤에도 같은 차트를 엽니다. 표의 행·컬럼·밀도·필터·접기·비활성 이유를 새로 만들지 않습니다. 조회 API는 workspace와 진료 범위의 합성 응답이며 저장 요청은 로컬 권한 거부로 끝납니다. 미지원 읽기는 검증에서 드러납니다. 환자 컨텍스트 헤더와 전체 AppShell, 진행 중 차트 편집·확정·수납 성공은 별도 범위입니다. 기존 밀도 비교 예제와 SummaryAndDetails는 유지합니다." } } },
  beforeEach: ({ args }) => { fixture = createChartWorkspaceFixture(args.scenario); return fixture.install(); },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = ReturnType<typeof within>;
async function ready(canvas: Canvas) {
  await waitFor(() => expect(canvas.getByTestId("chart-historical-readonly-badge")).toHaveTextContent("과거 차트 · 읽기 전용"), { timeout: 5000 });
  await waitFor(() => expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible(), { timeout: 5000 });
  await expect(fixture.unhandled).toEqual([]);
}
export const HistoricalTableAndDensity: Story = { play: async ({ canvas, canvasElement }) => {
  await ready(canvas); const table = canvas.getByRole("table", { name: "처방/오더 테이블" });
  await expect(within(table).getAllByLabelText("합성 요청 수의사 요청 수의사")).toHaveLength(2);
  const headers = ["선택", "분류", "확정 여부", "Order 명", "업무 상태", "청구서명", "청구반영", "일수", "횟수", "총횟수", "head/kg당", "처방 용량", "용량 단위", "1회 조제량", "성분량", "총 조제량", "실 조제량", "보관", "투여/복약", "단가", "수량", "합계", "할인/할증", "%", "총 청구금액", "할인/할증 사유", "과세", "업무 담당", "요청 수의사"];
  await expect(within(table).getAllByRole("columnheader")).toHaveLength(headers.length);
  for (const name of headers) await expect(within(table).getByRole("columnheader", { name })).toBeInTheDocument();
  const first = () => canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`);
  const standard = first().getBoundingClientRect().height;
  const selection = canvas.getByRole("checkbox", { name: "합성 임상 검사 선택" });
  await expect(selection).toHaveAttribute("aria-disabled", "true"); await userEvent.click(selection); await expect(selection).toHaveAttribute("aria-checked", "false");
  await userEvent.click(canvas.getByRole("button", { name: "테이블 보기 밀도: 기본 간격" }));
  const body = within(canvasElement.ownerDocument.body); await userEvent.click(await body.findByRole("menuitemradio", { name: "좁은 간격" }));
  await waitFor(() => expect(first().getBoundingClientRect().height).toBeLessThan(standard));
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
} };
export const OrderFilters: Story = { play: async ({ canvas }) => {
  await ready(canvas); const filters = within(canvas.getByRole("group", { name: "처방/오더 분류" }));
  await userEvent.click(filters.getByRole("button", { name: "임상 1" }));
  await waitFor(() => expect(canvas.queryByTestId(`chart-order-row-${fixture.rows[1].orderId}`)).not.toBeInTheDocument());
  await expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible();
  const treatment = filters.getByRole("button", { name: "처치 1" }); treatment.focus(); await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(canvas.queryByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).not.toBeInTheDocument());
  await expect(canvas.getByTestId(`chart-order-row-${fixture.rows[1].orderId}`)).toBeVisible();
  await userEvent.click(filters.getByRole("button", { name: "전체오더 2" })); await ready(canvas);
} };
export const OrderDetailProfileReadOnly: Story = { play: async ({ canvas, canvasElement }) => {
  await ready(canvas);
  const trigger = canvas.getByRole("button", { name: "합성 임상 검사 상세" });
  trigger.focus(); await waitFor(() => expect(trigger).toBeVisible()); await userEvent.keyboard("{Enter}");
  const body = within(canvasElement.ownerDocument.body);
  const detail = within(await body.findByRole("dialog", { name: "합성 임상 검사 상세" }));
  await waitFor(() => expect(detail.getByTestId("lab-result-profile-selection")).toHaveTextContent("조회 전용입니다. 확정된 프로필과 기존 결과는 유지됩니다."));
  await expect(detail.getByText("오더 선택: 미선택 · 기존 V1 계약")).toBeVisible();
  const priority = detail.getByRole("switch", { name: "긴급 합성 임상 검사 긴급" });
  await expect(priority).toHaveAttribute("aria-disabled", "true");
  await expect(priority).toHaveAttribute("aria-checked", "false");
  await expect(priority).toHaveAttribute("tabindex", "-1");
  await expect(detail.queryByRole("combobox", { name: "검사 결과 프로필 선택" })).not.toBeInTheDocument();
  await expect(fixture.requests.some(request => request.url.endsWith(`/lab-imaging/result-profiles?orderId=${fixture.rows[0].orderId}`))).toBe(true);
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog", { name: "합성 임상 검사 상세" })).not.toBeInTheDocument());
  await userEvent.hover(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`));
  trigger.focus();
  await waitFor(() => expect(trigger).toBeVisible());
  await expect(trigger).toHaveFocus();
} };
export const ClinicalPanelCollapseKeyboard: Story = { play: async ({ canvas }) => {
  await ready(canvas);
  const collapse = canvas.getByRole("button", { name: "S/O 패널 접기" });
  collapse.focus(); await waitFor(() => expect(collapse).toBeVisible()); await userEvent.keyboard("{Enter}");
  const expand = await canvas.findByRole("button", { name: "S/O 패널 펼치기" });
  await waitFor(() => expect(expand).toHaveFocus()); await expect(canvas.getByTestId("chart-soap-diagnosis-grid")).toHaveAttribute("data-collapsed-count", "1");
  await userEvent.keyboard("{Enter}"); await waitFor(() => expect(canvas.getByRole("button", { name: "S/O 패널 접기" })).toHaveFocus());
  await expect(canvas.getByTestId("chart-soap-diagnosis-grid")).toHaveAttribute("data-collapsed-count", "0");
} };
export const PanelMaximizeReadOnly: Story = { parameters: { docs: { description: { story: "S/O와 Plan/Order만 크게 보기가 있습니다. 크게 보기는 화면 전체를 덮고, 작게 보기나 Esc로 원래 화면에 돌아오면 포커스가 누른 버튼으로 돌아옵니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await waitFor(() => expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible(), { timeout: 5000 });
  await expect(canvas.getAllByRole("button", { name: /크게 보기$/ })).toHaveLength(2);
  await expect(canvas.queryByLabelText("패널 확대 준비 중")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Plan/Order 크게 보기" }));
  const order = within(await body.findByRole("dialog", { name: "Plan/Order 크게 보기" }));
  await expect(order.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible();
  await expect(order.getByRole("heading", { name: "Plan/Order" })).toBeVisible();
  await waitFor(() => expect(order.getByRole("button", { name: "작게 보기" })).toHaveFocus());
  await userEvent.click(order.getByRole("button", { name: "금액 상세" }));
  const amountDetail = () => canvasElement.ownerDocument.getElementById("chart-order-billing-detail-aside");
  await waitFor(() => expect(amountDetail()).not.toHaveAttribute("aria-hidden", "true"));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(amountDetail()).toHaveAttribute("aria-hidden", "true"));
  await expect(body.getByRole("dialog", { name: "Plan/Order 크게 보기" })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog", { name: "Plan/Order 크게 보기" })).not.toBeInTheDocument());
  await waitFor(() => expect(canvas.getByRole("button", { name: "Plan/Order 크게 보기" })).toHaveFocus());
  await userEvent.click(canvas.getByRole("button", { name: "S/O 크게 보기" }));
  const soap = within(await body.findByRole("dialog", { name: "Subject/Object 크게 보기" }));
  await expect(soap.getByRole("radiogroup", { name: "본문 폭" })).toBeVisible();
  await userEvent.click(soap.getByRole("button", { name: "작게 보기" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "Subject/Object 크게 보기" })).not.toBeInTheDocument());
  await waitFor(() => expect(canvas.getByRole("button", { name: "S/O 크게 보기" })).toHaveFocus());
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
} };
export const PanelMaximizeOrderDialogOnTop: Story = { args: { scenario: "dispense-edit" }, parameters: { docs: { description: { story: "크게 보기에서도 상세 오더 창과 입력이 그대로 동작합니다. Esc는 맨 위 창만 닫습니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const quantity = await canvas.findByRole("textbox", { name: "합성 조제 약품 실 조제량" });
  await userEvent.clear(quantity); await userEvent.type(quantity, "1.4");
  await userEvent.click(canvas.getByRole("button", { name: "Plan/Order 크게 보기" }));
  const maximized = within(await body.findByRole("dialog", { name: "Plan/Order 크게 보기" }));
  await expect(maximized.getByRole("textbox", { name: "합성 조제 약품 실 조제량" })).toHaveValue("1.4");
  await userEvent.click(within(maximized.getByRole("heading", { name: "Plan/Order" }).closest("header")!).getByRole("button", { name: "오더 추가" }));
  const catalog = within(await body.findByRole("dialog", { name: "상세 오더" }));
  await userEvent.click(catalog.getByRole("button", { name: "전체 오더 검색 열기" }));
  const search = catalog.getByRole("combobox", { name: "전체 오더 검색" });
  await userEvent.type(search, "합성"); await expect(search).toHaveValue("합성");
  await userEvent.click(catalog.getByRole("button", { name: "취소" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "상세 오더" })).not.toBeInTheDocument());
  await expect(body.getByRole("dialog", { name: "Plan/Order 크게 보기" })).toBeVisible();
  await userEvent.click(maximized.getByRole("button", { name: "작게 보기" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "Plan/Order 크게 보기" })).not.toBeInTheDocument());
  await expect(canvas.getByRole("textbox", { name: "합성 조제 약품 실 조제량" })).toHaveValue("1.4");
} };
export const PanelMaximizeEmptyOrders: Story = { args: { scenario: "empty-orders" }, parameters: { docs: { description: { story: "오더가 없으면 크게 보기의 빈 상태는 큰 크기로 보이고 금액 상세는 누를 수 없습니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await waitFor(() => expect(canvas.getByTestId("chart-order-empty-state")).toBeVisible(), { timeout: 5000 });
  await expect(canvas.getByRole("button", { name: "금액 상세" })).toBeDisabled();
  await userEvent.click(canvas.getByRole("button", { name: "Plan/Order 크게 보기" }));
  const maximized = within(await body.findByRole("dialog", { name: "Plan/Order 크게 보기" }));
  await expect(maximized.getByTestId("chart-order-empty-state")).toHaveAttribute("data-size", "xl");
  await expect(maximized.getByRole("button", { name: "금액 상세" })).toBeDisabled();
} };
type CatalogRow = (typeof fixture.catalogRows)[number];
/** One synthetic catalog row for the order entry field. */
function orderEntryCatalogRow(key: string, displayName: string, categoryGroup: CatalogRow["categoryGroup"], priceKrw: number | null, extra: Partial<CatalogRow> = {}): CatalogRow {
  return {
    rowType: "individual", sourcePresetId: key, sourcePresetVersion: "synthetic-v1", displayName, billingName: displayName,
    categoryGroup, targetSpecies: ["cat", "dog"], clinicalOrderType: "other", destinationModule: null, executionMode: "immediate_complete",
    detailSchemaVersion: 2, billingEligible: true, workspaceCatalogItemId: key, workspaceCatalogRevision: 1,
    appliedSnapshot: {
      sourcePresetId: key, sourcePresetVersion: "synthetic-v1", appliedDisplayName: displayName, appliedBillingName: displayName,
      appliedPriceKrw: priceKrw, appliedSalesUnit: "per_order", appliedTaxIncluded: true, appliedAmountBasis: "fixed_order_price", billingReflectionEnabled: true,
      clinicalOrderType: "other", defaultDetailInputsSource: "generic", defaultDetailInputs: { structuredValue: "합성 처리", description: "합성 설명" },
    },
    ...extra,
  };
}
/** Several categories, the order already in the chart, a billing name that differs, a missing price and a set. */
function installOrderEntryCatalog() {
  fixture.catalogRows.push(
    orderEntryCatalogRow(fixture.rows[0].workspaceCatalogItemId!, "합성 조제 약품", "medication", 4500),
    orderEntryCatalogRow("synthetic-supply", "합성 조제 소모품", "medication", 5000),
    orderEntryCatalogRow("synthetic-us-abdomen", "합성 복부 초음파", "imaging", 66000),
    orderEntryCatalogRow("synthetic-us-abdomen-detail", "합성 복부 초음파 정밀", "imaging", 99000, { billingName: "합성 초음파검사-복부(정밀)" }),
    orderEntryCatalogRow("synthetic-us-heart", "합성 심장 초음파", "imaging", 132000),
    orderEntryCatalogRow("synthetic-us-bladder", "합성 방광 초음파", "imaging", 44000),
    orderEntryCatalogRow("synthetic-xray-chest", "합성 흉부 방사선", "imaging", 44000),
    orderEntryCatalogRow("synthetic-us-procedure", "합성 초음파 처치", "treatment", 66000),
    orderEntryCatalogRow("synthetic-us-puncture", "합성 초음파 천자", "treatment", null),
    orderEntryCatalogRow("synthetic-us-set", "합성 초음파 세트", "set", null, { rowType: "set", sourceSetId: "synthetic-us-set", sourceSetRevisionId: "synthetic-us-set-r1", sourceSetRevisionNo: 1 }),
  );
}
/** The editable chart prepares itself with a write, so these stories count order saves only. */
const orderDraftWrites = () => fixture.requests.filter(request => request.method === "PATCH" && request.url.includes("/chart/order-drafts"));
/** Opens the entry field under the last order and returns the field with its result popup. */
async function openOrderEntry(canvas: Canvas, body: Canvas, scope: Canvas = canvas) {
  await canvas.findByRole("textbox", { name: "합성 조제 약품 실 조제량" }, { timeout: 5000 });
  const entry = within(scope.getByTestId("chart-order-quick-add"));
  await userEvent.click(entry.getByRole("button", { name: "오더 추가" }));
  const input = await scope.findByRole("combobox", { name: "오더 검색" });
  await waitFor(() => expect(input).toHaveFocus());
  const popupElement = await body.findByRole("dialog", { name: "오더 추가" });
  return { entry, input, popupElement, popup: within(popupElement), band: scope.getByTestId("chart-order-quick-add-dock") };
}
export const OrderEntrySearchAndAdd: Story = { args: { scenario: "dispense-edit" }, beforeEach: installOrderEntryCatalog, parameters: { docs: { description: { story: "표 아래 '오더 추가'를 누르면 표 폭 전체의 한 줄에 560px 입력 칸이 열립니다. 결과는 위로 열리고 다섯 줄을 넘으면 목록만 스크롤됩니다. Enter로 추가하면 입력 칸이 비고 이어서 추가할 수 있습니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const { entry, input, popupElement, popup, band } = await openOrderEntry(canvas, body);
  await waitFor(() => expect(band).toBeVisible());
  await expect(band).toHaveAttribute("data-placement", "inline");
  await waitFor(() => expect(Math.round(input.getBoundingClientRect().width)).toBe(560));
  await expect(await popup.findByText("오더명 또는 청구명을 입력해 주세요. 분류를 누르면 그 분류 안에서만 찾습니다.")).toBeVisible();
  await expect(popup.getByText("Enter 추가")).toBeVisible();
  await userEvent.type(input, "초음파");
  const listElement = await popup.findByRole("listbox", { name: "오더 검색 결과" });
  const list = within(listElement);
  await expect(list.getAllByRole("option")).toHaveLength(7);
  await expect(popup.getByText("7건")).toBeVisible();
  await expect(list.getByRole("option", { name: /합성 복부 초음파 정밀/ })).toHaveTextContent("합성 초음파검사-복부(정밀)");
  await expect(list.getByRole("option", { name: /합성 초음파 천자/ })).toHaveTextContent("가격 확인 필요");
  await expect(list.getByRole("option", { name: /합성 초음파 세트/ })).toHaveTextContent("구성 확인");
  // 차트 패널에서는 위로 열리고, 다섯 줄 높이까지만 보입니다.
  await waitFor(() => expect(popupElement.getBoundingClientRect().bottom).toBeLessThanOrEqual(input.getBoundingClientRect().top));
  await expect(listElement.clientHeight).toBeLessThanOrEqual(188);
  await expect(listElement.scrollHeight).toBeGreaterThan(listElement.clientHeight);
  await userEvent.clear(input); await userEvent.type(input, "조제");
  await expect(within(await popup.findByRole("listbox", { name: "오더 검색 결과" })).getByRole("option", { name: /합성 조제 약품/ })).toHaveTextContent("추가됨");
  await userEvent.clear(input); await userEvent.type(input, "소모품");
  await expect(within(await popup.findByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")).toHaveLength(1);
  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(input).toHaveValue(""));
  await expect(input).toHaveFocus();
  await expect(await popup.findByText("이어서 추가할 오더명 또는 청구명을 입력해 주세요. 분류를 누르면 그 분류 안에서만 찾습니다.")).toBeVisible();
  await waitFor(() => expect(canvas.getAllByText("합성 조제 소모품").length).toBeGreaterThan(0));
  await waitFor(() => expect(fixture.rows).toHaveLength(2), { timeout: 5000 });
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(entry.getByRole("button", { name: "오더 추가" })).toHaveFocus());
  await expect(band).not.toBeVisible();
} };
export const OrderEntryCategoryFilter: Story = { args: { scenario: "dispense-edit" }, beforeEach: installOrderEntryCatalog, parameters: { docs: { description: { story: "분류 태그는 하나만 고릅니다. 고르면 입력 칸 앞에 붙고 그 분류 안에서만 찾습니다. 빼는 방법은 입력 칸의 ×, 빈 입력에서 Backspace, 고른 태그 다시 누르기입니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const { input, popup } = await openOrderEntry(canvas, body);
  const tags = within(await popup.findByRole("group", { name: "오더 분류" }));
  await expect(tags.getAllByRole("button").map(button => button.textContent)).toEqual(["진료", "검사", "영상", "조제", "처치", "입원", "기타", "세트"]);
  // 분류만 고르면 그 분류의 목록이 나옵니다.
  await userEvent.click(tags.getByRole("button", { name: "영상" }));
  await expect(tags.getByRole("button", { name: "영상" })).toHaveAttribute("aria-pressed", "true");
  await expect(input).toHaveFocus();
  await expect(input).toHaveAttribute("placeholder", "영상 안에서 검색");
  await expect(popup.getByText("영상 오더")).toBeVisible();
  await expect(within(popup.getByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")).toHaveLength(5);
  // 분류 안에서 검색합니다.
  await userEvent.type(input, "초음파");
  await expect(within(popup.getByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")).toHaveLength(4);
  // 다른 태그를 누르면 바뀌고, 그 분류에 결과가 없으면 분류 밖의 건수를 알려 줍니다.
  await userEvent.click(tags.getByRole("button", { name: "조제" }));
  await expect(tags.getByRole("button", { name: "영상" })).toHaveAttribute("aria-pressed", "false");
  await expect(await popup.findByText("조제 분류에는 결과가 없습니다")).toBeVisible();
  await expect(popup.getByText("분류를 빼면 7건이 있습니다.")).toBeVisible();
  await userEvent.click(popup.getByRole("button", { name: "분류 빼고 보기" }));
  await expect(within(await popup.findByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")).toHaveLength(7);
  await expect(input).toHaveAttribute("placeholder", "오더명·청구명 검색");
  await expect(input).toHaveFocus();
  // 입력 칸의 ×로 뺍니다.
  await userEvent.click(tags.getByRole("button", { name: "처치" }));
  await userEvent.click(canvas.getByRole("button", { name: "처치 분류 빼기" }));
  await expect(tags.getByRole("button", { name: "처치" })).toHaveAttribute("aria-pressed", "false");
  // 고른 태그를 다시 눌러 뺍니다.
  await userEvent.click(tags.getByRole("button", { name: "세트" }));
  await expect(within(popup.getByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")).toHaveLength(1);
  await userEvent.click(tags.getByRole("button", { name: "세트" }));
  await expect(tags.getByRole("button", { name: "세트" })).toHaveAttribute("aria-pressed", "false");
  // 빈 입력에서 Backspace로 뺍니다. 글자가 있으면 글자만 지워집니다.
  await userEvent.click(tags.getByRole("button", { name: "입원" }));
  await expect(await popup.findByText("입원 분류에는 결과가 없습니다")).toBeVisible();
  await userEvent.clear(input);
  await expect(await popup.findByText("입원 분류에는 오더가 없습니다")).toBeVisible();
  await userEvent.type(input, "a{Backspace}");
  await expect(tags.getByRole("button", { name: "입원" })).toHaveAttribute("aria-pressed", "true");
  await userEvent.keyboard("{Backspace}");
  await expect(tags.getByRole("button", { name: "입원" })).toHaveAttribute("aria-pressed", "false");
  await expect(await popup.findByText(/오더명 또는 청구명을 입력해 주세요/)).toBeVisible();
  await userEvent.type(input, "없는오더");
  await expect(await popup.findByText("검색 결과가 없습니다")).toBeVisible();
  await expect(popup.getByText("다른 이름이나 청구명으로 검색하거나 상세 오더에서 찾아 주세요.")).toBeVisible();
  await expect(orderDraftWrites()).toHaveLength(0);
} };
export const OrderEntryDetailedOrderHandoff: Story = { args: { scenario: "dispense-edit" }, beforeEach: installOrderEntryCatalog, parameters: { docs: { description: { story: "입력 줄 안의 '+ 상세 오더'는 도구줄의 같은 이름 버튼과 같은 '상세 오더' 창을 엽니다. 검색어가 넘어가고, 창을 닫으면 입력 줄로 돌아옵니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const { input, popup } = await openOrderEntry(canvas, body);
  await userEvent.type(input, "초음파");
  await userEvent.click(await popup.findByRole("button", { name: "상세 오더" }));
  const dialog = within(await body.findByRole("dialog", { name: "상세 오더" }));
  await expect(await dialog.findByRole("combobox", { name: "전체 오더 검색" })).toHaveValue("초음파");
  await userEvent.click(dialog.getByRole("button", { name: "상세 오더 닫기" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "상세 오더" })).not.toBeInTheDocument());
  const returned = await canvas.findByRole("combobox", { name: "오더 검색" });
  await waitFor(() => expect(returned).toHaveFocus());
  await expect(returned).toHaveValue("초음파");
  await expect(orderDraftWrites()).toHaveLength(0);
} };
export const OrderEntryCatalogErrorAndRetry: Story = { args: { scenario: "dispense-edit" }, beforeEach: () => { installOrderEntryCatalog(); fixture.setCatalogStatus(503); }, parameters: { docs: { description: { story: "오더 목록을 불러오지 못하면 다시 시도만 보여 줍니다. 다시 불러온 뒤 최신 목록 확인이 실패하면 이전 결과는 고를 수 없게 됩니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const { input, popup } = await openOrderEntry(canvas, body);
  await waitFor(() => expect(popup.getByText("오더 목록을 불러오지 못했습니다.")).toBeVisible());
  await expect(popup.queryByRole("group", { name: "오더 분류" })).not.toBeInTheDocument();
  fixture.setCatalogStatus(200);
  await userEvent.click(popup.getByRole("button", { name: "다시 시도" }));
  await waitFor(() => expect(popup.getByRole("group", { name: "오더 분류" })).toBeVisible());
  await userEvent.type(input, "초음파");
  await expect(within(await popup.findByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")).toHaveLength(7);
  // 입력 줄을 다시 열 때 최신 목록 확인이 실패하는 경우입니다.
  await userEvent.keyboard("{Escape}");
  fixture.setCatalogStatus(503);
  await userEvent.click(within(canvas.getByTestId("chart-order-quick-add")).getByRole("button", { name: "오더 추가" }));
  const stale = within(await body.findByRole("dialog", { name: "오더 추가" }));
  await waitFor(() => expect(stale.getByText("최신 목록을 확인하지 못했습니다.")).toBeVisible());
  for (const option of within(stale.getByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")) await expect(option).toBeDisabled();
  fixture.setCatalogStatus(200);
  await userEvent.click(stale.getByRole("button", { name: "다시 시도" }));
  await waitFor(() => expect(stale.queryByText("최신 목록을 확인하지 못했습니다.")).not.toBeInTheDocument());
  await waitFor(() => expect(within(stale.getByRole("listbox", { name: "오더 검색 결과" })).getAllByRole("option")[0]).toBeEnabled());
  await expect(orderDraftWrites()).toHaveLength(0);
} };
export const OrderEntryCatalogDenied: Story = { args: { scenario: "dispense-edit" }, beforeEach: () => { installOrderEntryCatalog(); fixture.setCatalogStatus(403); }, parameters: { docs: { description: { story: "오더 검색 권한이 없으면 다시 시도 없이 권한 확인을 안내합니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const { popup } = await openOrderEntry(canvas, body);
  await waitFor(() => expect(popup.getByText("오더 검색 권한이 없습니다.")).toBeVisible());
  await expect(popup.getByText("워크스페이스 관리자에게 권한을 확인해 주세요.")).toBeVisible();
  await expect(popup.queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();
} };
export const PanelMaximizeOrderEntry: Story = { args: { scenario: "dispense-edit", width: 1900 }, beforeEach: installOrderEntryCatalog, parameters: { docs: { description: { story: "크게 보기에서는 자리가 넉넉해 결과가 입력 줄 아래로 열리고 여덟 줄까지 보입니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await canvas.findByRole("textbox", { name: "합성 조제 약품 실 조제량" }, { timeout: 5000 });
  await userEvent.click(canvas.getByRole("button", { name: "Plan/Order 크게 보기" }));
  const maximized = within(await body.findByRole("dialog", { name: "Plan/Order 크게 보기" }));
  const { input, popupElement, popup, band } = await openOrderEntry(maximized, body, maximized);
  await waitFor(() => expect(band).toBeVisible());
  await waitFor(() => expect(Math.round(input.getBoundingClientRect().width)).toBe(560));
  await userEvent.type(input, "합성");
  const listElement = await popup.findByRole("listbox", { name: "오더 검색 결과" });
  await expect(within(listElement).getAllByRole("option")).toHaveLength(10);
  await waitFor(() => expect(popupElement.getBoundingClientRect().top).toBeGreaterThanOrEqual(band.getBoundingClientRect().bottom));
  await expect(listElement.clientHeight).toBeLessThanOrEqual(296);
  await expect(listElement.clientHeight).toBeGreaterThan(188);
  // Esc는 입력 줄만 닫고 크게 보기는 그대로 둡니다.
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(body.queryByRole("dialog", { name: "오더 추가" })).not.toBeInTheDocument());
  await expect(body.getByRole("dialog", { name: "Plan/Order 크게 보기" })).toBeVisible();
  await expect(orderDraftWrites()).toHaveLength(0);
} };
export const OrderEntryReadOnlyReason: Story = { parameters: { docs: { description: { story: "오더를 추가할 수 없으면 버튼이 꺼지고 이유가 옆에 보입니다." } } }, play: async ({ canvas }) => {
  await waitFor(() => expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible(), { timeout: 5000 });
  const entry = within(canvas.getByTestId("chart-order-quick-add"));
  await expect(entry.getByRole("button", { name: "오더 추가" })).toBeDisabled();
  await expect(entry.getByTestId("chart-order-quick-add-reason")).toHaveTextContent(/오더를 추가할 수 없습니다\.$/);
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
} };
async function openSoapReference(canvas: Canvas, body: Canvas) {
  await userEvent.click(await canvas.findByRole("button", { name: "S/O 크게 보기" }, { timeout: 5000 }));
  const soap = within(await body.findByRole("dialog", { name: "Subject/Object 크게 보기" }));
  const toggle = soap.getByRole("button", { name: "참고 기록" });
  // 화면 폭 1440px부터 처음에 열려 있습니다. 좁은 화면에서는 눌러서 엽니다.
  if (toggle.getAttribute("aria-pressed") !== "true") await userEvent.click(toggle);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  return { soap, toggle, column: within(await soap.findByRole("complementary", { name: "참고 기록" })) };
}
export const PanelMaximizeSoapReferenceReadOnly: Story = { parameters: { docs: { description: { story: "S/O 크게 보기의 \"참고 기록\"은 같은 환자의 그 전 방문 기록만 보여 줍니다. 읽기 전용 차트에서는 붙여넣기가 꺼지고, \"해당 차트로 이동하기\"는 크게 보기를 닫고 그 차트를 엽니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await waitFor(() => expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible(), { timeout: 5000 });
  const { soap, toggle, column } = await openSoapReference(canvas, body);
  const past = within(column.getByRole("heading", { name: "지난 차트 S/O" }).closest("section")!);
  await expect(past.getByRole("combobox", { name: "지난 차트 날짜" })).toHaveTextContent("26.10.07");
  await expect(past.getByText("합성 관찰 기록")).toBeVisible();
  await expect(past.getByLabelText("본문을 수정할 수 없어 붙여 넣을 수 없습니다")).toBeVisible();
  await waitFor(() => expect(column.getByText("검사 결과가 없습니다")).toBeVisible());
  await waitFor(() => expect(column.getByText("바이탈 기록이 없습니다")).toBeVisible());
  await userEvent.click(toggle);
  await waitFor(() => expect(soap.queryByRole("complementary", { name: "참고 기록" })).not.toBeInTheDocument());
  await userEvent.click(toggle);
  await expect(soap.getByRole("complementary", { name: "참고 기록" })).toBeVisible();
  await userEvent.click(past.getByRole("button", { name: "지난 차트 S/O 더보기" }));
  await userEvent.click(await body.findByRole("menuitem", { name: "해당 차트로 이동하기" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "Subject/Object 크게 보기" })).not.toBeInTheDocument());
  await waitFor(() => expect(new URL(canvasElement.ownerDocument.defaultView!.location.href).searchParams.get("chartId")).toBe(fixture.history[0].chart!.id));
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
  await expect(fixture.unhandled.filter(request => /fulfillment|patient-vitals\/history|result-entries|staff/.test(request))).toEqual([]);
} };
export const PanelMaximizeSoapReferencePaste: Story = { args: { scenario: "soap-reference" }, parameters: { docs: { description: { story: "작성 중인 차트에서는 지난 차트 S/O, 검사 결과, 바이탈을 S/O 본문에 붙여 넣을 수 있고, 붙여 넣은 내용은 본문과 함께 자동 저장됩니다. 참고 기록을 닫거나 작게 보기로 돌아와도 본문은 그대로입니다." } } }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  const { soap, toggle, column } = await openSoapReference(canvas, body);
  const past = within(column.getByRole("heading", { name: "지난 차트 S/O" }).closest("section")!);
  await expect(past.getByText("합성 지난 보호자 설명")).toBeVisible();
  await userEvent.click(past.getByRole("button", { name: "본문에 붙여넣기" }));
  const editor = canvasElement.ownerDocument.querySelector<HTMLElement>("[role=dialog] [contenteditable=true]")!;
  await waitFor(() => expect(editor).toHaveTextContent("지난 차트 S/O · 26.10.07"));
  await expect(editor).toHaveTextContent("합성 지난 보호자 설명");
  const lab = within(column.getByRole("heading", { name: "검사 결과" }).closest("section")!);
  await waitFor(() => expect(lab.getByText("합성 검사 항목")).toBeVisible());
  // A later lab order that is only requested is not offered as a day.
  await expect(lab.getByRole("combobox", { name: "검사일" })).toHaveTextContent("26.10.07");
  await expect(lab.queryByText("합성 요청 검사")).not.toBeInTheDocument();
  await userEvent.click(lab.getByRole("button", { name: "본문에 붙여넣기" }));
  await waitFor(() => expect(editor).toHaveTextContent("합성 검사 항목: 18.2 K/µL"));
  const vital = within(column.getByRole("heading", { name: "바이탈" }).closest("section")!);
  await waitFor(() => expect(vital.getByRole("table", { name: "바이탈 비교" })).toBeVisible());
  await waitFor(() => expect(fixture.requests.some(request => request.method === "PATCH" && request.url.endsWith("/chart/soap-notes") && JSON.stringify(request.body).includes("합성 검사 항목"))).toBe(true), { timeout: 8000 });
  await userEvent.click(toggle);
  await waitFor(() => expect(soap.queryByRole("complementary", { name: "참고 기록" })).not.toBeInTheDocument());
  await expect(editor).toHaveTextContent("합성 지난 보호자 설명");
  await userEvent.click(soap.getByRole("button", { name: "작게 보기" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "Subject/Object 크게 보기" })).not.toBeInTheDocument());
  await expect(canvasElement.contains(editor)).toBe(true);
  await expect(editor).toHaveTextContent("지난 차트 S/O · 26.10.07");
} };
export const InlineHistorySearch: Story = { play: async ({ canvas }) => {
  await ready(canvas);
  const itemId = `chart-diagnosis-history-item-${fixture.history[0].encounter.id}`;
  const item = await canvas.findByTestId(itemId);
  await expect(item).toHaveTextContent("합성 이전 평가");
  const search = canvas.getByRole("textbox", { name: "진단 이력 검색" });
  await userEvent.type(search, "합성 이전");
  await waitFor(() => expect(canvas.getByTestId(itemId).querySelector("[data-history-diagnosis] strong")).toHaveTextContent("합성 이전"));
  await userEvent.clear(search); await userEvent.type(search, "synthetic-no-history-match");
  await waitFor(() => expect(canvas.getByTestId("chart-history-empty-state")).toHaveTextContent("검색 결과가 없습니다"));
  await expect(canvas.queryByTestId(itemId)).not.toBeInTheDocument();
  await userEvent.clear(search);
  await waitFor(() => expect(canvas.getByTestId(itemId)).toBeVisible());
  within(canvas.getByTestId(itemId)).getByRole("button", { name: "차트 보기" }).focus();
  await waitFor(() => expect(canvas.getByTestId(itemId)).toHaveAttribute("data-actions-visible", "true"));
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
} };
export const OrderReadErrorAndRetry: Story = { args: { scenario: "order-read-error" }, play: async ({ canvas }) => {
  await waitFor(() => expect(canvas.getByTestId("chart-order-state-error")).toHaveTextContent("오더 정보를 불러오지 못했습니다"), { timeout: 5000 });
  const reads = fixture.orderReads; fixture.recoverOrders();
  await userEvent.click(within(canvas.getByTestId("chart-order-state-error")).getByRole("button", { name: "다시 불러오기" })); await ready(canvas);
  await expect(fixture.orderReads).toBeGreaterThan(reads); await expect(canvas.queryByTestId("chart-order-state-error")).not.toBeInTheDocument();
} };

/** Hands-on local preview; refresh restores the synthetic automatic quantity. */
export const EditDispenseQuantity: Story = {
  args: { scenario: "dispense-edit" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const input = await body.findByRole("textbox", { name: "합성 조제 약품 실 조제량" });
    await expect(input).toHaveValue("1.0");
    for (const label of ["빈도", "용량 기준", "단위"]) {
      const control = body.getByRole("combobox", { name: `합성 조제 약품 ${label}` });
      const value = control.querySelector<HTMLElement>('[data-slot="select-value"]')!;
      await expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
    }
    await expect(input).toHaveAttribute("type", "text");
    await expect(body.queryByRole("button", { name: "합성 조제 약품 실 조제량 저장" })).not.toBeInTheDocument();
    await userEvent.clear(input); await userEvent.type(input, "abc");
    await expect(await body.findByRole("alert")).toHaveTextContent("숫자만 입력해 주세요.");
    await userEvent.keyboard("{Enter}"); await userEvent.tab();
    await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
    await userEvent.clear(input); await userEvent.type(input, "1.2");
    await userEvent.tab();
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.actualDispenseQuantity).toBe(1.2));
    await expect(input).toHaveValue("1.2");
    await expect(body.queryByRole("button", { name: /합성 조제 약품.*(재확인|되돌리기)/ })).not.toBeInTheDocument();
    const writes = fixture.requests.filter(request => request.method !== "GET");
    await expect(writes.map(request => request.body?.mode)).toEqual(["manual"]);
    for (const request of writes) await expect(request.body).not.toHaveProperty("reason");
  },
  parameters: { docs: { description: { story: "실 조제량 컬럼의 기본·최소 너비는 120px입니다. 실 조제량은 텍스트로 입력하고 Enter 또는 포커스 이동으로 저장합니다. 잘못된 입력은 유지하며 오류 테두리와 포커스·호버 툴팁을 표시합니다. 셀 옆 저장·재확인·되돌리기 버튼은 없습니다. 저장은 합성 미리보기 메모리에만 반영되며 새로고침하면 초기화됩니다." } } },
};

export const RecalculateDispensePrescription: Story = {
  args: { scenario: "dispense-edit" },
  parameters: { docs: { description: { story: "16 mg/mL 합성 약품의 일수·용량·횟수를 편집합니다. 모든 수량은 텍스트 입력이며 잘못된 값은 저장되지 않습니다. 수동 실 조제량은 처방 변경 후에도 유지됩니다. 값을 확인한 뒤 실 조제량 입력에서 Enter를 누르면 재확인합니다. 별도 재확인·되돌리기 버튼은 없습니다. 실제 DB 계산·확정은 포함하지 않습니다." } } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const quantity = () => body.getByRole("textbox", { name: "합성 조제 약품 실 조제량" });
    const days = () => body.getByRole("textbox", { name: "합성 조제 약품 일수" });
    const dose = () => body.getByRole("textbox", { name: "합성 조제 약품 용량" });
    await body.findByRole("textbox", { name: "합성 조제 약품 실 조제량" });
    const writes = () => fixture.requests.filter(request => request.method !== "GET");
    for (const field of [days, dose]) {
      await expect(field()).toHaveAttribute("type", "text");
      const before = writes().length;
      const rowHeight = field().closest("tr")!.getBoundingClientRect().height;
      await userEvent.clear(field()); await userEvent.type(field(), "abc");
      await expect(field()).toHaveAttribute("aria-invalid", "true");
      await expect(body.getByRole("button", { name: "합성 조제 약품 확정", hidden: true })).toBeDisabled();
      await waitFor(() => expect(canvasElement.ownerDocument.querySelector('[data-slot="tooltip-content"]')).toHaveTextContent("숫자만 입력해 주세요."));
      await expect(field().closest("tr")!.getBoundingClientRect().height).toBe(rowHeight);
      await userEvent.keyboard("{Enter}"); await userEvent.tab();
      await expect(writes()).toHaveLength(before);
      await expect(field()).toHaveValue("abc");
      await userEvent.click(field()); await userEvent.keyboard("{Escape}");
    }
    await userEvent.clear(days()); await userEvent.type(days(), "1.5");
    await expect(days()).toHaveAttribute("aria-invalid", "true");
    await userEvent.keyboard("{Enter}");
    await expect(fixture.rows[0].detailInputs.durationDays).toBe(1);
    await userEvent.clear(days()); await userEvent.type(days(), "2"); await userEvent.tab();
    await waitFor(() => expect(quantity()).toHaveValue("2.0"), { timeout: 5000 });
    await userEvent.clear(dose()); await userEvent.type(dose(), "32"); await userEvent.tab();
    await waitFor(() => expect(quantity()).toHaveValue("4.0"), { timeout: 5000 });
    await expect(fixture.rows[0].detailInputs.dose).toBe(32);
    await userEvent.clear(quantity()); await userEvent.type(quantity(), "1.2");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.actualDispenseQuantity).toBe(1.2));
    await userEvent.clear(days()); await userEvent.type(days(), "3"); await userEvent.tab();
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.theoreticalTotalQuantity).toBe(6), { timeout: 5000 });
    await expect(quantity()).toHaveValue("1.2");
    await expect(fixture.rows[0].calculationOutputs.requiresReconfirmation).toBe(true);
    await userEvent.click(quantity()); await userEvent.tab();
    await expect(fixture.rows[0].calculationOutputs.requiresReconfirmation).toBe(true);
    await userEvent.click(quantity()); await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.requiresReconfirmation).toBe(false));
    await expect(quantity()).toHaveValue("1.2");
    await userEvent.click(body.getByRole("combobox", { name: "합성 조제 약품 빈도" }));
    await userEvent.click(await body.findByRole("option", { name: "BID" }));
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.theoreticalTotalQuantity).toBe(12), { timeout: 5000 });
    await expect(quantity()).toHaveValue("1.2");
    await userEvent.click(quantity()); await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.requiresReconfirmation).toBe(false));
    await expect(body.queryByRole("button", { name: /합성 조제 약품.*(재확인|되돌리기)/ })).not.toBeInTheDocument();
    await expect(fixture.requests.some(request => request.body?.mode === "reconfirm")).toBe(true);
    await expect(fixture.unhandled).toEqual([]);
  },
};


export const DispenseUnitOptions: Story = {
  args: { scenario: "dispense-edit" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const unit = await body.findByRole("combobox", { name: "합성 조제 약품 단위" });
    unit.focus(); await userEvent.keyboard("{Enter}");
    const list = await body.findByRole("listbox");
    await expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["mcg", "mg", "g", "mL", "L"]);
    await userEvent.keyboard("{Escape}");
    const trigger = body.getByRole("button", { name: "합성 조제 약품 더보기" });
    trigger.focus(); await userEvent.keyboard("{Enter}");
    await userEvent.click(await body.findByRole("menuitem", { name: "오더 상세·수정" }));
    const detail = within(await body.findByRole("dialog", { name: "합성 조제 약품 상세" }));
    await userEvent.click(detail.getByRole("combobox", { name: "합성 조제 약품 단위" }));
    const detailList = await body.findByRole("listbox");
    await expect(within(detailList).getAllByRole("option").map(option => option.textContent)).toEqual(["mcg", "mg", "g", "mL", "L"]);
    await userEvent.keyboard("{Escape}");
    await expect(fixture.rows[0].detailInputs.doseUnit).toBe("mg");
    await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
  },
};


export const UnsupportedDispenseUnit: Story = {
  args: { scenario: "dispense-edit" },
  beforeEach: () => { fixture.rows[0].detailInputs.doseUnit = "capsule"; },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const unit = await body.findByRole("combobox", { name: "합성 조제 약품 단위" });
    await expect(unit).toHaveTextContent("capsule");
    await expect(unit).toHaveAttribute("aria-invalid", "true");
    unit.focus(); await userEvent.keyboard("{Enter}");
    await expect(await body.findByRole("option", { name: "capsule (사용 불가)" })).toHaveAttribute("aria-disabled", "true");
    await expect(body.getByRole("option", { name: "mg" })).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await expect(fixture.rows[0].detailInputs.doseUnit).toBe("capsule");
    await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
  },
};


function setLegacyDispenseUnits(perKg: boolean, confirmed = false) {
  const row = fixture.rows[0];
  row.detailInputs = { ...row.detailInputs, dose: 1, doseBasis: perKg ? "kg" : "patient", doseUnit: perKg ? "ml/kg" : "ml", totalQuantityUnit: "ml" };
  if (confirmed) { row.orderConfirmationStatus = "confirmed"; row.status = "completed"; }
}

async function checkLegacyUnitPicker(body: Canvas, control: HTMLElement, label: string) {
  await expect(control).toHaveTextContent(label);
  await expect(control).not.toHaveAttribute("aria-invalid", "true");
  control.focus(); await userEvent.keyboard("{Enter}");
  const list = within(await body.findByRole("listbox"));
  await expect(list.queryByRole("option", { name: /사용 불가/ })).not.toBeInTheDocument();
  await expect(list.getByRole("option", { name: label, selected: true })).not.toHaveAttribute("aria-disabled", "true");
  await userEvent.keyboard("{Escape}");
}

async function checkLegacyDispenseUnits(canvasElement: HTMLElement) {
  const body = within(canvasElement.ownerDocument.body);
  const original = JSON.stringify(fixture.rows[0].detailInputs);
  const label = fixture.rows[0].detailInputs.doseUnit === "ml/kg" ? "mL/kg" : "mL";
  await checkLegacyUnitPicker(body, await body.findByRole("combobox", { name: "합성 조제 약품 단위" }), label);
  body.getByRole("button", { name: "합성 조제 약품 더보기" }).focus(); await userEvent.keyboard("{Enter}");
  await userEvent.click(await body.findByRole("menuitem", { name: "오더 상세·수정" }));
  const detail = within(await body.findByRole("dialog", { name: "합성 조제 약품 상세" }));
  await checkLegacyUnitPicker(body, detail.getByRole("combobox", { name: "합성 조제 약품 단위" }), label);
  await checkLegacyUnitPicker(body, detail.getByRole("combobox", { name: "합성 조제 약품 조제 단위" }), "mL");
  await expect(JSON.stringify(fixture.rows[0].detailInputs)).toBe(original);
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
}

export const LegacyMlUnits: Story = {
  args: { scenario: "dispense-edit" },
  beforeEach: () => setLegacyDispenseUnits(false),
  play: async ({ canvasElement }) => checkLegacyDispenseUnits(canvasElement),
};

export const LegacyMlPerKgUnits: Story = {
  args: { scenario: "dispense-edit" },
  beforeEach: () => setLegacyDispenseUnits(true),
  play: async ({ canvasElement }) => checkLegacyDispenseUnits(canvasElement),
};

export const LegacyUnitsInReRequest: Story = {
  args: { scenario: "dispense-edit" },
  beforeEach: () => setLegacyDispenseUnits(true, true),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const original = JSON.stringify(fixture.rows[0].detailInputs);
    (await body.findByRole("button", { name: "합성 조제 약품 더보기" })).focus(); await userEvent.keyboard("{Enter}");
    await userEvent.click(await body.findByRole("menuitem", { name: "재요청" }));
    const dialog = within(await body.findByRole("dialog"));
    await checkLegacyUnitPicker(body, dialog.getByRole("combobox", { name: "합성 조제 약품 단위" }), "mL/kg");
    await checkLegacyUnitPicker(body, dialog.getByRole("combobox", { name: "합성 조제 약품 조제 단위" }), "mL");
    await expect(JSON.stringify(fixture.rows[0].detailInputs)).toBe(original);
    await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
  },
};

export const UnitChangesPreservePrescription: Story = {
  args: { scenario: "dispense-edit" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dose = () => body.getByRole("textbox", { name: "합성 조제 약품 용량" });
    const unit = () => body.getByRole("combobox", { name: "합성 조제 약품 단위" });
    const actual = await body.findByRole("textbox", { name: "합성 조제 약품 실 조제량" });
    await userEvent.clear(actual); await userEvent.type(actual, "1.2"); await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(fixture.rows[0].calculationOutputs.actualDispenseQuantity).toBe(1.2));
    for (const [nextUnit, nextDose] of [["mL", 1], ["L", 0.001], ["g", 0.016], ["mcg", 16000], ["mg", 16]] as const) {
      unit().focus(); await userEvent.keyboard("{Enter}");
      await userEvent.click(await body.findByRole("option", { name: nextUnit }));
      await waitFor(() => expect(fixture.rows[0].detailInputs).toMatchObject({ dose: nextDose, doseUnit: nextUnit }));
      await expect(dose()).toHaveValue(String(nextDose));
      await expect(fixture.rows[0].calculationOutputs.theoreticalTotalQuantity).toBe(1);
      await expect(fixture.rows[0].calculationOutputs.requiresReconfirmation).toBe(false);
      await expect(actual).toHaveValue("1.2");
    }
    const trigger = body.getByRole("button", { name: "합성 조제 약품 더보기" });
    trigger.focus(); await userEvent.keyboard("{Enter}");
    await userEvent.click(await body.findByRole("menuitem", { name: "오더 상세·수정" }));
    const detail = within(await body.findByRole("dialog", { name: "합성 조제 약품 상세" }));
    await userEvent.click(detail.getByRole("combobox", { name: "합성 조제 약품 단위" }));
    await userEvent.click(await body.findByRole("option", { name: "mL" }));
    await expect(detail.getByRole("spinbutton", { name: "합성 조제 약품 용량" })).toHaveValue(1);
    await userEvent.click(detail.getByRole("button", { name: "저장하고 닫기" }));
    await waitFor(() => expect(fixture.rows[0].detailInputs).toMatchObject({ dose: 1, doseUnit: "mL" }));
    await expect(fixture.rows[0].calculationOutputs.theoreticalTotalQuantity).toBe(1);
    await expect(fixture.rows[0].calculationOutputs.actualDispenseQuantity).toBe(1.2);
    await expect(fixture.rows[0].calculationOutputs.requiresReconfirmation).toBe(false);
    await expect(fixture.unhandled).toEqual([]);
  },
};


export const SmallDoseUnitConversion: Story = {
  args: { scenario: "dispense-edit" },
  beforeEach: () => { fixture.rows[0].calculationOutputs.preparationPolicy = null; },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dose = await body.findByRole("textbox", { name: "합성 조제 약품 용량" });
    const unit = body.getByRole("combobox", { name: "합성 조제 약품 단위" });
    await userEvent.clear(dose); await userEvent.type(dose, "0.01"); await userEvent.tab();
    await waitFor(() => expect(fixture.rows[0].detailInputs.dose).toBe(0.01));
    unit.focus(); await userEvent.keyboard("{Enter}");
    await userEvent.click(await body.findByRole("option", { name: "L" }));
    await waitFor(() => expect(fixture.rows[0].detailInputs).toMatchObject({ dose: 0.000000625, doseUnit: "L" }));
    await expect(dose).toHaveValue("0.000000625");
    await expect(dose).toHaveAttribute("aria-invalid", "false");
    await expect(fixture.rows[0].calculationOutputs.theoreticalTotalQuantity).toBe(0.000625);
    await expect(body.getByRole("button", { name: "합성 조제 약품 확정", hidden: true })).not.toBeDisabled();
    // An invalid text draft must not be relabeled from the last saved number.
    await userEvent.clear(dose); await userEvent.type(dose, "abc");
    const writes = fixture.requests.filter(request => request.method !== "GET").length;
    unit.focus(); await userEvent.keyboard("{Enter}");
    await userEvent.click(await body.findByRole("option", { name: "mg" }));
    await expect(dose).toHaveValue("abc");
    await expect(unit).toHaveTextContent("L");
    await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(writes);
    await userEvent.click(dose); await userEvent.keyboard("{Escape}");
  },
};

export const ConfirmedEditFromSelectedRow: Story = { args: { scenario: "confirmed-edit" }, play: async ({ canvas, canvasElement }) => {
  await waitFor(() => expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible());
  await waitFor(() => expect(fixture.activeOrderReadWorkflows).toBe(0));
  canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`).scrollIntoView({ block: "center" });
  canvas.getByRole("checkbox", { name: "합성 조제 약품 선택" }).click();
  await waitFor(() => expect(canvas.getByRole("checkbox", { name: "합성 조제 약품 선택" })).toHaveAttribute("aria-checked", "true"));
  const toolbar = within(await within(canvasElement.ownerDocument.body).findByRole("toolbar", { name: "선택 행 작업" }));
  await userEvent.click(toolbar.getByRole("button", { name: "수정" }));
  const body = within(canvasElement.ownerDocument.body);
  const dialogElement = await body.findByRole("dialog", { name: "합성 조제 약품 · 오더 수정" });
  const dialog = within(dialogElement);
  const price = await dialog.findByLabelText("단가 (원)");
  await expect(dialog.getByLabelText("총량", { exact: true })).toHaveAttribute("readonly");
  for (const label of ["증감 스케줄", "병원 종 범위 예외 확인", "종 범위 예외 사유"]) {
    await expect(dialog.queryByText(label, { exact: true })).toBeNull();
  }
  const footer = dialogElement.querySelector<HTMLElement>('[data-slot="dialog-footer"]')!;
  await expect(footer).toHaveTextContent(/^취소수정 저장$/);
  await expect(within(footer).getByRole("button", { name: "수정 저장" })).toBeDisabled();
  const tax = dialog.getByRole("combobox", { name: "과세 구분" });
  const reflection = dialog.getByRole("checkbox", { name: "청구에 반영" });
  const adjustment = dialog.getByRole("combobox", { name: "할인·할증 방식" });
  const formBody = adjustment.closest<HTMLElement>(".overflow-y-auto")!;
  const billingViewport = () => ({
    scrollTop: formBody.scrollTop,
    positions: [tax, reflection].map(control => {
      const { x, y } = control.getBoundingClientRect();
      return [Math.round(x), Math.round(y)];
    }),
  });
  await Promise.all(dialogElement.getAnimations().map(animation => animation.finished));
  adjustment.scrollIntoView({ block: "end" });
  const initialScroll = formBody.scrollTop;
  const initialScrollHeight = formBody.scrollHeight;
  for (const [method, amountLabel] of [["금액", "할인·할증 (원)"], ["비율", "할인·할증 (%)"], ["없음", null]] as const) {
    const before = billingViewport();
    await userEvent.click(adjustment);
    const option = await body.findByRole("option", { name: method });
    await expect(billingViewport()).toEqual(before);
    await userEvent.click(option);
    if (amountLabel) {
      await expect(dialog.getByRole("spinbutton", { name: amountLabel })).toBeVisible();
    } else {
      await expect(dialog.queryByRole("spinbutton", { name: /할인·할증/ })).toBeNull();
    }
    await expect(billingViewport()).toEqual(before);
    if (method === "금액") {
      // Read the change summary at the bottom before returning to the visible menu.
      formBody.scrollTop = formBody.scrollHeight;
      await expect(formBody.scrollTop).toBeGreaterThan(initialScroll);
    }
  }
  formBody.scrollTop = initialScroll;
  await waitFor(() => expect(formBody.scrollHeight).toBe(initialScrollHeight));
  await userEvent.clear(price); await userEvent.type(price, "6000");
  const billingQuantity = dialog.getByRole("spinbutton", { name: "청구 수량" });
  await userEvent.clear(billingQuantity); await userEvent.type(billingQuantity, "3");
  await userEvent.click(dialog.getByRole("button", { name: "수정 저장" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "합성 조제 약품 · 오더 수정" })).toBeNull());
  await expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`).querySelector('[data-column-id="unitPrice"]')).toHaveTextContent("6,000원");
  // The table's billing quantity input shows the saved value without a reload (#35).
  await expect(canvas.getByRole("textbox", { name: "합성 조제 약품 확정 청구 수량 수정" })).toHaveValue("3");
  const saved = fixture.requests.filter(request => request.method === "POST" && request.url.endsWith("confirmed-order-edit"));
  await expect(saved).toHaveLength(1); await expect(saved[0].body?.clinical).toBeUndefined(); await expect(fixture.unhandled).toEqual([]);
} };
export const ConfirmedEditPreview: Story = { args: { scenario: "confirmed-edit" } };

export const SelectedBillingRetry: Story = { args: { scenario: "selected-billing" }, play: async ({ canvas, canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await waitFor(() => expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible());
  await waitFor(() => expect(fixture.activeOrderReadWorkflows).toBe(0));
  canvas.getByRole("checkbox", { name: "합성 조제 약품 선택" }).click();
  const toolbar = within(await body.findByRole("toolbar", { name: "선택 행 작업" }));
  await userEvent.click(toolbar.getByRole("button", { name: "1개 Order 수납 청구" }));
  const dialog = within(await body.findByRole("dialog", { name: "선택 오더 수납 청구" }));
  const confirmation = dialog.getByRole("button", { name: /^수납 청구$/ });
  const acknowledgement = dialog.queryByRole("checkbox");
  if (acknowledgement) await userEvent.click(acknowledgement);
  await userEvent.click(confirmation);
  await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("수납 요청에 실패"));
  await expect(fixture.routes).toHaveLength(0);
  await userEvent.click(confirmation);
  await waitFor(() => expect(fixture.routes).toHaveLength(1));
  const posts = fixture.requests.filter(request => request.method === "POST" && request.url.endsWith("order-billing-summary"));
  await expect(posts).toHaveLength(2);
  await expect(posts[0].body?.orderIds).toEqual([fixture.rows[0].orderId]);
  await expect(posts[1].body?.idempotencyKey).toBe(posts[0].body?.idempotencyKey);
  await expect(fixture.rows[1].billingCandidateStatus).toBe("candidate_created");
  await expect(fixture.unhandled).toEqual([]);
} };

/** A medication-category supply whose work type is "other" stays complete before and after its first save. */
export const AddMedicationSupply: Story = {
  args: { scenario: "dispense-edit" },
  beforeEach: () => {
    fixture.catalogRows.push({
      rowType: "individual", sourcePresetId: "synthetic-supply", sourcePresetVersion: "synthetic-v1", displayName: "합성 조제 소모품", billingName: "합성 조제 소모품",
      categoryGroup: "medication", targetSpecies: ["cat", "dog"], clinicalOrderType: "other", destinationModule: null, executionMode: "immediate_complete",
      detailSchemaVersion: 2, billingEligible: true, workspaceCatalogItemId: "synthetic-supply", workspaceCatalogRevision: 1,
      appliedSnapshot: {
        sourcePresetId: "synthetic-supply", sourcePresetVersion: "synthetic-v1", appliedDisplayName: "합성 조제 소모품", appliedBillingName: "합성 조제 소모품",
        appliedPriceKrw: 5000, appliedSalesUnit: "per_order", appliedTaxIncluded: true, appliedAmountBasis: "fixed_order_price", billingReflectionEnabled: true,
        clinicalOrderType: "other", defaultDetailInputsSource: "generic", defaultDetailInputs: { structuredValue: "합성 소모품 처리", description: "합성 포장" },
      },
    });
  },
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByRole("textbox", { name: "합성 조제 약품 실 조제량" });
    const heading = canvas.getByRole("heading", { name: "Plan/Order" });
    await userEvent.click(within(heading.parentElement!).getByRole("button", { name: "오더 추가" }));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = within(await body.findByRole("dialog", { name: "상세 오더" }));
    await userEvent.click(await dialog.findByTestId("chart-order-catalog-candidate-synthetic-supply"));
    await userEvent.click(dialog.getByRole("button", { name: "선택 완료" }));
    await waitFor(() => expect(canvas.getAllByText("합성 조제 소모품").length).toBeGreaterThan(0));
    await expect(canvas.queryByRole("button", { name: "미입력" })).not.toBeInTheDocument();
    // The draft saves by itself; an invalid row would hold back every order in the chart.
    await waitFor(() => expect(fixture.rows).toHaveLength(2), { timeout: 5000 });
    await expect(fixture.rows[1].detailInputs).toEqual({ structuredValue: "합성 소모품 처리", description: "합성 포장" });
    await expect(canvas.queryByRole("button", { name: "미입력" })).not.toBeInTheDocument();
  },
};

/** Actual chart catalog with empty synthetic rows; no order is applied. */
export const CatalogFacetKeyboard: Story = { args: { scenario: "dispense-edit" }, play: async ({ canvas, canvasElement }) => {
  await canvas.findByRole("textbox", { name: "합성 조제 약품 실 조제량" });
  const heading = canvas.getByRole("heading", { name: "Plan/Order" });
  await userEvent.click(within(heading.parentElement!).getByRole("button", { name: "오더 추가" }));
  const body = within(canvasElement.ownerDocument.body);
  const dialog = within(await body.findByRole("dialog", { name: "상세 오더" }));
  const categories = within(dialog.getByRole("listbox", { name: "오더 카테고리" }));
  const all = categories.getByRole("option", { name: /^전체/ });
  await waitFor(() => expect(all).toBeEnabled());
  all.focus(); await userEvent.keyboard("{ArrowDown}");
  await waitFor(() => expect(dialog.getByText("진료 오더", { exact: true })).toBeVisible());
  await userEvent.keyboard("{Home}");
  await expect(all).toHaveAttribute("aria-selected", "true");
  await userEvent.click(dialog.getByRole("button", { name: "전체 오더 검색 열기" }));
  await userEvent.type(dialog.getByRole("combobox", { name: "전체 오더 검색" }), "합성");
  await userEvent.click(all);
  await waitFor(() => expect(dialog.queryByRole("combobox", { name: "전체 오더 검색" })).not.toBeInTheDocument());
  await expect(dialog.getByRole("button", { name: "전체 오더 검색 열기" })).toBeVisible();
  await userEvent.click(dialog.getByRole("button", { name: "취소" }));
  await waitFor(() => expect(body.queryByRole("dialog", { name: "상세 오더" })).not.toBeInTheDocument());
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
} };

export const OrderFilterKeyboard: Story = { play: async ({ canvas, canvasElement }) => {
  await ready(canvas);
  const group = canvas.getByLabelText("처방/오더 분류");
  const buttons = Array.from(group.querySelectorAll("button"));
  await expect(buttons.filter(button => button.tabIndex === 0)).toHaveLength(1);
  await expect(group).toHaveAttribute("role", "group");
  await expect(group).toHaveStyle({ padding: "3px", height: "30px" });
  const filters = within(group), all = filters.getByRole("button", { name: "전체오더 2" });
  all.focus(); await userEvent.keyboard("{ArrowRight}");
  await expect(filters.getByRole("button", { name: "진료 0" })).toHaveFocus();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await userEvent.keyboard("{ArrowRight}");
  const clinical = filters.getByRole("button", { name: "임상 1" });
  await expect(clinical).toHaveFocus();
  clinical.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, isComposing: false, bubbles: true, cancelable: true }));
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await userEvent.keyboard("{Enter}");
  await expect(clinical).toHaveAttribute("aria-pressed", "true");
  await waitFor(() => expect(canvas.queryByTestId(`chart-order-row-${fixture.rows[1].orderId}`)).not.toBeInTheDocument());
  await expect(canvas.getByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).toBeVisible();
  await userEvent.keyboard("{End}");
  const other = filters.getByRole("button", { name: "기타 0" });
  await expect(other).toHaveFocus(); await userEvent.keyboard(" ");
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.queryByTestId(`chart-order-row-${fixture.rows[0].orderId}`)).not.toBeInTheDocument();
  await userEvent.keyboard("{Home}{Enter}");
  await expect(all).toHaveFocus(); await expect(all).toHaveAttribute("aria-pressed", "true");
  await ready(canvas);
  await expect(Array.from(group.querySelectorAll("button")).filter(button => button.tabIndex === 0)).toHaveLength(1);
  await expect(fixture.requests.filter(request => request.method !== "GET")).toHaveLength(0);
  await expect(within(canvasElement).getByRole("table", { name: "처방/오더 테이블" })).toBeVisible();
} };
