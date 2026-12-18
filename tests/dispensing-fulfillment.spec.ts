import { expect, test, type Page } from "@playwright/test";
import { syntheticInstruction } from "../src/features/dispensing/instruction-fixtures";
import type { InstructionDocument } from "../src/features/fulfillment/instruction-contract";

import { SESSION_WORKSPACES_STORAGE_KEY } from "../src/features/auth/workspace-session";
import { PREPARED_EMPTY_CLINIC_WORKSPACE_ID } from "../src/lib/emr-domain/demo-workspaces";
import type { ExecutionContext, ExecutionResultVersion } from "../src/features/fulfillment/execution-result-contract";
import type { PatientVitalMeasurement } from "../src/features/patient-vitals/patient-vital-types";
import { createDefaultWorkspaceVitalSettingsSnapshot } from "../src/features/patient-vitals/workspace-vital-settings";

test("copied treatment link reopens the exact instruction when an encounter has multiple work items", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const encounterId = "97090000-0000-4000-8000-000000000031";
  const dispensingId = "97090000-0000-4000-8000-000000000032";
  const treatmentId = "97090000-0000-4000-8000-000000000033";
  const date = "2026-09-07";
  const requestedDates: string[] = [];

  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const params = new URL(route.request().url()).searchParams;
    requestedDates.push(params.get("date") ?? "");
    const queueType = params.get("queueType");
    const id = queueType === "treatment" ? treatmentId : dispensingId;
    await route.fulfill({ json: { ok: true, workItems: params.get("date") === date ? [{
      id, workspaceId, encounterId, orderId: id, queueType, requestCycle: 1,
      rowRevision: 1, status: "requested", createdAt: "2026-09-07T01:30:00.000Z",
      updatedAt: "2026-09-07T01:30:00.000Z",
      sourceSnapshot: { patientName: "초코", guardianName: "보호자", orderDisplayName: queueType === "treatment" ? "피하 수액" : "경구약" },
    }] : [] } });
  });

  await page.goto(`/w/${workspaceId}/dispensing?date=${date}&encounterId=${encounterId}&queueItemId=live-fulfillment-${treatmentId}&modulePanel=closed&aside=closed`);
  await expect(page.getByRole("heading", { name: "처치 지시서" })).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
  await page.getByRole("button", { name: "문서 추가 작업" }).press("Enter");
  await page.getByRole("menuitem", { name: "지시서 링크 복사" }).click();
  const copiedLink = await page.evaluate(() => navigator.clipboard.readText());
  const copiedUrl = new URL(copiedLink);
  expect(copiedUrl.searchParams.get("queueItemId")).toBe(`live-fulfillment-${treatmentId}`);
  expect(copiedUrl.searchParams.get("date")).toBe(date);
  expect(copiedUrl.searchParams.get("modulePanel")).toBe("closed");

  await page.goto(copiedLink);
  await expect(page.getByRole("heading", { name: "처치 지시서" })).toBeVisible();
  expect(requestedDates).toContain(date);
});

for (const queueType of ["dispensing", "treatment"] as const) {
  test(`${queueType} opens the source chart of an encounter outside the live queue`, async ({ page }) => {
    await grantCheongdamWorkspaceAccess(page);
    await page.setViewportSize({ width: 1062, height: 866 });
    const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
    const workItemId = "97090000-0000-4000-8000-000000000041";
    const encounterId = "97090000-0000-4000-8000-000000000042";
    const originChartId = "97090000-0000-4000-8000-000000000043";
    const newerChartId = "97090000-0000-4000-8000-000000000044";
    const date = "2026-09-07";
    const recordedAt = `${date}T01:30:00.000Z`;
    const sourceChart = { id: originChartId, encounterId, status: "signed", createdAt: recordedAt, updatedAt: recordedAt };
    let sourceChartAvailable = true;

    await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
      const query = new URL(route.request().url()).searchParams;
      await route.fulfill({ json: { ok: true, workItems: query.get("queueType") === queueType ? [{
        id: workItemId, workspaceId, encounterId, originChartId, orderId: syntheticInstruction.items[0].orderId,
        queueType, requestCycle: 1, rowRevision: 1, status: "in_progress", startedAt: recordedAt,
        createdAt: recordedAt, updatedAt: recordedAt, sourceSnapshot: { patientName: "합성 환자", orderDisplayName: "합성 오더" },
      }] : [] } });
    });
    await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}/instruction`, (route) =>
      route.fulfill({ json: { ok: true, document: { ...syntheticInstruction, queueType, firstStartedAt: recordedAt } } }));
    await page.route(`**/api/workspaces/${workspaceId}/chart/live-queue?*`, (route) =>
      route.fulfill({ json: { ok: true, queue: [] } }));
    await page.route(`**/api/workspaces/${workspaceId}/chart/preconsultation-context?*`, (route) => {
      expect(new URL(route.request().url()).searchParams.get("encounterId")).toBe(encounterId);
      return route.fulfill({ json: { ok: true, context: {
        encounter: { id: encounterId, encounterNo: "합성 진료", status: "completed", receptionType: "walk_in", checkedInAt: recordedAt },
        patient: { id: "synthetic-patient", patientNo: "합성-01", name: "합성 환자", species: "dog", sex: "unknown" },
        queue: { id: "synthetic-queue", status: "done" }, priorEncounterCount: 0, vitals: [], history: [],
      } } });
    });
    await page.route(`**/api/workspaces/${workspaceId}/chart/encounter-charts?*`, (route) =>
      route.fulfill({ json: { ok: true, charts: [
        { ...sourceChart, id: newerChartId, createdAt: `${date}T02:30:00.000Z` },
        ...(sourceChartAvailable ? [sourceChart] : []),
      ] } }));
    await page.route(`**/api/workspaces/${workspaceId}/chart/soap-notes?*`, (route) => {
      expect(new URL(route.request().url()).searchParams.get("chartId")).toBe(originChartId);
      return route.fulfill({ json: { ok: true, soapNote: sourceChart } });
    });

    await page.goto(`/w/${workspaceId}/dispensing?date=${date}&queueItemId=live-fulfillment-${workItemId}&modulePanel=closed&aside=closed`);
    const toolbar = page.locator('[data-slot="emr-page-header"]').filter({
      has: page.getByRole("heading", { name: queueType === "dispensing" ? "조제 지시서" : "처치 지시서" }),
    });
    const more = toolbar.getByRole("button", { name: "문서 추가 작업" });
    await expect(toolbar.getByRole("button", { name: /링크 복사/ })).toHaveCount(0);
    await expect(more.locator("..").getByRole("separator")).toHaveCount(0);
    await more.press("Enter");
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText(["오더 차트로 이동", "지시서 링크 복사"]);

    const soapRead = page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/chart/soap-notes"));
    await menu.getByRole("menuitem", { name: "오더 차트로 이동" }).click();
    const soapQuery = new URL((await soapRead).url()).searchParams;
    expect(soapQuery.get("encounterId")).toBe(encounterId);
    expect(soapQuery.get("chartId")).toBe(originChartId);
    await expect(page).toHaveURL(new RegExp(`/treatment\\?.*chartId=${originChartId}`));
    // The chart opens in its own tab, so the instruction tab stays open behind it.
    const workspaceTabs = page.getByRole("tablist", { name: "열린 업무 탭" });
    await expect(workspaceTabs.getByRole("tab", { name: /진료\/차트/ })).toHaveAttribute("aria-selected", "true");
    await expect(workspaceTabs.getByRole("tab", { name: /조제\/처치/ })).toHaveCount(1);

    if (queueType === "treatment") {
      sourceChartAvailable = false;
      await page.reload();
      await expect(page.getByText("오더 차트를 열지 못했습니다", { exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/treatment\\?.*chartId=${originChartId}`));
    }
  });
}

test("patient history combines dispensing and treatment orders and filters by category", async ({ page }) => {
  await page.goto(
    "/w/clair-demo/dispensing?date=2026-05-01&workItemId=fulfill-order-coco-maropitant&modulePanel=closed&aside=history",
  );

  const aside = page.locator("#dispensing-content-aside");
  await expect(aside).toContainText("조제/처치 이력");
  await expect(aside).toContainText("Maropitant 16mg T");
  await expect(aside).toContainText("피하 수액 처치");
  await expect(aside).not.toContainText("user-tech");

  await aside.getByRole("button", { name: "처치", exact: true }).click();
  await expect(aside).toContainText("피하 수액 처치");
  await expect(aside).not.toContainText("Maropitant 16mg T");

  await aside.getByRole("button", { name: "조제", exact: true }).click();
  await expect(aside).toContainText("Maropitant 16mg T");
  await expect(aside).not.toContainText("피하 수액 처치");
});

