import { expect, test, type Page } from "@playwright/test";

const createButton = (page: Page) =>
  page.getByRole("button", { name: "+ 새 차트", exact: true }).first();

async function openNewChartDialog(page: Page) {
  await createButton(page).click();
  const dialog = page.getByRole("dialog", {
    name: "새 차트를 어느 진료에 추가하시겠습니까?",
  });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function createNewChart(page: Page) {
  const dialog = await openNewChartDialog(page);
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().includes("chart/encounter-charts"),
  );
  await dialog
    .getByRole("button", { name: "선택한 진료에 차트 추가", exact: true })
    .click();
  return created;
}

test("new charts isolate SOAP, preserve saves across switches and refresh, and complete individually", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-coco-260501&patientId=patient-coco&modulePanel=open&aside=history");
  await expect(page.getByLabel("SOAP 블록 문서")).toBeVisible();
  const create = createButton(page);
  await expect(create).toBeEnabled();
  const firstDialog = await openNewChartDialog(page);
  await expect(firstDialog).toContainText("현재 보고 있는 진료");
  await expect(firstDialog).toContainText("새 차트 담당자: 송민재 · 오늘 작성");
  const created = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("chart/encounter-charts"));
  await firstDialog.getByRole("button", { name: "선택한 진료에 차트 추가", exact: true }).click();
  const createdResponse = await created;
  expect(createdResponse.ok()).toBe(true);
  const createdChart = (await createdResponse.json()).chart;
  const createdId = createdChart.id;
  expect(createdChart).toMatchObject({
    authorUserId: "user-admin",
    authorDisplayName: "송민재",
  });
  await expect(page).toHaveURL(new RegExp(`chartId=${createdId}`));
  await expect(page.locator(`[data-chart-id="${createdId}"]`)).toContainText(
    "담당 송민재",
  );
  await expect(page.getByTestId("chart-additional-record-badge")).toHaveCount(0);
  await expect(page.getByTestId("chart-additional-record-info")).toHaveCount(0);
  const firstId = new URL(page.url()).searchParams.get("chartId")!;
  const editor = page.getByLabel("SOAP 블록 문서");
  const paragraph = editor.locator('.bn-block-content[data-content-type="paragraph"]').first();
  await expect(paragraph).toBeEditable();
  await paragraph.click();
  await page.keyboard.type("Synthetic morning chart note");
  const saved = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("chart/soap-notes") && response.request().postDataJSON()?.chartId === firstId);
  // Creation must flush the original chart, even while its debounce is pending.
  await (await createNewChart(page));
  expect((await saved).ok()).toBe(true);
  await expect.poll(() => new URL(page.url()).searchParams.get("chartId")).not.toBe(firstId);
  const secondId = new URL(page.url()).searchParams.get("chartId")!;
  await expect(editor).not.toContainText("Synthetic morning chart note");
  await expect(page.getByLabel("처방 조회 범위")).toHaveCount(0);
  await expect(paragraph).toBeEditable();
  await paragraph.click();
  await page.keyboard.type("Synthetic afternoon chart note");
  await page.locator(`[data-chart-id="${firstId}"]`).click();
  await expect(editor).toContainText("Synthetic morning chart note");
  await expect(editor).not.toContainText("Synthetic afternoon chart note");
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`chartId=${firstId}`));
  await expect(editor).toContainText("Synthetic morning chart note");
  await page.locator(`[data-chart-id="${secondId}"]`).click();
  await expect(editor).toContainText("Synthetic afternoon chart note");
  const completeButton = page.getByRole("button", { name: "차트 작성 완료", exact: true });
  await expect(page.getByTestId("chart-completion-status")).toHaveText("작성 중");
  const completion = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("chart/encounter-charts"));
  await completeButton.click();
  const completionResponse = await completion;
  expect(completionResponse.ok()).toBe(true);
  expect(completionResponse.request().postDataJSON()).toMatchObject({ encounterId: "encounter-coco-260501", chartId: secondId });
  expect((await completionResponse.json()).chart).toMatchObject({ id: secondId, status: "signed" });
  await expect(page.getByRole("dialog", { name: /미확정 오더/ })).toHaveCount(0);
  await expect(page.getByText("차트 작성을 완료했습니다.")).toBeVisible();
  await expect(page.getByTestId("chart-completion-status")).toHaveText("완료");
  // CHART-PR-043 2B: a completed chart is read-only; an eligible user (송민재, the author and an administrator) can reopen it.
  const reopenButton = page.getByRole("button", { name: "진행중으로 되돌리기", exact: true });
  await expect(reopenButton).toBeEnabled();
  await expect(completeButton).toHaveCount(0);
  await expect(page.getByRole("button", { name: "진료 보조 액션 열기", exact: true })).toBeEnabled();
  await expect(page.locator(`[data-chart-id="${secondId}"]`)).toContainText("완료");
  await expect(page.getByRole("button", { name: "완료 차트 수정", exact: true })).toHaveCount(0);
  await expect(page.locator(`[data-chart-id="${firstId}"]`)).not.toContainText("완료");
  await expect(page.locator(`[data-chart-id="${firstId}"]`)).toContainText("작성 중");
  await expect(create).toBeEnabled();
  // A block is not itself contenteditable, so a negative toBeEditable() on it throws;
  // read-only means the editor exposes no editable root.
  await expect(editor.locator('[contenteditable="true"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Order 추가", exact: true }).first()).toBeDisabled();
  const revisionsButton = page.getByRole("button", { name: /^수정 이력/ });
  await expect(revisionsButton).toHaveCount(0);
  await reopenButton.click();
  const reopenDialog = page.getByRole("dialog", { name: "차트를 진행중으로 되돌립니다" });
  await expect(reopenDialog).toContainText("완료 당시의 내용은 수정 이력에 남습니다.");
  const confirmReopen = reopenDialog.getByRole("button", { name: "되돌리기", exact: true });
  await expect(confirmReopen).toBeDisabled();
  await reopenDialog.getByLabel("되돌리는 사유", { exact: true }).fill("Synthetic correction after review");
  const reopen = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("chart/encounter-charts/reopen"));
  await confirmReopen.click();
  const reopenResponse = await reopen;
  expect(reopenResponse.ok()).toBe(true);
  expect(reopenResponse.request().postDataJSON()).toMatchObject({ encounterId: "encounter-coco-260501", chartId: secondId, reason: "Synthetic correction after review" });
  expect((await reopenResponse.json()).chart).toMatchObject({ id: secondId, status: "autosaved" });
  await expect(reopenDialog).toHaveCount(0);
  await expect(page.getByText("차트를 진행중으로 되돌렸습니다.")).toBeVisible();
  await expect(page.getByTestId("chart-completion-status")).toHaveText("작성 중");
  await expect(completeButton).toBeEnabled();
  await expect(reopenButton).toHaveCount(0);
  await expect(paragraph).toBeEditable();
  await expect(page.getByRole("button", { name: "Order 추가", exact: true }).first()).toBeEnabled();
  await expect(revisionsButton).toContainText("1");
  await revisionsButton.click();
  const revisionDialog = page.getByRole("dialog", { name: "수정 이력", exact: true });
  await expect(revisionDialog.getByTestId("chart-revision-entry")).toHaveCount(1);
  await expect(revisionDialog).toContainText("송민재");
  await expect(revisionDialog).toContainText("되돌리기 · Synthetic correction after review");
  // The content from before the reopen is free text in the document, outside the S/O/A/P fields.
  await expect(revisionDialog).toContainText("자유 서술");
  await expect(revisionDialog).toContainText("Synthetic afternoon chart note");
  await expect(revisionDialog).not.toContainText("기록된 내용이 없습니다.");
  await revisionDialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(revisionDialog).toHaveCount(0);
  await paragraph.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" reopened");
  const recompletion = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("chart/encounter-charts"));
  await completeButton.click();
  const recompletionResponse = await recompletion;
  expect(recompletionResponse.ok()).toBe(true);
  expect((await recompletionResponse.json()).chart).toMatchObject({ id: secondId, status: "signed" });
  await expect(page.getByTestId("chart-completion-status")).toHaveText("완료");
  await page.reload();
  await expect(editor).toContainText("reopened");
  await expect(page.getByTestId("chart-completion-status")).toHaveText("완료");
  await expect(reopenButton).toBeEnabled();
  await expect(revisionsButton).toContainText("1");
  await expect(page.locator(`[data-chart-id="${firstId}"]`)).not.toContainText("완료");
  await expect(page.getByRole("button", { name: "Order 추가", exact: true }).first()).toBeDisabled();
  await expect(page.getByText("오더 정보를 불러오는 중", { exact: false })).toHaveCount(0);
  await page.screenshot({ path: "/tmp/chart-pr037-two-charts.png", fullPage: false });
  expect(errors).toEqual([]);
});