test("combined patient history search, dates and staff filters keep category navigation", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?date=2026-05-01&workItemId=fulfill-order-coco-maropitant&modulePanel=closed&aside=history");
  const aside = page.locator("#dispensing-content-aside");
  const cards = aside.locator('[data-testid^="patient-history-item-"]');
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  await aside.getByRole("button", { name: "검색", exact: true }).click();
  const search = aside.getByRole("searchbox", { name: "조제/처치 이력 검색" });
  await search.fill("피하 수액");
  await expect(aside).toContainText("피하 수액 처치");
  await expect(aside).not.toContainText("Maropitant 16mg T");
  await aside.getByRole("button", { name: "조제", exact: true }).click();
  await expect(aside.getByTestId("dispensing-content-aside-empty-state")).toContainText("검색 결과가 없습니다");
  await search.press("Escape");
  await expect(aside).toContainText("Maropitant 16mg T");
  await aside.getByRole("button", { name: "전체", exact: true }).click();
  await expect(cards).toHaveCount(total);
  await aside.getByRole("button", { name: "필터", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "조제/처치 이력 필터" });
  const staff = dialog.getByRole("checkbox").last();
  await staff.check();
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(cards.first()).toBeVisible();
  await aside.getByRole("button", { name: "필터", exact: true }).click();
  await dialog.getByRole("button", { name: "초기화", exact: true }).click();
  await dialog.getByLabel("시작일").fill("2026-05-01");
  await dialog.getByLabel("종료일").fill("2026-05-01");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(cards.first()).toBeVisible();
  await expect(aside.locator('[data-testid^="dispensing-content-aside-group-"]')).toHaveCount(1);
  await expect(aside.getByRole("button", { name: "날짜 조건 해제", exact: true })).toHaveCount(0);
  await expect(aside.getByRole("button", { name: "필터", exact: true }).locator('[data-slot="history-filter-indicator"]')).toBeVisible();
  await aside.getByRole("button", { name: "필터", exact: true }).click();
  await dialog.getByRole("button", { name: "초기화", exact: true }).click();
  await dialog.getByRole("button", { name: "적용", exact: true }).click();
  await expect(cards).toHaveCount(total);
  await expect(aside.getByRole("button", { name: "필터", exact: true }).locator('[data-slot="history-filter-indicator"]')).toHaveCount(0);
});

test("existing dispensing execution history preserves the confirmed plan and appends an explicit correction", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const id = "97080000-0000-4000-8000-000000000001";
  let context: ExecutionContext = { workspaceId, workItemId: id, taskId: id, orderId: id, encounterId: id,
    attemptNo: 1, workItemRevision: 2, clinicalOrderType: "dispensing", status: "completed", isCurrentAttempt: true,
    planSnapshot: { detailInputs: { dose: 0.5, doseUnit: "tablet", totalQuantity: 8 }, calculationOutputs: { plannedPracticalTotalQuantity: 8, dispenseUnit: "tablet" } },
    planSha256: "a".repeat(64), resultRequired: true, canRecord: true, results: [{
      id: "97080000-0000-4000-8000-000000000002", version: 1, previousResultId: null, schemaVersion: 1,
      payload: { preparedQuantity: 7.5, preparedUnit: "tablet" }, performedAt: "2026-09-06T00:00:00.000Z",
      performedByUserId: id, recordedByUserId: id, recordedAt: "2026-09-06T00:00:00.000Z",
      varianceReason: "합성 계량 차이", amendmentReason: null, planSha256: "a".repeat(64),
    }] };
  const bodies: Array<Record<string, unknown>> = [];
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async route => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({ json: { ok: true, workItems: queueType === "dispensing" ? [{ workspaceId, id, orderId: id, encounterId: id,
      taskId: id, taskAttemptNo: 1, requestCycle: 1, rowRevision: context.workItemRevision, status: context.status,
      queueType: "dispensing", assignedToUserId: id, requestedByUserId: id,
      patientName: "합성 수행 환자", guardianName: "합성 보호자", requesterName: "합성 수의사",
      createdAt: "2026-09-06T00:00:00.000Z", updatedAt: "2026-09-06T00:00:00.000Z",
      sourceSnapshot: { orderDisplayName: "합성 조제 작업", instruction: "합성 테스트" },
    }] : [] } });
  });
  await installExecutionInstruction(page, workspaceId, id, () => context);
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/execution`, async route => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON(); bodies.push(body);
      const record: ExecutionResultVersion = { id: `97080000-0000-4000-8000-00000000000${context.results.length + 2}`,
        version: context.results.length + 1, previousResultId: context.results.at(-1)?.id ?? null, schemaVersion: 1,
        payload: body.payload, performedAt: body.performedAt, performedByUserId: id, recordedByUserId: id,
        recordedAt: new Date().toISOString(), varianceReason: body.varianceReason, amendmentReason: body.amendmentReason, planSha256: context.planSha256 };
      context = { ...context, status: "completed", workItemRevision: 3, results: [...context.results, record] };
    }
    await route.fulfill({ json: { ok: true, context } });
  });
  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page.getByTestId(`order-queue-item-live-fulfillment-${id}`).click();
  await expect.poll(() => {
    const url = new URL(page.url());
    return {
      date: url.searchParams.get("date"),
      encounterId: url.searchParams.get("encounterId"),
      workItemId: url.searchParams.get("workItemId"),
    };
  }).toMatchObject({
    date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    encounterId: id,
    workItemId: id,
  });
  await expect(page.getByText("합성 수행 환자").first()).toBeVisible();
  await expect(page.getByText("합성 수의사").first()).toBeVisible();
  await openInstructionExecutionHistory(page);
  const dialog = page.getByRole("dialog", { name: "실제 수행기록" });
  await expect(dialog.getByText("버전 1", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "기록 정정", exact: true }).click();
  await expect(dialog.getByLabel("실제 준비수량", { exact: false })).toHaveValue("7.5");
  await dialog.getByLabel("실제 준비수량", { exact: false }).fill("8");
  await expect(dialog.getByRole("button", { name: "정정 저장" })).toBeDisabled();
  await dialog.getByLabel("정정 사유", { exact: false }).fill("합성 수량 재확인");
  await dialog.getByRole("button", { name: "정정 저장" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toMatchObject({ expectedResultVersion: 1, amendmentReason: "합성 수량 재확인", payload: { preparedQuantity: 8 } });
  await expect(dialog.getByText("버전 2", { exact: false })).toBeVisible();
  expect(context.results[0].payload.preparedQuantity).toBe(7.5);
  expect(context.planSnapshot).toMatchObject({ calculationOutputs: { plannedPracticalTotalQuantity: 8 } });
});

test("existing treatment V2 execution history displays recorded measurements separately from the plan", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const id = "97040000-0000-4000-8000-000000000001";
  const context: ExecutionContext = { workspaceId, workItemId: id, taskId: id, orderId: id, encounterId: id,
    attemptNo: 1, workItemRevision: 2, clinicalOrderType: "treatment", status: "completed", isCurrentAttempt: true,
    planSnapshot: { detailSchemaVersion: 2, detailInputs: { procedureKind: "measurement", method: "합성 안압 측정",
      plannedProcedureCount: 1, procedureCountUnit: "session", measurementUnit: "mmHg", deviceProtocol: "TONOVET Plus 합성 수기 프로필" } },
    planSha256: "b".repeat(64), resultRequired: true, canRecord: true, results: [{
      id: "97040000-0000-4000-8000-000000000002", version: 1, previousResultId: null, schemaVersion: 1,
      payload: { performedProcedure: "합성 안압 측정", outcome: "합성 측정값 기록", performedCount: 1,
        performedCountUnit: "session", measurementValue: 12, measurementUnit: "mmHg",
        deviceIdentity: "합성 TONOVET Plus 장비", deviceSettingsPolicy: "not_adjustable" },
      performedAt: "2026-09-06T00:00:00.000Z", recordedAt: "2026-09-06T00:00:00.000Z", performedByUserId: id,
      recordedByUserId: id, varianceReason: null, amendmentReason: null, planSha256: "b".repeat(64),
    }] };
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async route => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({ json: { ok: true, workItems: queueType === "treatment" ? [{ workspaceId, id, orderId: id, encounterId: id,
      taskId: id, taskAttemptNo: 1, requestCycle: 1, rowRevision: context.workItemRevision, status: context.status,
      queueType: "treatment", assignedToUserId: id, requestedByUserId: id,
      createdAt: "2026-09-06T00:00:00.000Z", updatedAt: "2026-09-06T00:00:00.000Z",
      sourceSnapshot: { patientName: "합성 수행 환자", guardianName: "합성 보호자", orderDisplayName: "합성 안압 측정", instruction: "수기 입력 · 연동 안 됨", requestingVetName: "합성 수의사" },
    }] : [] } });
  });
  await installExecutionInstruction(page, workspaceId, id, () => context);
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/execution`, route =>
    route.fulfill({ json: { ok: true, context } }));
  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page.getByTestId(`order-queue-item-live-fulfillment-${id}`).click();
  await openInstructionExecutionHistory(page);
  const dialog = page.getByRole("dialog", { name: "실제 수행기록" });
  await expect(dialog.getByText("버전 1", { exact: false })).toBeVisible();
  await expect(dialog.getByText("12", { exact: true })).toBeVisible();
  await expect(dialog.getByText("합성 TONOVET Plus 장비", { exact: true })).toBeVisible();
  await expect(dialog.getByText("TONOVET Plus 합성 수기 프로필", { exact: true })).toBeVisible();
});

async function grantCheongdamWorkspaceAccess(page: Page) {
  await page.addInitScript(
    ([storageKey, workspaceId]) => {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          currentWorkspaceId: workspaceId,
          workspaces: [
            {
              id: workspaceId,
              displayName: "VIP동물의료센터 청담점",
              representativeName: "김승욱",
              contactEmail: "owner@cheongdam.test",
              contactPhone: null,
              subscriptionStatus: "trialing",
              createdBySessionId: "playwright-default-session",
              createdAt: "2026-06-14T00:00:00.000Z",
            },
          ],
          memberships: [
            {
              id: "membership-cheongdam-playwright-admin",
              workspaceId,
              userSessionId: "playwright-default-session",
              displayName: "Playwright Admin",
              email: "admin@cheongdam.test",
              roles: ["hospital_admin"],
              status: "active",
              createdAt: "2026-06-14T00:00:00.000Z",
              activatedAt: "2026-06-14T00:00:00.000Z",
            },
          ],
          invitations: [],
          updatedAt: "2026-06-14T00:00:00.000Z",
        }),
      );
    },
    [SESSION_WORKSPACES_STORAGE_KEY, PREPARED_EMPTY_CLINIC_WORKSPACE_ID],
  );
}

test("dispensing no-work empty state hides history aside", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  let queueReadCount = 0;

  await page.route(
    `**/api/workspaces/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/fulfillment/work-items?*`,
    async (route) => {
      queueReadCount += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          status: 200,
          enforcedBy: "fulfillment-work-item-persistence",
          workItems: [],
        }),
      });
    },
  );

  await page.goto(
    `/w/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/dispensing?modulePanel=open&aside=history&right=closed`,
  );

  await expect(page.locator("#dispensing-content-aside")).toHaveCount(0);
  const emptyState = page.getByTestId("dispensing-content-empty-state");
  await expect(emptyState).toBeVisible();
  await expect(emptyState).toHaveAttribute("data-surface", "content");
  await expect(emptyState).toHaveAttribute("data-size", "xl");
  await expect(
    emptyState.getByRole("heading", { name: "조제/처치 업무가 없습니다" }),
  ).toBeVisible();
  const refreshButton = emptyState.getByRole("button", { name: "새로고침" });
  await expect(refreshButton).toBeEnabled();
  await expect(page.getByTestId("dispensing-fulfillment-state")).toHaveCount(0);

  const initialQueueReadCount = queueReadCount;
  await refreshButton.click();
  await expect.poll(() => queueReadCount).toBeGreaterThan(initialQueueReadCount);
  await expect(refreshButton).toBeEnabled();
  await expect(page.getByTestId("dispensing-fulfillment-state")).toHaveCount(0);
  await expect(emptyState).toBeVisible();
});

test("dispensing keeps the exact work item when one encounter has multiple queue rows", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const encounterId = "97090000-0000-4000-8000-000000000001";
  const firstId = "97090000-0000-4000-8000-000000000011";
  const secondId = "97090000-0000-4000-8000-000000000012";
  const createItem = (id: string, orderName: string) => ({
    workspaceId,
    id,
    orderId: id,
    encounterId,
    requestCycle: 1,
    rowRevision: 1,
    status: "requested",
    queueType: "dispensing",
    requestedByUserId: "97090000-0000-4000-8000-000000000002",
    patientName: "합성 동일 진료 환자",
    guardianName: "합성 보호자",
    requesterName: "합성 요청 수의사",
    createdAt: "2026-09-12T00:01:00.000Z",
    updatedAt: "2026-09-12T00:01:00.000Z",
    sourceSnapshot: { orderDisplayName: orderName, instruction: `${orderName} 수행` },
  });

  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({
      json: {
        ok: true,
        workItems:
          queueType === "dispensing"
            ? [createItem(firstId, "첫 번째 합성 조제"), createItem(secondId, "두 번째 합성 조제")]
            : [],
      },
    });
  });

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page.getByTestId(`order-queue-item-live-fulfillment-${secondId}`).click();

  await expect.poll(() => {
    const url = new URL(page.url());
    return {
      encounterId: url.searchParams.get("encounterId"),
      workItemId: url.searchParams.get("workItemId"),
    };
  }).toEqual({ encounterId, workItemId: secondId });
  await expect(page.getByText("두 번째 합성 조제", { exact: true }).first()).toBeVisible();
});

test("an order set shows as one dispensing card and any of its orders opens that card", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const encounterId = "97120000-0000-4000-8000-000000000001";
  const setOrderId = "97120000-0000-4000-8000-000000000002";
  const [firstId, secondId, thirdId, singleId] = [11, 12, 13, 14].map((suffix) => `97120000-0000-4000-8000-0000000000${suffix}`);
  const date = "2026-12-05";
  const createItem = (id: string, orderName: string, set?: { sortOrder: number; status?: string }) => ({
    workspaceId,
    id,
    orderId: id,
    encounterId,
    requestCycle: 1,
    rowRevision: 1,
    status: set?.status ?? "requested",
    queueType: "dispensing",
    requestedByUserId: "97120000-0000-4000-8000-000000000003",
    patientName: "합성 세트 조제 환자",
    guardianName: "합성 보호자",
    requesterName: "합성 요청 수의사",
    createdAt: `${date}T00:01:00.000Z`,
    updatedAt: `${date}T00:01:00.000Z`,
    ...(set ? { orderSetOrderId: setOrderId, orderSetName: "합성 피부 처방 세트", orderSortOrder: set.sortOrder } : {}),
    sourceSnapshot: {
      orderDisplayName: orderName,
      ...(set ? { rowType: "set_child", parentOrderId: setOrderId } : {}),
    },
  });
  // The queue read returns set orders out of chart order and mixed with an individual order.
  const workItems = [
    createItem(thirdId, "합성 세트 연고", { sortOrder: 3 }),
    createItem(singleId, "합성 개별 조제"),
    createItem(firstId, "합성 세트 내복약", { sortOrder: 1, status: "in_progress" }),
    createItem(secondId, "합성 세트 점이제", { sortOrder: 2 }),
  ];
  const setIds = [firstId, secondId, thirdId];
  const document = {
    ...syntheticInstruction,
    name: "합성 피부 처방 세트",
    items: setIds.map((id, index) => ({ ...syntheticInstruction.items[0], id, orderId: id, taskId: `synthetic-task-${index}`, name: `합성 세트 품목 ${index + 1}` })),
  } satisfies InstructionDocument;
  const instructionReads: string[] = [];
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const params = new URL(route.request().url()).searchParams;
    await route.fulfill({ json: { ok: true, workItems: params.get("queueType") === "dispensing" && params.get("date") === date ? workItems : [] } });
  });
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*/assignees`, (route) =>
    route.fulfill({ json: { ok: true, assignees: [] } }));
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*/instruction`, async (route) => {
    instructionReads.push(new URL(route.request().url()).pathname.split("/").at(-2) ?? "");
    await route.fulfill({ json: { ok: true, document } });
  });

  await page.goto(`/w/${workspaceId}/dispensing?date=${date}&modulePanel=open&aside=closed`);
  const cards = page.getByTestId(/^order-queue-item-live-fulfillment-/);
  await expect(cards).toHaveCount(2);
  const setCard = page.getByTestId(`order-queue-item-live-fulfillment-${firstId}`);
  await expect(setCard).toContainText("조제 세트");
  await expect(setCard).not.toContainText("조제 세트 3");
  await expect(setCard).toContainText("합성 피부 처방 세트");
  await expect(setCard).not.toContainText("외 2건");
  await expect(page.getByTestId(`order-queue-item-live-fulfillment-${singleId}`)).toContainText("합성 개별 조제");

  await setCard.click();
  await expect.poll(() => {
    const url = new URL(page.url());
    return { queueItemId: url.searchParams.get("queueItemId"), workItemId: url.searchParams.get("workItemId") };
  }).toEqual({ queueItemId: `live-fulfillment-${firstId}`, workItemId: firstId });
  for (const index of [1, 2, 3]) await expect(page.getByText(`합성 세트 품목 ${index}`, { exact: true }).first()).toBeVisible();
  expect(new Set(instructionReads)).toEqual(new Set([firstId]));

  // A chart link names one order of the set. It opens the same card and keeps that order in focus.
  await page.goto(`/w/${workspaceId}/dispensing?date=${date}&workItemId=${thirdId}&focusWorkItemId=${thirdId}&modulePanel=open&aside=closed`);
  await expect(cards).toHaveCount(2);
  await expect(page.getByTestId(`order-queue-item-live-fulfillment-${firstId}`)).toHaveAttribute("data-selected", "true");
  await expect(page.getByText("합성 세트 품목 3", { exact: true }).first()).toBeVisible();
  await expect.poll(() => instructionReads.at(-1)).toBe(thirdId);
});