test("chart completion notices unconfirmed orders, keeps writing on cancel, and leaves the orders untouched", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-coco-260501&patientId=patient-coco&modulePanel=open&aside=history");
  await expect(createButton(page)).toBeEnabled();
  const createdResponse = await createNewChart(page);
  expect(createdResponse.ok()).toBe(true);
  const chartId = (await createdResponse.json()).chart.id as string;
  await expect(page).toHaveURL(new RegExp(`chartId=${chartId}`));
  // Scope one synthetic draft order to the new chart without writing it to the shared mock store.
  await page.route("**/api/workspaces/clair-demo/chart/order-drafts*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const body = await response.json() as { rows: Array<Record<string, unknown>> };
    const rows = body.rows.map((row, index) => ({ ...row, originChartId: index === 0 ? chartId : null }));
    await route.fulfill({ response, contentType: "application/json", body: JSON.stringify({ ...body, rows }) });
  });
  const orderWrites: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && /chart\/order-|billing\//.test(request.url())) orderWrites.push(`${request.method()} ${request.url()}`);
  });
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`chartId=${chartId}`));
  const footer = page.getByTestId("chart-order-footer");
  await expect(footer).toContainText(/(미확정|미입력) 오더 1/);
  const unconfirmedRow = page.getByRole("checkbox", { name: "Maropitant 16mg T 선택" });
  await expect(unconfirmedRow).toBeVisible();
  const completeButton = page.getByRole("button", { name: "차트 작성 완료", exact: true });
  const chartRow = page.locator(`[data-chart-id="${chartId}"]`);
  await expect(chartRow).toContainText("작성 중");
  let signRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "PATCH" && request.url().includes("chart/encounter-charts")) signRequests += 1;
  });

  await completeButton.click();
  const notice = page.getByRole("dialog", { name: "미확정 오더 1건이 남아 있습니다" });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("차트를 완료해도 미확정 오더는 그대로 남습니다.");
  await notice.getByRole("button", { name: "계속 작성", exact: true }).click();
  await expect(notice).toHaveCount(0);
  expect(signRequests).toBe(0);
  await expect(page.getByTestId("chart-completion-status")).toHaveText("작성 중");
  await expect(chartRow).toContainText("작성 중");
  await expect(completeButton).toBeEnabled();
  await expect(page.getByLabel("SOAP 블록 문서").locator('.bn-block-content[data-content-type="paragraph"]').first()).toBeEditable();
  await expect(unconfirmedRow).toBeEnabled();

  await completeButton.click();
  await expect(notice).toBeVisible();
  const completion = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("chart/encounter-charts"));
  await notice.getByRole("button", { name: "차트 작성 완료", exact: true }).click();
  const completionResponse = await completion;
  expect(completionResponse.ok()).toBe(true);
  expect((await completionResponse.json()).chart).toMatchObject({ id: chartId, status: "signed" });
  await expect(notice).toHaveCount(0);
  await expect(page.getByTestId("chart-completion-status")).toHaveText("완료");
  await expect(chartRow).toContainText("완료");
  await expect(completeButton).toHaveCount(0);
  await expect(page.getByRole("button", { name: "진행중으로 되돌리기", exact: true })).toBeEnabled();
  await expect(unconfirmedRow).toBeVisible();
  await expect(footer).toContainText(/(미확정|미입력) 오더 1/);
  // CHART-PR-043 2B: the completed chart's order area is read-only. Selection
  // (the entry to confirm and to N개 Order 수납 청구) and 전체 수납 청구 are disabled.
  await expect(unconfirmedRow).toBeDisabled();
  await expect(footer.getByRole("button", { name: "전체 수납 청구", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Order 추가", exact: true }).first()).toBeDisabled();
  expect(orderWrites).toEqual([]);
});

test("failed SOAP save blocks chart creation, preserves text, and explicit retry recovers", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-coco-260501&patientId=patient-coco&modulePanel=open&aside=history");
  const create = createButton(page);
  await expect(create).toBeEnabled();
  const createdResponse = await createNewChart(page);
  expect(createdResponse.ok()).toBe(true);
  const createdId = (await createdResponse.json()).chart.id;
  await expect(page).toHaveURL(new RegExp(`chartId=${createdId}`));
  const chartId = new URL(page.url()).searchParams.get("chartId")!;
  const editor = page.getByLabel("SOAP 블록 문서");
  let failNext = true;
  await page.route("**/chart/soap-notes", async (route) => {
    if (route.request().method() === "PATCH" && failNext) {
      failNext = false;
      await route.fulfill({ status: 500, json: { ok: false, status: 500, error: "db_write_failed" } });
    } else await route.continue();
  });
  const paragraph = editor.locator('.bn-block-content[data-content-type="paragraph"]').first();
  await expect(paragraph).toBeEditable();
  await paragraph.click(); await page.keyboard.type("Synthetic preserved failed-save text");
  const failedDialog = await openNewChartDialog(page);
  await failedDialog.getByRole("button", { name: "선택한 진료에 차트 추가", exact: true }).click();
  await expect.poll(() => failNext).toBe(false);
  await expect(failedDialog).toBeVisible();
  await expect(page.locator('h2[aria-label="Subject/Object"]')).toContainText("저장 실패");
  await expect(page).toHaveURL(new RegExp(`chartId=${chartId}`));
  await expect(editor).toContainText("Synthetic preserved failed-save text");
  await failedDialog.getByRole("button", { name: "취소" }).click();
  const errorNotice = page.getByTestId("chart-soap-save-error");
  await errorNotice.getByRole("button", { name: "안내 닫기" }).focus();
  await page.keyboard.press("Enter");
  await expect(errorNotice).toHaveCount(0);
  await expect(page.getByTestId("chart-soap-save-error-collapsed")).toContainText("SOAP를 저장하지 못했습니다");
  await expect(editor).toContainText("Synthetic preserved failed-save text");
  await expect(page.locator('h2[aria-label="Subject/Object"]')).toContainText("저장 실패");
  failNext = true;
  await page.getByTestId("chart-soap-save-error-collapsed").getByRole("button", { name: "다시 저장" }).click();
  await expect(errorNotice).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`chartId=${chartId}`));

  const retry = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("chart/soap-notes") && response.request().postDataJSON()?.chartId === chartId);
  await page.getByRole("button", { name: "SOAP 저장", exact: true }).click();
  expect((await retry).ok()).toBe(true);
  await expect(page.getByRole("heading", { name: "Subject/Object", exact: true })).not.toContainText("저장 실패");
  const recoveredDialog = await openNewChartDialog(page);
  const recoveredCreate = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("chart/encounter-charts"));
  await recoveredDialog.getByRole("button", { name: "선택한 진료에 차트 추가", exact: true }).click();
  expect((await recoveredCreate).ok()).toBe(true);
  await expect.poll(() => new URL(page.url()).searchParams.get("chartId")).not.toBe(chartId);
  await page.locator(`[data-chart-id="${chartId}"]`).click();
  await expect(editor).toContainText("Synthetic preserved failed-save text");
});