test("dispensing resolves same-name live rows by exact id and sends commands to the clicked work item", async ({
  page,
}) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const firstEncounterId = "97100000-0000-4000-8000-000000000001";
  const secondEncounterId = "97100000-0000-4000-8000-000000000002";
  const firstId = "97100000-0000-4000-8000-000000000011";
  const sameEncounterId = "97100000-0000-4000-8000-000000000012";
  const otherEncounterId = "97100000-0000-4000-8000-000000000013";
  const commandTargets: string[] = [];
  const executionTargets: string[] = [];
  const createItem = (id: string, encounterId: string, instruction: string) => ({
    workspaceId,
    id,
    orderId: id,
    encounterId,
    requestCycle: 1,
    rowRevision: 1,
    status: "requested",
    queueType: "dispensing",
    requestedByUserId: "97100000-0000-4000-8000-000000000003",
    patientName: "합성 동명이 작업 환자",
    guardianName: "합성 보호자",
    requesterName: "합성 요청 수의사",
    createdAt: "2026-09-12T00:01:00.000Z",
    updatedAt: "2026-09-12T00:01:00.000Z",
    sourceSnapshot: {
      orderDisplayName: "동일한 합성 조제",
      instruction,
    },
  });
  const workItems = [
    createItem(firstId, firstEncounterId, "첫 번째 작업 지시"),
    createItem(sameEncounterId, firstEncounterId, "같은 진료의 두 번째 작업 지시"),
    createItem(otherEncounterId, secondEncounterId, "다른 진료의 작업 지시"),
  ];

  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({
      json: {
        ok: true,
        workItems: queueType === "dispensing" ? workItems : [],
      },
    });
  });
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*`, async (route) => {
    if (route.request().method() !== "PATCH") {
      await route.fallback();
      return;
    }
    const workItemId = new URL(route.request().url()).pathname.split("/").at(-1);
    if (!workItemId) throw new Error("missing work item id");
    commandTargets.push(workItemId);
    await route.fulfill({
      json: {
        ok: true,
        workItems: workItems.map((workItem) =>
          workItem.id === workItemId
            ? { ...workItem, assignedToUserId: "user-tech", rowRevision: 2 }
            : workItem,
        ),
      },
    });
  });
  await page.route(
    `**/api/workspaces/${workspaceId}/fulfillment/work-items/*/execution`,
    async (route) => {
      const workItemId = new URL(route.request().url()).pathname.split("/").at(-2);
      const selectedWorkItem = workItems.find((item) => item.id === workItemId);
      if (!workItemId || !selectedWorkItem) {
        await route.fulfill({ status: 404, json: { ok: false } });
        return;
      }
      executionTargets.push(workItemId);
      await route.fulfill({
        json: {
          ok: true,
          context: {
            workspaceId,
            workItemId,
            taskId: workItemId,
            orderId: workItemId,
            encounterId: selectedWorkItem.encounterId,
            attemptNo: 1,
            workItemRevision: 1,
            clinicalOrderType: "dispensing",
            status: "requested",
            isCurrentAttempt: true,
            planSnapshot: {},
            planSha256: "c".repeat(64),
            resultRequired: true,
            canRecord: false,
            results: [],
          },
        },
      });
    },
  );

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page
    .getByTestId(`order-queue-item-live-fulfillment-${sameEncounterId}`)
    .click();
  await expect.poll(() => {
    const url = new URL(page.url());
    return {
      encounterId: url.searchParams.get("encounterId"),
      workItemId: url.searchParams.get("workItemId"),
    };
  }).toEqual({ encounterId: firstEncounterId, workItemId: sameEncounterId });
  await expect(
    page.getByText("같은 진료의 두 번째 작업 지시", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "수행기록·이력" }).click();
  await expect.poll(() => executionTargets.length).toBeGreaterThan(0);
  expect(new Set(executionTargets)).toEqual(new Set([sameEncounterId]));
  await page
    .getByRole("dialog", { name: "실제 수행기록" })
    .getByRole("button", { name: "닫기", exact: true })
    .click();
  await page.getByRole("button", { name: "담당하기" }).first().click();
  await expect.poll(() => commandTargets).toEqual([sameEncounterId]);

  await page
    .getByTestId(`order-queue-item-live-fulfillment-${otherEncounterId}`)
    .click();
  await expect.poll(() => {
    const url = new URL(page.url());
    return {
      encounterId: url.searchParams.get("encounterId"),
      workItemId: url.searchParams.get("workItemId"),
    };
  }).toEqual({ encounterId: secondEncounterId, workItemId: otherEncounterId });
  await expect(
    page.getByText("다른 진료의 작업 지시", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "수행기록·이력" }).click();
  await expect.poll(() => executionTargets.includes(otherEncounterId)).toBe(true);
  expect(new Set(executionTargets)).toEqual(
    new Set([sameEncounterId, otherEncounterId]),
  );
  await page
    .getByRole("dialog", { name: "실제 수행기록" })
    .getByRole("button", { name: "닫기", exact: true })
    .click();
  await page.getByRole("button", { name: "담당하기" }).first().click();
  await expect.poll(() => commandTargets).toEqual([
    sameEncounterId,
    otherEncounterId,
  ]);
});

test("dispensing fails closed when a live work item id is missing", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const encounterId = "97110000-0000-4000-8000-000000000001";
  const existingId = "97110000-0000-4000-8000-000000000011";
  let commandCount = 0;
  const workItem = {
    workspaceId,
    id: existingId,
    orderId: existingId,
    encounterId,
    requestCycle: 1,
    rowRevision: 1,
    status: "requested",
    queueType: "dispensing",
    requestedByUserId: "97110000-0000-4000-8000-000000000003",
    patientName: "합성 누락 ID 환자",
    guardianName: "합성 보호자",
    requesterName: "합성 요청 수의사",
    createdAt: "2026-09-12T00:01:00.000Z",
    updatedAt: "2026-09-12T00:01:00.000Z",
    sourceSnapshot: {
      orderDisplayName: "동일한 합성 조제",
      instruction: "존재하는 작업 지시",
    },
  };

  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({
      json: {
        ok: true,
        workItems: queueType === "dispensing" ? [workItem] : [],
      },
    });
  });
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*`, async (route) => {
    if (route.request().method() === "PATCH") commandCount += 1;
    await route.fulfill({ status: 404, json: { ok: false } });
  });

  await page.goto(
    `/w/${workspaceId}/dispensing?modulePanel=open&date=2026-09-12&encounterId=${encounterId}&workItemId=missing-live-id`,
  );
  await expect(
    page.getByTestId(`order-queue-item-live-fulfillment-${existingId}`),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /조제 지시서|처치 지시서/ }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "담당하기" })).toHaveCount(0);
  expect(commandCount).toBe(0);
});

type FulfillmentWorkItemStatus =
  | "requested"
  | "accepted"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "returned";

const workspaceId = "clair-demo";

function createFulfillmentWorkItem(overrides: {
  dispensingLineage?: Record<string, unknown>;
  detailInputs?: Record<string, unknown>;
  id: string;
  orderDisplayName: string;
  orderId: string;
  patientId?: string;
  queueType: "dispensing" | "treatment";
  quantity?: number;
  salesUnit?: string;
  status?: FulfillmentWorkItemStatus;
  taskAttemptNo?: number;
  taskId?: string;
  taskStatus?:
    | "pending"
    | "in_progress"
    | "paused"
    | "partial_complete"
    | "complete"
    | "cancelled";
}) {
  return {
    assignedToUserId: overrides.status === "requested" ? null : "user-tech",
    completedAt: null,
    createdAt: "2026-06-09T10:30:00.000Z",
    encounterId: "enc-den456",
    id: overrides.id,
    orderId: overrides.orderId,
    patientId: overrides.patientId,
    queueType: overrides.queueType,
    requestCycle: 1,
    requestedByUserId: "user-vet-suji",
    rowRevision: 1,
    sourceSnapshot: {
      ...(overrides.dispensingLineage
        ? { dispensingLineage: overrides.dispensingLineage }
        : {}),
      ...(overrides.detailInputs
        ? { detailInputs: overrides.detailInputs }
        : {}),
      guardianName: "이지은",
      instruction: `${overrides.orderDisplayName} 수행`,
      orderDisplayName: overrides.orderDisplayName,
      patientName: "코코",
      requestingVetName: "이수지",
      quantity: overrides.quantity,
      salesUnit: overrides.salesUnit,
    },
    status: overrides.status ?? "requested",
    taskAttemptNo: overrides.taskAttemptNo,
    taskId: overrides.taskId,
    taskStatus: overrides.taskStatus,
    updatedAt: "2026-06-09T10:35:00.000Z",
    workspaceId,
  };
}

test("dispensing treatment workspace reads fulfillment queue and sends status mutation", async ({
  page,
}) => {
  const fulfillmentQueueRead = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === "GET" &&
      url.pathname === "/api/workspaces/clair-demo/fulfillment/work-items" &&
      url.searchParams.get("queueType") === "dispensing"
    );
  });
  await page.goto("/w/clair-demo/dispensing?modulePanel=open");

  await expect(page.getByText("조제/처치").first()).toBeVisible();
  await fulfillmentQueueRead;
  await page.waitForLoadState("networkidle");
  const fulfillmentQueueItem = page.getByTestId(
    "order-queue-item-live-fulfillment-fulfill-order-coco-fluid",
  );
  await expect(fulfillmentQueueItem).toContainText(/이수지 (요청|재요청)/);
  await expect(fulfillmentQueueItem).not.toContainText("담당 수의사 요청");
  await fulfillmentQueueItem.click();
  await expect(
    page.getByRole("heading", { name: /조제 지시서|처치 지시서/ }),
  ).toBeVisible();

  const instructionStatus = page.getByTestId("instruction-status-label");
  const claimButton = page.getByRole("button", { name: "담당하기" }).first();
  if (
    (await instructionStatus.getByText(/대기중|재요청/).isVisible()) &&
    (await claimButton.isVisible()) &&
    (await claimButton.isEnabled())
  ) {
    const [fulfillmentStatusPatch] = await Promise.all([
      page
        .waitForResponse(
          (response) =>
            response.request().method() === "PATCH" &&
            response
              .url()
              .includes("/api/workspaces/clair-demo/fulfillment/work-items/") &&
            response.request().postData()?.includes('"in_progress"') === true,
          { timeout: 5000 },
        )
        .catch(() => null),
      claimButton.click(),
    ]);
    if (fulfillmentStatusPatch) expect(fulfillmentStatusPatch.ok()).toBe(true);
  }
  await expect(
    page.getByRole("button", { name: /조제중|처치중|재요청/ }).first(),
  ).toBeVisible();
});

test("Cheongdam dispensing renders standalone live fulfillment rows without fixture overlay", async ({
  page,
}) => {
  await grantCheongdamWorkspaceAccess(page);

  const liveWorkItem = {
    assignedToUserId: null,
    createdAt: "2026-06-14T01:30:00.000Z",
    encounterId: "encounter-cheongdam-live-001",
    id: "work-cheongdam-dispensing-001",
    orderId: "order-cheongdam-dispensing-001",
    patientId: "patient-cheongdam-live-001",
    queueType: "dispensing",
    requestCycle: 1,
    requestedByUserId: "user-vet",
    rowRevision: 1,
    sourceSnapshot: {
      guardianName: "최보호",
      instruction: "식후 1일 2회",
      inHospitalOrderName: "항생제 5일분",
      patientName: "루나",
      requestingVetName: "김민준",
    },
    status: "requested",
    updatedAt: "2026-06-14T01:30:00.000Z",
    workspaceId: PREPARED_EMPTY_CLINIC_WORKSPACE_ID,
  };
  let liveStatus: FulfillmentWorkItemStatus = "requested";
  let liveAssigneeUserId: string | null = null;
  let liveRevision = 1;
  const patchBodies: Array<{
    action?: string;
    expectedRevision?: number;
    reason?: string;
  }> = [];

  await page.route(
    `**/api/workspaces/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/fulfillment/work-items?*`,
    async (route) => {
      const url = new URL(route.request().url());
      const queueType = url.searchParams.get("queueType");

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          status: 200,
          enforcedBy: "fulfillment-work-item-persistence",
          workItems:
            queueType === "dispensing"
              ? [
                  {
                    ...liveWorkItem,
                    assignedToUserId: liveAssigneeUserId,
                    rowRevision: liveRevision,
                    status: liveStatus,
                  },
                ]
              : [],
        }),
      });
    },
  );

  const lifecycleActions: string[] = [];
  await page.route(
    `**/api/workspaces/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/fulfillment/work-items/${liveWorkItem.id}`,
    async (route) => {
      const body = JSON.parse(route.request().postData() ?? "{}") as {
        action?: string;
        expectedRevision?: number;
        reason?: string;
      };
      patchBodies.push(body);
      if (body.action) lifecycleActions.push(body.action);
      if (body.action === "claim") liveAssigneeUserId = "user-tech";
      if (body.action === "unassign") liveAssigneeUserId = null;
      if (body.action === "start") liveStatus = "in_progress";
      liveRevision += 1;

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          status: 200,
          enforcedBy: "fulfillment-work-item-persistence",
          workItems: [
            {
              ...liveWorkItem,
              assignedToUserId: liveAssigneeUserId,
              rowRevision: liveRevision,
              status: liveStatus,
            },
          ],
        }),
      });
    },
  );
  await page.route(
    `**/api/workspaces/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/fulfillment/work-items/${liveWorkItem.id}/history?*`,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          status: 200,
          enforcedBy: "fulfillment-work-item-history-persistence",
          history: {
            workspaceId: PREPARED_EMPTY_CLINIC_WORKSPACE_ID,
            workItemId: liveWorkItem.id,
            orderId: liveWorkItem.orderId,
            queueType: "dispensing",
            hasMore: false,
            nextCursor: null,
            events: [
              {
                id: "history-cheongdam-created",
                workItemId: liveWorkItem.id,
                orderId: liveWorkItem.orderId,
                previousStatus: null,
                nextStatus: "requested",
                actorUserId: "user-vet",
                reason: null,
                createdAt: "2026-06-14T01:30:00.000Z",
                source: "work_item_created",
              },
              {
                id: "history-cheongdam-started",
                workItemId: liveWorkItem.id,
                orderId: liveWorkItem.orderId,
                previousStatus: "accepted",
                nextStatus: "in_progress",
                actorUserId: "user-tech",
                reason: "조제 시작 확인",
                createdAt: "2026-06-14T01:35:00.000Z",
                source: "order_event",
              },
            ],
          },
        }),
      });
    },
  );

  await page.goto(
    `/w/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/dispensing?modulePanel=open`,
  );
  // This case verifies per-order cards; patient view places identity in the group header.
  await page.getByRole("button", { name: "오더별 보기", exact: true }).click();
  await expect(page.getByTestId("patient-queue-view-toggle")).toHaveAttribute("aria-pressed", "false");

  const liveQueueItem = page.getByTestId(
    `order-queue-item-live-fulfillment-${liveWorkItem.id}`,
  );
  await expect(liveQueueItem).toContainText("루나");
  await expect(liveQueueItem).toContainText("항생제 5일분");
  await expect(page.locator("aside").first().getByText("코코")).toHaveCount(0);

  await liveQueueItem.click();
  await expect(
    page.locator("[data-slot='instruction-header-order-info']"),
  ).toContainText("2026.06.14 10:30");
  await page
    .getByRole("button", { name: "조제 이력 패널 열기" })
    .click();
  const historyAside = page.locator("#dispensing-content-aside");
  await expect(historyAside).toContainText("조제/처치 이력");
  await expect(historyAside).toContainText("항생제 5일분");
  await expect(historyAside).not.toContainText("오더명 없음");
  await expect(historyAside).toContainText("요청");
  await expect(historyAside).not.toContainText("조제 시작 확인");
  await expect(historyAside).not.toContainText("user-tech");
  await expect(page.getByRole("dialog", { name: "조제/처치 이력", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "수행기록·이력", exact: true }).click();
  const historyDialog = page.getByRole("dialog", { name: "실제 수행기록", exact: true });
  await expect(historyDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(historyDialog).toBeHidden();
  await page.getByRole("button", { name: "담당하기" }).first().click();
  await expect.poll(() => lifecycleActions).toEqual(["claim"]);
  await page
    .getByRole("button", { name: "조제 상태 액션 열기" })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "담당 취소" }).click();
  await expect.poll(() => lifecycleActions).toEqual(["claim", "unassign"]);
  await page.getByRole("button", { name: "담당하기" }).first().click();
  await expect.poll(() => lifecycleActions).toEqual(["claim", "unassign", "claim"]);
  await page.getByRole("button", { name: "조제 시작" }).click();
  await expect.poll(() => lifecycleActions).toEqual([
    "claim",
    "unassign",
    "claim",
    "start",
  ]);
  expect(patchBodies[0]).toMatchObject({ action: "claim", expectedRevision: 1 });
  expect(patchBodies[1]).toMatchObject({ action: "unassign", expectedRevision: 2 });
  await expect(page.getByTestId("instruction-status-label")).toContainText(
    "진행중",
  );
});

test("dispensing treatment workspace refreshes server-backed status after persisted mutation", async ({
  page,
}) => {
  let dispensingStatus: FulfillmentWorkItemStatus = "requested";
  let dispensingAssigneeUserId: string | null = null;
  let dispensingRevision = 1;
  const lifecycleActions: string[] = [];
  let dispensingReads = 0;
  let treatmentReads = 0;

  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=dispensing(?:&.*)?$`,
    ),
    async (route) => {
      dispensingReads += 1;
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: [
            {
              ...createFulfillmentWorkItem({
              id: "den456-dispensing",
              orderDisplayName: "DEN-456 항구토제 조제",
              orderId: "order-den456-dispensing",
              queueType: "dispensing",
              status: dispensingStatus,
              }),
              assignedToUserId: dispensingAssigneeUserId,
              rowRevision: dispensingRevision,
            },
          ],
        },
      });
    },
  );
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=treatment(?:&.*)?$`,
    ),
    async (route) => {
      treatmentReads += 1;
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: [
            createFulfillmentWorkItem({
              id: "den456-treatment",
              orderDisplayName: "DEN-456 수액 처치",
              orderId: "order-den456-treatment",
              queueType: "treatment",
              status: "in_progress",
            }),
          ],
        },
      });
    },
  );
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/den456-dispensing$`,
    ),
    async (route) => {
      const body = JSON.parse(route.request().postData() ?? "{}") as {
        action?: string;
      };
      if (body.action) lifecycleActions.push(body.action);
      if (body.action === "claim") dispensingAssigneeUserId = "user-tech";
      if (body.action === "start") dispensingStatus = "in_progress";
      dispensingRevision += 1;
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: [{
            ...createFulfillmentWorkItem({
              id: "den456-dispensing",
              orderDisplayName: "DEN-456 항구토제 조제",
              orderId: "order-den456-dispensing",
              queueType: "dispensing",
              status: dispensingStatus,
            }),
            assignedToUserId: dispensingAssigneeUserId,
            rowRevision: dispensingRevision,
          }],
        },
      });
    },
  );

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await expect
    .poll(() => dispensingReads, { message: "dispensing queue should be read" })
    .toBeGreaterThan(0);
  await expect
    .poll(() => treatmentReads, { message: "treatment queue should be read" })
    .toBeGreaterThan(0);

  await page
    .getByTestId("order-queue-item-live-fulfillment-den456-dispensing")
    .click();
  const orderRow = page.getByTestId(
    "order-row-section-0-live-order-row-den456-dispensing",
  );
  await expect(orderRow).toContainText("DEN-456 항구토제 조제");

  await page.getByRole("button", { name: "담당하기" }).first().click();
  await expect
    .poll(() => lifecycleActions.join(","), {
      message: "requested item should be claimed before starting",
    })
    .toBe("claim");
  await page.getByRole("button", { name: "조제 시작" }).click();
  await expect.poll(() => lifecycleActions.join(",")).toBe("claim,start");
  await expect
    .poll(() => dispensingReads, {
      message: "successful status mutation should refresh the dispensing queue",
    })
    .toBeGreaterThan(1);
  await expect(
    page.getByRole("button", { name: /조제 중|처치 중/ }).first(),
  ).toBeVisible();
});

test("dispensing queue reconciles server totals with visible type-filter counts", async ({
  page,
}) => {
  await grantCheongdamWorkspaceAccess(page);
  const targetWorkspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const queueItems = {
    dispensing: Array.from({ length: 3 }, (_, index) => ({
      ...createFulfillmentWorkItem({
        id: `reconcile-dispensing-${index + 1}`,
        orderDisplayName: `정합성 조제 ${index + 1}`,
        orderId: `order-reconcile-dispensing-${index + 1}`,
        queueType: "dispensing",
        status: index === 2 ? "in_progress" : "requested",
      }),
      workspaceId: targetWorkspaceId,
    })),
    treatment: Array.from({ length: 2 }, (_, index) => ({
      ...createFulfillmentWorkItem({
        id: `reconcile-treatment-${index + 1}`,
        orderDisplayName: `정합성 처치 ${index + 1}`,
        orderId: `order-reconcile-treatment-${index + 1}`,
        queueType: "treatment",
        status: index === 1 ? "completed" : "requested",
      }),
      workspaceId: targetWorkspaceId,
    })),
  };

  await page.route(
    new RegExp(
      `/api/workspaces/${targetWorkspaceId}/fulfillment/work-items\\?queueType=(dispensing|treatment)(?:&.*)?$`,
    ),
    async (route) => {
      const queueType = new URL(route.request().url()).searchParams.get(
        "queueType",
      ) as "dispensing" | "treatment";
      const workItems = queueItems[queueType];
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          summary: {
            totalCount: workItems.length,
            statusCounts: {},
          },
          workItems,
        },
      });
    },
  );

  await page.route(`**/api/workspaces/${targetWorkspaceId}/fulfillment/work-items/*/instruction`, route => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2);
    const workItem = [...queueItems.dispensing, ...queueItems.treatment].find(item => item.id === id);
    if (!workItem) return route.fulfill({ status: 404, json: { ok: false } });
    return route.fulfill({ json: { ok: true, document: { ...structuredClone(syntheticInstruction),
      rootOrderId: workItem.orderId, rootTaskId: workItem.id, isSet: false, queueType: workItem.queueType,
      name: workItem.sourceSnapshot.orderDisplayName,
      items: [{ ...syntheticInstruction.items[0], id: workItem.id, orderId: workItem.orderId,
        taskId: workItem.id, name: workItem.sourceSnapshot.orderDisplayName, status: workItem.status }],
    } } });
  });
  await page.route(`**/api/workspaces/${targetWorkspaceId}/fulfillment/work-items/*/assignees`, route => route.fulfill({ json: { ok: true, assignees: [] } }));

  await page.goto(`/w/${targetWorkspaceId}/dispensing?modulePanel=open`);

  const typeFilter = page.getByRole("group", { name: "오더 유형 필터" });
  await expect(
    typeFilter.getByRole("button", { name: /전체\s*5/ }),
  ).toBeVisible();
  await expect(
    typeFilter.getByRole("button", { name: /조제\s*3/ }),
  ).toBeVisible();
  await expect(
    typeFilter.getByRole("button", { name: /처치\s*2/ }),
  ).toBeVisible();

  const queueRows = page.locator(
    '[data-testid^="order-queue-item-live-fulfillment-"]',
  );
  await expect(queueRows).toHaveCount(5);
  await typeFilter.getByRole("button", { name: /조제\s*3/ }).click();
  await expect(queueRows).toHaveCount(3);
  await page
    .getByTestId("order-queue-item-live-fulfillment-reconcile-dispensing-1")
    .click();
  await expect(
    page.getByTestId("fulfillment-prework").getByRole("rowheader", { name: "정합성 조제 1", exact: true }),
  ).toBeVisible();

  await typeFilter.getByRole("button", { name: /처치\s*2/ }).click();
  await expect(queueRows).toHaveCount(2);
  await expect(
    page.getByTestId("order-queue-item-live-fulfillment-reconcile-treatment-1"),
  ).toBeVisible();
  await expect(
    page.getByTestId("order-queue-item-live-fulfillment-reconcile-treatment-2"),
  ).toBeVisible();
});