test("assessment response advances the SOAP token before the next save and chart switch", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-coco-260501&modulePanel=open&aside=history");
  const create = createButton(page);
  await expect(create).toBeEnabled();
  const chart = (await (await createNewChart(page)).json()).chart;
  await expect(page).toHaveURL(new RegExp(`chartId=${chart.id}`));
  const paragraph = page.getByLabel("SOAP 블록 문서").locator('.bn-block-content[data-content-type="paragraph"]').first();
  await paragraph.click();
  const initialSave = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("chart/soap-notes"));
  await page.keyboard.type("Synthetic diagnosis revision check");
  expect((await initialSave).ok()).toBe(true);
  let assessed = false;
  const expectedToken = "2026-09-09T07:30:00.123456+00:00";
  const sentTokens: unknown[] = [];
  await page.route("**/chart/diagnoses", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    expect(body.ok).toBe(true);
    const soap = await request.get(`/api/workspaces/clair-demo/chart/soap-notes?encounterId=encounter-coco-260501&chartId=${chart.id}`, { headers: { "x-clair-demo-session-user-id": "user-vet" } });
    const saved = (await soap.json()).soapNote;
    assessed = true;
    // The real RPC holds the note lock while recording assessments. A redundant
    // editable-toggle event must not enqueue a SOAP save with the old revision.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ response, json: { ...body, chart: { ...saved, updatedAt: expectedToken } } });
  });
  await page.route("**/chart/soap-notes", async (route) => {
    if (route.request().method() !== "PATCH" || !assessed) return route.continue();
    const input = route.request().postDataJSON();
    sentTokens.push(input.expectedUpdatedAt);
    await route.fulfill({ json: { ok: true, status: 200, auditRecorded: true, soapNote: { ...chart, blockDocument: input.blockDocument, updatedAt: expectedToken } } });
  });
  const diagnosisName = "Synthetic diagnosis revision assessment";
  const diagnosisPanel = page.getByLabel("진단명 관리");
  const diagnosisSearch = diagnosisPanel.getByRole("textbox", {
    name: "진단명 검색",
  });
  const assessmentSaved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("chart/diagnoses"));
  await diagnosisSearch.fill(diagnosisName);
  await page
    .getByRole("option", { name: new RegExp(`${diagnosisName}.*직접 추가`) })
    .click();
  expect((await assessmentSaved).ok()).toBe(true);
  await expect(
    diagnosisPanel.getByRole("row", { name: new RegExp(diagnosisName) }),
  ).toBeVisible();
  expect(sentTokens).toEqual([]);
  await expect(page.getByRole("button", { name: "SOAP 저장", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "SOAP 저장", exact: true }).click();
  await expect.poll(() => sentTokens.length).toBeGreaterThan(0);
  expect(sentTokens).toEqual(sentTokens.map(() => expectedToken));
  await expect(page.getByText("저장 충돌", { exact: true })).toHaveCount(0);
  await (await createNewChart(page));
  await expect(page).not.toHaveURL(new RegExp(`chartId=${chart.id}`));
  await expect(diagnosisPanel.getByText(diagnosisName)).toHaveCount(0);
  await page.locator(`[data-chart-id="${chart.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`chartId=${chart.id}`));
  await expect(
    diagnosisPanel.getByRole("row", { name: new RegExp(diagnosisName) }),
  ).toBeVisible();
});


test("chart read errors fold without unlocking editing and reopen on a failed retry", async ({ page }) => {
  let failSoap = true;
  let failOrders = true;
  let orderWrites = 0;
  await page.route("**/chart/soap-notes?*", async (route) => {
    if (failSoap) await route.fulfill({ status: 503, json: { ok: false, error: "db_read_failed" } });
    else await route.continue();
  });
  await page.route("**/chart/order-drafts**", async (route) => {
    if (route.request().method() === "PATCH") orderWrites += 1;
    if (route.request().method() === "GET" && failOrders) {
      await route.fulfill({ status: 503, json: { ok: false, error: "db_read_failed" } });
    } else await route.continue();
  });
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-kong-260501&patientId=patient-kong&modulePanel=open&aside=closed");
  const soapError = page.getByTestId("chart-soap-read-error");
  await expect(soapError).toBeVisible();
  await soapError.getByRole("button", { name: "안내 닫기" }).click();
  await expect(page.getByLabel("SOAP 저장", { exact: true }).getByRole("button")).toBeDisabled();
  await page.getByTestId("chart-soap-read-error-collapsed").getByRole("button", { name: "다시 불러오기" }).click();
  await expect(soapError).toBeVisible();
  failSoap = false;
  await soapError.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(soapError).toHaveCount(0);
  await expect(page.getByLabel("SOAP 블록 문서").getByRole("textbox")).toBeEditable();
  const orderError = page.getByTestId("chart-order-state-error");
  await expect(orderError).toContainText("오더 정보를 불러오지 못했습니다");
  await orderError.getByRole("button", { name: "안내 닫기" }).click();
  await expect(page.getByTestId("chart-order-state-error-collapsed")).toContainText("오더 정보를 불러오지 못했습니다");
  await page.getByTestId("chart-order-state-error-collapsed").getByRole("button", { name: "다시 불러오기" }).click();
  await expect(orderError).toBeVisible();
  expect(orderWrites).toBe(0);
  failOrders = false;
  await orderError.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(orderError).toHaveCount(0);
  await expect(page.getByLabel("Maropitant 16mg T 청구서명 수정")).toBeEnabled();
});

test("chart list retry reopens the error and never claims an empty chart", async ({ page }) => {
  let failList = true;
  await page.route("**/chart/encounter-charts?*", async (route) => {
    if (failList) await route.fulfill({ status: 503, json: { ok: false, error: "db_read_failed" } });
    else await route.continue();
  });
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-kong-260501&patientId=patient-kong&modulePanel=open&aside=closed");
  const error = page.getByRole("alert").filter({ hasText: "차트 목록을 불러오지 못했습니다" });
  await expect(error).toBeVisible();
  await error.getByRole("button", { name: "안내 닫기" }).click();
  await expect(error).toHaveCount(0);
  await expect(page.getByText("이 접수에 작성된 차트가 없습니다")).toHaveCount(0);
  await page.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(error).toBeVisible();
  failList = false;
  await error.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(page.getByLabel("SOAP 블록 문서")).toBeVisible();
});

test("matching SOAP readback resolves a stale token without a conflict notice", async ({ page }) => {
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-coco-260501&patientId=patient-coco&modulePanel=open&aside=history");
  await expect(createButton(page)).toBeEnabled();
  const created = await createNewChart(page);
  const chart = (await created.json()).chart;
  await expect(page).toHaveURL(new RegExp(`chartId=${chart.id}`));

  let reconciledDocument: unknown;
  let soapPatchAttempts = 0;
  await page.route("**/chart/soap-notes*", async (route) => {
    if (route.request().method() === "PATCH") {
      soapPatchAttempts += 1;
      reconciledDocument = route.request().postDataJSON()?.blockDocument;
      await route.fulfill({
        status: 409,
        json: { ok: false, status: 409, denialReason: "soap_note_conflict" },
      });
      return;
    }
    if (route.request().method() === "GET" && reconciledDocument) {
      await route.fulfill({
        json: {
          ok: true,
          status: 200,
          soapNote: {
            ...chart,
            blockDocument: reconciledDocument,
            updatedAt: "2026-09-20T00:30:00.000Z",
          },
        },
      });
      return;
    }
    await route.continue();
  });

  const editor = page.getByLabel("SOAP 블록 문서");
  const paragraph = editor.locator('.bn-block-content[data-content-type="paragraph"]').first();
  await paragraph.click();
  await page.keyboard.type("Synthetic matching conflict readback");

  await expect.poll(() => soapPatchAttempts).toBe(1);
  await expect(editor).toContainText("Synthetic matching conflict readback");
  await expect(page.getByTestId("chart-soap-conflict")).toHaveCount(0);
  await expect(page.getByTestId("chart-soap-audit-warning")).toHaveCount(0);
});

test("SOAP conflict dismissal keeps unsaved text, blocks chart switching and rechecks without a stale PATCH", async ({ page }) => {
  await page.goto("/w/clair-demo/treatment?encounterId=encounter-coco-260501&patientId=patient-coco&modulePanel=open&aside=history");
  await expect(createButton(page)).toBeEnabled();
  const created = await createNewChart(page);
  const chartId = (await created.json()).chart.id;
  await expect(page).toHaveURL(new RegExp(`chartId=${chartId}`));
  let soapPatchAttempts = 0;
  await page.route("**/chart/soap-notes", async (route) => {
    if (route.request().method() === "PATCH") soapPatchAttempts += 1;
    await route.fulfill({ status: 409, json: { ok: false, status: 409, denialReason: "soap_note_conflict" } });
  });
  const editor = page.getByLabel("SOAP 블록 문서");
  const paragraph = editor.locator('.bn-block-content[data-content-type="paragraph"]').first();
  await expect(paragraph).toBeEditable();
  await paragraph.click();
  await page.keyboard.type("Synthetic conflicting note stays here");
  const conflict = page.getByTestId("chart-soap-conflict");
  await expect(conflict).toBeVisible();
  await conflict.getByRole("button", { name: "안내 닫기" }).click();
  await expect(conflict).toHaveCount(0);
  await expect(page.getByTestId("chart-soap-conflict-collapsed")).toContainText("SOAP 저장 충돌");
  await expect(editor).toContainText("Synthetic conflicting note stays here");
  const dialog = await openNewChartDialog(page);
  await dialog.getByRole("button", { name: "선택한 진료에 차트 추가", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`chartId=${chartId}`));
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  expect(soapPatchAttempts).toBe(1);
  await page.getByTestId("chart-soap-conflict-collapsed").getByRole("button", { name: "최신 상태 확인" }).click();
  await expect(conflict).toBeVisible();
  await expect(editor).toContainText("Synthetic conflicting note stays here");
  expect(soapPatchAttempts).toBe(1);
});