test("dispensing order table shows prescription details without guessed execution fields", async ({
  page,
}) => {
  const dispensingLineage = {
    schemaVersion: 1,
    sourceDispensingProfileId: "01740000-0000-4000-8000-000000000001",
    sourceDispensingProfileRevision: 3,
    sourceMedicationProductId: "01730000-0000-4000-8000-000000000001",
    sourceMedicationProductRevision: 2,
    sourceClinicalReviewId: "01750000-0000-4000-8000-000000000001",
    sourceEvidenceFingerprint: "a".repeat(64),
    clinicalUseAllowed: true,
    dispensingProfileSnapshot: {
      koreanDraftName: "검토 완료 약품",
      englishProductName: "Reviewed Medicine",
      dosageForm: "Tablet",
      routes: ["oral"],
      strengthSnapshot: [
        {
          numeratorValue: 25,
          numeratorUnit: "mg",
          denominatorValue: null,
          denominatorUnit: null,
        },
      ],
      targetSpecies: ["dog", "cat"],
    },
    dispensingProfileSnapshotSha256: "b".repeat(64),
  };

  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=dispensing(?:&.*)?$`,
    ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: [
            createFulfillmentWorkItem({
              detailInputs: {
                dose: 0.5,
                doseUnit: "ml",
                frequency: "bid",
                durationDays: 7,
                totalQuantity: 7,
                totalQuantityUnit: "ml",
                medicationInstruction: "after_meal",
                storageMethod: "refrigerated_light_protected",
                guardianNote:
                  "식후에 1회 0.5mL씩 하루 2회, 7일간 투여하세요.",
              },
              dispensingLineage,
              id: "pr017-reviewed-dispensing",
              orderDisplayName: "PR-017 검토 약품 조제",
              orderId: "order-pr017-reviewed-dispensing",
              patientId: "patient-pr017-reviewed",
              queueType: "dispensing",
              quantity: 2,
              salesUnit: "per_each",
              taskAttemptNo: 3,
              taskId: "task-pr017-reviewed-dispensing",
              taskStatus: "partial_complete",
            }),
          ],
        },
      });
    },
  );
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=treatment(?:&.*)?$`,
    ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        json: { ok: true, workItems: [] },
      });
    },
  );

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page
    .getByTestId("order-queue-item-live-fulfillment-pr017-reviewed-dispensing")
    .click();

  const prescriptionRow = page.getByTestId(
    "order-row-section-0-live-order-row-pr017-reviewed-dispensing",
  );
  await expect(prescriptionRow).toContainText("Tablet");
  await expect(prescriptionRow).toContainText("0.5 ml");
  await expect(prescriptionRow).toContainText("하루 2회");
  await expect(prescriptionRow).toContainText("7");
  await expect(prescriptionRow).toContainText("식후");
  await expect(prescriptionRow).toContainText("냉장·차광");
  await expect(prescriptionRow).toContainText(
    "식후에 1회 0.5mL씩 하루 2회, 7일간 투여하세요.",
  );
  await expect(prescriptionRow).not.toContainText(/lot|expiry|BUD|로트|유효기간/i);
});

test("dispensing projects frozen set display and confirmed product-unit billing without changing prescribed total", async ({
  page,
}) => {
  const sourceSnapshot = {
    displayName: "조제 세트 리허설 제품",
    patientName: "과거 환자명",
    guardianName: "과거 보호자명",
    requestingVetName: "과거 요청자명",
    quantity: 1,
    salesUnit: "per_each",
    detailInputs: {
      dose: 2,
      doseUnit: "tablet",
      totalQuantity: 2,
      totalQuantityUnit: "tablet",
    },
    calculationOutputs: {
      actualDispenseQuantity: 3,
      actualDispenseUnit: "tablet",
      plannedPracticalTotalQuantity: 3,
      totalRequiredDispenseQuantity: 3,
    },
    dispensingAuthoritySnapshot: {
      billingUnit: "tablet",
      dispenseUnit: "tablet",
      priceBasis: "per_product_unit",
    },
  };
  const workItem = {
    workspaceId,
    id: "work-dispensing-set-confirmed-quantity",
    orderId: "order-dispensing-set-confirmed-quantity",
    encounterId: "encounter-dispensing-set-confirmed-quantity",
    patientId: "patient-dispensing-set-confirmed-quantity",
    patientName: "현재 환자명",
    guardianName: "현재 보호자명",
    requesterName: "현재 요청자명",
    requestCycle: 1,
    rowRevision: 1,
    status: "requested",
    queueType: "dispensing",
    requestedByUserId: "user-vet-current",
    createdAt: "2026-09-12T01:30:00.000Z",
    updatedAt: "2026-09-12T01:30:00.000Z",
    sourceSnapshot,
  };

  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=(dispensing|treatment)(?:&.*)?$`,
    ),
    async (route) => {
      const queueType = new URL(route.request().url()).searchParams.get(
        "queueType",
      );
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: queueType === "dispensing" ? [workItem] : [],
        },
      });
    },
  );

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page.getByRole("button", { name: "오더별 보기", exact: true }).click();
  await expect(page.getByTestId("patient-queue-view-toggle")).toHaveAttribute("aria-pressed", "false");
  const queueItem = page.getByTestId(
    `order-queue-item-live-fulfillment-${workItem.id}`,
  );
  await expect(queueItem).toContainText("조제 세트 리허설 제품");
  await expect(queueItem).toContainText("현재 환자명");
  await expect(queueItem).toContainText("현재 보호자명");
  await expect(queueItem).toContainText("현재 요청자명");
  await queueItem.click();

  const orderRow = page.getByTestId(
    `order-row-section-0-live-order-row-${workItem.id}`,
  );
  await expect(orderRow).toContainText("조제 세트 리허설 제품");
  await expect(orderRow).toContainText("tablet");
  await expect(orderRow.getByRole("cell", { name: "2", exact: true })).toBeVisible();
  await expect(orderRow.getByRole("cell", { name: "3", exact: true })).toBeVisible();
  await expect(orderRow).not.toContainText("per_each");
  expect(sourceSnapshot).toMatchObject({
    quantity: 1,
    salesUnit: "per_each",
    detailInputs: { totalQuantity: 2 },
  });
});

test("dispensing treatment workspace surfaces fulfillment read permission denial", async ({
  page,
}) => {
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=(dispensing|treatment)(?:&.*)?$`,
    ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        status: 403,
        json: {
          denialReason: "permission_missing",
          ok: false,
        },
      });
    },
  );

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);

  await expect(page.getByTestId("dispensing-fulfillment-state")).toContainText(
    "권한",
  );
  await expect(
    page.getByRole("heading", {
      name: "조제/처치 대기열에서 항목을 선택해 주세요",
    }),
  ).toHaveCount(0);
});

test("dispensing treatment workspace keeps local state unchanged when fulfillment mutation fails", async ({
  page,
}) => {
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=dispensing(?:&.*)?$`,
    ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: [
            createFulfillmentWorkItem({
              id: "den456-mutation-denied",
              orderDisplayName: "DEN-456 저장 실패 검증",
              orderId: "order-den456-denied",
              queueType: "dispensing",
              status: "requested",
            }),
          ],
        },
      });
    },
  );
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items\\?queueType=treatment(?:&.*)?$`,
    ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        json: {
          ok: true,
          workItems: [],
        },
      });
    },
  );
  await page.route(
    new RegExp(
      `/api/workspaces/${workspaceId}/fulfillment/work-items/den456-mutation-denied$`,
    ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        status: 403,
        json: {
          denialReason: "permission_missing",
          ok: false,
        },
      });
    },
  );

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page
    .getByTestId("order-queue-item-live-fulfillment-den456-mutation-denied")
    .click();
  const orderRow = page.getByTestId(
    "order-row-section-0-live-order-row-den456-mutation-denied",
  );
  await expect(orderRow).toContainText("DEN-456 저장 실패 검증");

  await page.getByRole("button", { name: "담당하기" }).first().click();

  await expect(
    page.getByTestId("dispensing-fulfillment-mutation-state"),
  ).toContainText("저장하지 못했습니다");
  await expect(orderRow).toContainText("DEN-456 저장 실패 검증");
  await expect(
    page.getByRole("button", { name: "담당하기" }).first(),
  ).toBeVisible();
});

test("dispensing context opens the selected live profile and vital editor", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const patientId = "97090000-0000-4000-8000-000000000011";
  const guardianId = "97090000-0000-4000-8000-000000000012";
  const encounterId = "97090000-0000-4000-8000-000000000013";
  const workItemId = "97090000-0000-4000-8000-000000000014";
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({ json: { ok: true, workItems: queueType === "dispensing" ? [{
      id: workItemId, workspaceId, patientId, encounterId, orderId: workItemId,
      queueType: "dispensing", requestCycle: 1, rowRevision: 1, status: "in_progress",
      createdAt: "2026-09-07T01:30:00.000Z", updatedAt: "2026-09-07T01:30:00.000Z",
      sourceSnapshot: { patientName: "루나", guardianName: "최보호", orderDisplayName: "항생제 5일분", requestingVetName: "김민준" },
    }] : [] } });
  });
  await page.route(`**/api/workspaces/${workspaceId}/customer/patient/${patientId}/profile-overview`, async (route) => {
    await route.fulfill({ json: { ok: true, overview: {
      subjectId: patientId, subjectType: "patient",
      profile: { id: patientId, name: "루나", patientNo: "P-LUNA", status: "active" },
      relationships: { guardians: [{ id: guardianId, name: "최보호", isPrimary: true }] },
      access: { information: { allowed: true, requiredPermission: "patient:view" } },
    } } });
  });
  let vital: PatientVitalMeasurement | null = null;
  await page.route(`**/api/workspaces/${workspaceId}/vital-settings`, (route) =>
    route.fulfill({ json: createDefaultWorkspaceVitalSettingsSnapshot(false) }),
  );
  await page.route(`**/api/workspaces/${workspaceId}/patient-vitals/latest?*`, async (route) => {
    expect(new URL(route.request().url()).searchParams.get("encounterId")).toBe(encounterId);
    await route.fulfill({ json: { ok: true, status: 200, canWriteVitals: true, vital } });
  });
  const writes: Array<{ encounterId: string; measurementId: string; measuredAt: string; vitals: Record<string, unknown> }> = [];
  await page.route((url) => url.pathname === `/api/workspaces/${workspaceId}/patient-vitals/history`, async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      expect(new URL(request.url()).searchParams.get("encounterId")).toBe(encounterId);
      return route.fulfill({ json: { ok: true, measurements: vital ? [vital] : [], nextCursor: null,
        canWriteVitals: true, patient: { species: "dog" } } });
    }
    expect(request.method()).toBe("POST");
    const body = request.postDataJSON() as (typeof writes)[number];
    expect(body.encounterId).toBe(encounterId);
    writes.push(body);
    vital = {
      id: "97090000-0000-4000-8000-000000000015",
      patientId, encounterId: body.encounterId,
      measuredAt: body.measuredAt,
      ...Object.fromEntries(Object.entries(body.vitals).filter(([, value]) => value !== null)),
    };
    await route.fulfill({ json: { ok: true, vital } });
  });

  await page.goto(`/w/${workspaceId}/dispensing?date=2026-09-07&modulePanel=open&aside=closed&right=closed`);
  await page.getByTestId(`order-queue-item-live-fulfillment-${workItemId}`).click();
  await expect(page.getByRole("button", { name: "루나 환자 프로필 열기" })).toBeVisible();
  await page.getByRole("button", { name: "루나 환자 프로필 열기" }).click();
  await expect(page.getByTestId("profile-side-panel")).toHaveAttribute("data-profile-kind", "patient");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "최보호 보호자 프로필 열기" })).toBeVisible();
  await page.locator("[data-slot='patient-context-vitals']").hover();
  await page.getByRole("button", { name: "오늘 바이탈 입력" }).click();
  const dialog = page.getByRole("dialog", { name: "바이탈 이력", exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "바이탈", exact: true }).click();
  await dialog.getByLabel("체중").fill("4.2");
  expect(writes).toHaveLength(0);
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  await expect(page.locator("[data-slot='patient-context-vitals']")).toContainText("4.20 kg");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "바이탈 이력 닫기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ encounterId, measurementId: expect.stringMatching(/^[0-9a-f-]{36}$/), vitals: { weightKg: 4.2 } });
});

for (const queueType of ["dispensing", "treatment"] as const) {
  test(`${queueType} returns the selected order to waiting after unassign and opens it on reclaim`, async ({ page }, testInfo) => {
    await grantCheongdamWorkspaceAccess(page);
    const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
    const id = "97090000-0000-4000-8000-000000000991";
    const siblingId = "97090000-0000-4000-8000-000000000993";
    const encounterId = "97090000-0000-4000-8000-000000000992";
    const patientId = "97090000-0000-4000-8000-000000000994";
    const orderName = "합성 담당 취소 검증";
    let assignedToUserId: string | null = null;
    let status: InstructionDocument["items"][number]["status"] = "requested";
    let rowRevision = 1;
    const commands: Array<{ action: string; startWork?: boolean; commandId: string }> = [];
    let rejectUnassign = queueType === "dispensing";
    await page.route("**/fulfillment/instruction-review?*", route => {
      const taskIds = new URL(route.request().url()).searchParams.get("taskIds")?.split(",") ?? [];
      return route.fulfill({ json: { ok: true, reviews: taskIds.map(taskId => ({
        taskId, requiresAcknowledgement: false, previous: null, snapshots: [], current: null,
      })) } });
    });
    await page.route(`**/api/workspaces/${workspaceId}/customer/patient/${patientId}/profile-overview`, route =>
      route.fulfill({ json: { ok: true, overview: {
        subjectId: patientId, subjectType: "patient",
        profile: { id: patientId, name: "합성 환자", breed: "말티즈", species: "dog", sex: "female", neutered: true },
        relationships: { guardians: [] }, access: { information: { allowed: true, requiredPermission: "patient:view" } },
      } } }));
    await page.route(`**/api/workspaces/${workspaceId}/vital-settings`, route => route.fulfill({ json: createDefaultWorkspaceVitalSettingsSnapshot(false) }));
    await page.route(`**/api/workspaces/${workspaceId}/patient-vitals/history?*`, route => route.fulfill({ json: { ok: true, measurements: [] } }));
    const workItem = () => ({ id, workspaceId, encounterId, patientId, orderId: id, queueType, status,
      requesterName: "합성 요청자",
      requestCycle: 1, rowRevision, assignedToUserId,
      assignedToDisplayName: assignedToUserId ? "합성 담당" : null, canManage: true,
      createdAt: "2026-09-07T01:30:00.000Z", updatedAt: rowRevision > 1 ? "2026-09-07T03:45:00.000Z" : "2026-09-07T02:45:00.000Z",
      sourceSnapshot: { orderDisplayName: orderName, patientName: "합성 환자" },
    });
    await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, route => {
      const type = new URL(route.request().url()).searchParams.get("queueType");
      return route.fulfill({ json: { ok: true, workItems: type === queueType ? [workItem(), {
        ...workItem(), id: siblingId, orderId: siblingId, status: "paused", assignedToUserId: "another-assignee",
        assignedToDisplayName: "다른 담당자", sourceSnapshot: { orderDisplayName: "같은 환자의 다른 오더", patientName: "합성 환자" },
      }] : [] } });
    });
    await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/assignees`, route => route.fulfill({ json: { ok: true, assignees: [] } }));
    await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/instruction`, route => {
      if (route.request().method() === "PATCH") {
        const { action, startWork, commandId } = route.request().postDataJSON();
        commands.push({ action, startWork, commandId });
        if (action === "unassign") {
          if (rejectUnassign) {
            rejectUnassign = false;
            return route.fulfill({ status: 503, json: { ok: false } });
          }
          assignedToUserId = null;
          status = "paused";
        } else if (action === "claim" && startWork === true) {
          assignedToUserId = "playwright-default-session";
          status = "in_progress";
        } else {
          return route.fulfill({ status: 409, json: { ok: false, error: "invalid_transition" } });
        }
        rowRevision++;
      }
      return route.fulfill({ json: { ok: true, document: { ...structuredClone(syntheticInstruction), rootTaskId: id, rootOrderId: id,
        name: orderName, encounterNo: "SYNTHETIC-001", isSet: false, queueType,
        mainAssigneeId: assignedToUserId, mainAssigneeName: assignedToUserId ? "합성 담당" : null,
        canClaim: !assignedToUserId, canStart: false, canUnassign: !!assignedToUserId, canCompleteAll: false, canEditInstruction: false,
        revision: String(rowRevision), items: [{ ...syntheticInstruction.items[0], id, orderId: id, taskId: id, name: orderName, status,
          assigneeId: assignedToUserId, assigneeName: assignedToUserId ? "합성 담당" : null, canComplete: false, canReopen: false }] } } });
    });
    await page.goto(`/w/${workspaceId}/dispensing?date=2026-09-07&encounterId=${encounterId}&workItemId=${id}&queueItemId=live-fulfillment-${id}&modulePanel=open&aside=closed`);
    const cardId = `order-queue-item-live-fulfillment-${id}`;
    const waiting = page.getByTestId("order-queue-status-waiting");
    const inProgress = page.getByTestId("order-queue-status-inProgress");
    const prework = page.getByTestId("fulfillment-prework");
    const label = queueType === "treatment" ? "처치" : "조제";
    const heading = page.getByRole("heading", { name: `${label} 지시서`, exact: true });
    const claim = async () => {
      await prework.getByRole("button", { name: "담당하기", exact: true }).click();
      await page.getByRole("dialog", { name: "이 업무를 담당하시겠습니까?" }).getByRole("button", { name: "담당하기", exact: true }).click();
      await expect(heading).toBeVisible();
      await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
      await expect(inProgress.getByTestId(cardId)).toBeVisible();
    };

    await page.getByRole("button", { name: "오더별 보기", exact: true }).click();
    await expect(waiting.getByTestId(cardId)).toContainText("10:30");
    await claim();
    const unassign = async () => {
      await page.getByRole("button", { name: "업무 상태 변경" }).click();
      await page.getByRole("menuitem", { name: "담당 취소", exact: true }).click();
    };
    await unassign();
    if (queueType === "dispensing") {
      await expect(page.getByRole("alert").filter({ hasText: "변경을 저장하지 못했습니다." })).toBeVisible();
      await expect(heading).toBeVisible();
      await expect(inProgress.getByTestId(cardId)).toBeVisible();
      await unassign();
    }
    for (const reload of [false, true]) {
      if (reload) await page.reload();
      await expect(prework).toBeVisible();
      await expect(prework.getByText(orderName, { exact: true }).first()).toBeVisible();
      await expect(heading).toHaveCount(0);
      await expect(waiting.getByTestId(cardId)).toContainText("10:30");
      await expect(waiting.getByTestId(cardId)).not.toContainText("12:45");
      await expect(waiting.getByTestId(cardId)).toHaveAttribute("data-selected", "true");
      await expect(inProgress.getByTestId(cardId)).toHaveCount(0);
      await expect(inProgress.getByTestId(`order-queue-item-live-fulfillment-${siblingId}`)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`[?&]workItemId=${id}(&|$)`));
    }
    await expect(prework.locator("header")).toContainText("합성 환자");
    await page.screenshot({ path: testInfo.outputPath("waiting-after-unassign.png") });
    await page.getByRole("button", { name: "환자별 보기", exact: true }).click();
    await expect(page.getByTestId(cardId).getByText("대기중", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "오더별 보기", exact: true }).click();
    await claim();
    await expect(page.getByRole("button", { name: "재개", exact: true })).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    if (queueType === "dispensing") expect(commands[1].commandId).toBe(commands[2].commandId);
    expect(commands.map(({ action, startWork }) => ({ action, startWork }))).toEqual([
      { action: "claim", startWork: true },
      { action: "unassign", startWork: undefined },
      ...(queueType === "dispensing" ? [{ action: "unassign", startWork: undefined }] : []),
      { action: "claim", startWork: true },
    ]);
  });
}

async function openInstructionExecutionHistory(page: Page) {
  await page.getByRole("button", { name: "합성 지시서 더 보기", exact: true }).click();
  await page.getByRole("menuitem", { name: "수행기록", exact: true }).click();
  await page.getByRole("dialog", { name: "수행기록", exact: true }).getByRole("button", { name: "합성 작업", exact: true }).click();
}

async function installExecutionInstruction(page: Page, workspaceId: string, id: string, getContext: () => ExecutionContext) {
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/assignees`, route => route.fulfill({ json: { ok: true, assignees: [] } }));
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/instruction`, route => {
    const context = getContext();
    const document: InstructionDocument = { ...structuredClone(syntheticInstruction), rootOrderId: id, rootTaskId: id,
      name: "합성 지시서", isSet: false, queueType: context.clinicalOrderType === "treatment" ? "treatment" : "dispensing",
      revision: String(context.workItemRevision), finalized: context.status === "completed", canEditInstruction: false,
      canCompleteAll: context.status !== "completed", instruction: "합성 테스트", changes: [], items: [{ ...structuredClone(syntheticInstruction.items[0]),
        id, orderId: id, taskId: id, name: "합성 작업", status: context.status === "completed" ? "completed" : "in_progress",
        plan: context.planSnapshot, sourceSnapshot: {}, resultRequired: false, hasResult: context.results.length > 0,
        canComplete: context.status !== "completed", canReopen: context.status === "completed" }] };
    return route.fulfill({ json: { ok: true, document } });
  });
}

test("the assignee opening dispensing work cancelled from the chart is told once, with the reason", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const id = "97140000-0000-4000-8000-000000000011";
  const workItem = {
    workspaceId,
    id,
    orderId: id,
    encounterId: "97140000-0000-4000-8000-000000000001",
    requestCycle: 1,
    rowRevision: 4,
    status: "cancelled",
    cancelledAt: "2026-09-12T00:30:00.000Z",
    reason: "처방 변경으로 조제 취소",
    queueType: "dispensing",
    assignedToUserId: "97140000-0000-4000-8000-000000000003",
    assignedToDisplayName: "합성 담당자",
    canManage: true,
    requestedByUserId: "97140000-0000-4000-8000-000000000002",
    patientName: "합성 취소 환자",
    guardianName: "합성 보호자",
    requesterName: "합성 요청 수의사",
    createdAt: "2026-09-12T00:01:00.000Z",
    updatedAt: "2026-09-12T00:30:00.000Z",
    sourceSnapshot: { orderDisplayName: "합성 취소 조제", instruction: "합성 취소 조제 수행" },
  };
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({ json: { ok: true, workItems: queueType === "dispensing" ? [workItem] : [] } });
  });

  await page.goto(`/w/${workspaceId}/dispensing?modulePanel=open`);
  await page.getByTestId(`order-queue-item-live-fulfillment-${id}`).click();

  const notice = page.getByRole("dialog", { name: "조제 오더 취소 안내" });
  await expect(notice).toContainText("합성 취소 조제");
  await expect(notice).toContainText("처방 변경으로 조제 취소");
  await notice.getByRole("button", { name: "확인" }).click();
  await expect(notice).toBeHidden();

  await page.reload();
  await page.getByTestId(`order-queue-item-live-fulfillment-${id}`).click();
  await expect(page.getByText("합성 취소 조제", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog", { name: "조제 오더 취소 안내" })).toHaveCount(0);
});
