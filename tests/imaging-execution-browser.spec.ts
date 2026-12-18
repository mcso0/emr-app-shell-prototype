import { expect, test, type Page } from "@playwright/test";
import { SESSION_WORKSPACES_STORAGE_KEY } from "../src/features/auth/workspace-session";
import { PREPARED_EMPTY_CLINIC_WORKSPACE_ID } from "../src/lib/emr-domain/demo-workspaces";
import type { ExecutionContext, ExecutionResultVersion } from "../src/features/fulfillment/execution-result-contract";

async function grantWorkspace(page: Page) {
  await page.addInitScript(([key, workspaceId]) => {
    const timestamp = "2026-06-14T00:00:00.000Z";
    window.localStorage.setItem(key, JSON.stringify({ currentWorkspaceId: workspaceId,
      workspaces: [{ id: workspaceId, displayName: "합성 영상 검증 병원", representativeName: "합성 관리자",
        contactEmail: "owner@imaging.test", contactPhone: null, subscriptionStatus: "trialing",
        createdBySessionId: "playwright-default-session", createdAt: timestamp }],
      memberships: [{ id: "membership-imaging-test", workspaceId, userSessionId: "playwright-default-session",
        displayName: "Synthetic Admin", email: "admin@imaging.test", roles: ["hospital_admin"], status: "active",
        createdAt: timestamp, activatedAt: timestamp }], invitations: [], updatedAt: timestamp }));
  }, [SESSION_WORKSPACES_STORAGE_KEY, PREPARED_EMPTY_CLINIC_WORKSPACE_ID]);
}

test("imaging CT review starts with blank actuals and explicitly records existing review, then reloads immutable amended history", async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on("pageerror", error => runtimeErrors.push(error.message));
  await grantWorkspace(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const id = "97060000-0000-4000-8000-000000000001";
  let context: ExecutionContext = { workspaceId, workItemId: id, taskId: id, orderId: id, encounterId: id,
    attemptNo: 1, workItemRevision: 2, clinicalOrderType: "imaging", status: "in_progress", isCurrentAttempt: true,
    planSnapshot: { detailSchemaVersion: 1, detailInputs: { bodyRegion: "흉부 (제공된 합성 CT 판독 범위)", views: 1,
      contrastRequired: false, sedationRequired: false, imagingProtocol: "제공된 합성 CT 영상자료만 검토 · 신규 촬영 아님" } },
    planSha256: "c".repeat(64), resultRequired: true, canRecord: true, results: [] };
  const planned = structuredClone(context.planSnapshot);
  const bodies: Array<Record<string, unknown>> = [];
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async route => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    await route.fulfill({ json: { ok: true, workItems: queueType === "imaging" ? [{ workspaceId, id, orderId: id, encounterId: id,
      taskId: id, taskAttemptNo: 1, requestCycle: 1, rowRevision: context.workItemRevision, status: context.status,
      queueType: "imaging", assignedToUserId: id, requestedByUserId: id,
      createdAt: "2026-09-06T00:00:00.000Z", updatedAt: "2026-09-06T00:00:00.000Z",
      sourceSnapshot: { patientName: "합성 CT 환자", guardianName: "합성 보호자", orderDisplayName: "합성 기존 CT 판독",
        instruction: "제공된 합성 CT 검토 · 신규 촬영 아님", requestingVetName: "합성 수의사" } }] : [] } });
  });
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${id}/execution`, async route => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON(); bodies.push(body);
      const record: ExecutionResultVersion = { id: `97060000-0000-4000-8000-00000000000${context.results.length + 2}`,
        version: context.results.length + 1, previousResultId: context.results.at(-1)?.id ?? null, schemaVersion: 1,
        payload: body.payload, performedAt: body.performedAt, performedByUserId: id, recordedByUserId: id,
        recordedAt: new Date().toISOString(), varianceReason: body.varianceReason, amendmentReason: body.amendmentReason,
        planSha256: context.planSha256 };
      context = { ...context, status: "completed", workItemRevision: 3, results: [...context.results, record] };
    }
    await route.fulfill({ json: { ok: true, context } });
  });
  await page.goto(`/w/${workspaceId}/imaging?modulePanel=open`);
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}/imaging`));
  await expect(page).toHaveTitle(/CLAiR/i);
  // A single returned work item is selected by the module's normal entry effect.
  await expect(page.getByTestId(`imaging-queue-item-live-imaging-${id}`)).toBeVisible();
  // The header keeps only the lifecycle action; the Order detail row opens the record.
  await expect(page.getByRole("button", { name: "수행기록·이력", exact: true })).toHaveCount(0);
  // A single order has nothing to filter or sort; the more menu still offers the link.
  await expect(page.getByTestId("imaging-order-more")).toBeVisible();
  await expect(page.getByTestId("imaging-order-filter")).toHaveCount(0);
  await expect(page.getByTestId("imaging-order-sort")).toHaveCount(0);
  await page.getByRole("button", { name: /수행기록·이력$/ }).click();
  const dialog = page.getByRole("dialog", { name: "실제 수행기록" });
  for (const name of ["실제 획득·검토한 영상 뷰", "실제 촬영·판독 프로토콜", "영상 소견", "판독 결과", "실제 수행 시각"]) {
    await expect(dialog.getByLabel(name, { exact: false })).toHaveValue("");
  }
  await expect(dialog.getByLabel("영상 수행 구분", { exact: false })).toContainText("직접 선택");
  await expect(dialog.getByRole("button", { name: "수행기록 저장 및 완료" })).toBeDisabled();
  await dialog.getByRole("button", { name: "현재 시각", exact: true }).click();
  await dialog.getByLabel("영상 수행 구분", { exact: false }).click();
  await page.getByRole("option", { name: /기존.*검토/ }).click();
  await dialog.getByLabel("실제 획득·검토한 영상 뷰", { exact: false }).fill("합성 제공 흉부 CT 시리즈");
  await dialog.getByLabel("실제 촬영·판독 프로토콜", { exact: false }).fill("제공된 합성 CT만 수기로 검토");
  await dialog.getByLabel("영상 품질", { exact: false }).click();
  await page.getByRole("option", { name: "제한적 판독", exact: true }).click();
  await dialog.getByLabel("영상 소견", { exact: false }).fill("수기로 입력한 합성 관찰");
  await dialog.getByLabel("판독 결과", { exact: false }).fill("합성 제한적 판독 · 신규 촬영 없음");
  await dialog.getByRole("button", { name: "수행기록 저장 및 완료" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toMatchObject({ expectedResultVersion: 0, payload: { acquisitionDisposition: "reviewed_existing",
    acquiredViews: ["합성 제공 흉부 CT 시리즈"], quality: "limited", interpretation: "합성 제한적 판독 · 신규 촬영 없음" } });
  await expect(dialog.getByText("버전 1", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: /수행기록·이력$/ }).click();
  await dialog.getByRole("button", { name: "기록 정정", exact: true }).click();
  await dialog.getByLabel("판독 결과", { exact: false }).fill("합성 정정 판독 · 신규 촬영 없음");
  await expect(dialog.getByRole("button", { name: "정정 저장", exact: true })).toBeDisabled();
  await dialog.getByLabel("정정 사유", { exact: false }).fill("합성 전사 오류 정정");
  await dialog.getByRole("button", { name: "정정 저장", exact: true }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1]).toMatchObject({ expectedResultVersion: 1, payload: { acquisitionDisposition: "reviewed_existing" }, amendmentReason: "합성 전사 오류 정정" });
  await expect(dialog.getByText("버전 2", { exact: false })).toBeVisible();
  expect(context.results[0].payload.interpretation).toBe("합성 제한적 판독 · 신규 촬영 없음");
  expect(context.planSnapshot).toEqual(planned);
  expect(runtimeErrors).toEqual([]);
  await page.screenshot({ path: "/tmp/wp06-imaging-review-amended.png", fullPage: false });
});

test("an imaging order set is one queue card, lists every order and records them one after another", async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on("pageerror", error => runtimeErrors.push(error.message));
  await grantWorkspace(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const setOrderId = "97121000-0000-4000-8000-000000000009";
  const encounterId = "97121000-0000-4000-8000-000000000008";
  const ids = [1, 2, 3].map(index => `97121000-0000-4000-8000-00000000000${index}`);
  const names = ["합성 흉부 방사선", "합성 복부 방사선", "합성 복부 초음파"];
  const contexts = new Map<string, ExecutionContext>(ids.map(id => [id, { workspaceId, workItemId: id, taskId: id, orderId: id, encounterId,
    attemptNo: 1, workItemRevision: 2, clinicalOrderType: "imaging", status: "in_progress", isCurrentAttempt: true,
    planSnapshot: { detailSchemaVersion: 1, detailInputs: { bodyRegion: "합성 부위", views: 1, contrastRequired: false, sedationRequired: false } },
    planSha256: "d".repeat(64), resultRequired: true, canRecord: true, results: [] }]));
  const posted: string[] = [];
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async route => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    // The queue read returns the orders of the set out of chart order.
    await route.fulfill({ json: { ok: true, workItems: queueType === "imaging" ? [2, 0, 1].map(index => {
      const context = contexts.get(ids[index])!;
      return { workspaceId, id: ids[index], orderId: ids[index], encounterId, taskId: ids[index], taskAttemptNo: 1, requestCycle: 1,
        rowRevision: context.workItemRevision, status: context.status, queueType: "imaging", assignedToUserId: ids[0], requestedByUserId: ids[0],
        orderSetOrderId: setOrderId, orderSetName: "합성 영상 검사 세트", orderSortOrder: index + 1,
        createdAt: "2026-12-05T00:00:00.000Z", updatedAt: "2026-12-05T00:00:00.000Z",
        sourceSnapshot: { patientName: "합성 세트 영상 환자", guardianName: "합성 보호자", orderDisplayName: names[index],
          requestingVetName: "합성 수의사", rowType: "set_child", parentOrderId: setOrderId } };
    }) : [] } });
  });
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*/execution*`, async route => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
    let context = contexts.get(id)!;
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON(); posted.push(id);
      const record: ExecutionResultVersion = { id: `97121000-0000-4000-8000-0000000001${posted.length}0`, version: 1, previousResultId: null, schemaVersion: 1,
        payload: body.payload, performedAt: body.performedAt, performedByUserId: ids[0], recordedByUserId: ids[0],
        recordedAt: new Date().toISOString(), varianceReason: body.varianceReason, amendmentReason: body.amendmentReason, planSha256: context.planSha256 };
      context = { ...context, status: "completed", workItemRevision: 3, results: [record] };
      contexts.set(id, context);
    }
    await route.fulfill({ json: { ok: true, context } });
  });
  await page.route("**/fulfillment/instruction-review?*", route => {
    const taskIds = new URL(route.request().url()).searchParams.get("taskIds")?.split(",") ?? [];
    return route.fulfill({ json: { ok: true, reviews: taskIds.map(taskId => ({ taskId, requiresAcknowledgement: false, previous: null, snapshots: [], current: null })) } });
  });

  // A link that names the last order of the set opens the set's one card.
  await page.goto(`/w/${workspaceId}/imaging?date=2026-12-05&imagingStudyId=live-imaging-${ids[2]}&modulePanel=open&right=closed`);
  const card = page.getByTestId(`imaging-queue-item-live-imaging-${ids[0]}`);
  await expect(card).toContainText("세트");
  await expect(card).toContainText("합성 영상 검사 세트");
  await expect(card).not.toContainText("외 2건");
  await card.getByTestId("task-queue-card-title").hover();
  for (const name of names) await expect(page.locator("[data-slot=tooltip-content]")).toContainText(name);
  await expect(page.getByTestId(/^imaging-queue-item-live-imaging-/)).toHaveCount(1);
  await expect(page.getByTestId("imaging-order-set-badge")).toHaveText("세트");
  const table = page.getByRole("table", { name: "영상검사 Order 상세정보", exact: true });
  for (const [index, name] of names.entries()) await expect(table.getByTestId(`imaging-order-detail-row-live-imaging-${ids[index]}`)).toContainText(name);

  // A set shows filter, sort, density, then the more menu with the link.
  const firstRow = table.locator("tbody tr").first();
  await expect(firstRow).toContainText(names[0]);
  await page.getByTestId("imaging-order-sort").click();
  await page.getByRole("menuitemradio", { name: "검사명 오름차순", exact: true }).click();
  await expect(firstRow).toContainText(names[1]);
  await page.getByTestId("imaging-order-sort").click();
  await page.getByRole("menuitemradio", { name: "처방순", exact: true }).click();
  await expect(firstRow).toContainText(names[0]);
  await page.getByTestId("imaging-order-filter").click();
  const statusOptions = page.getByRole("menuitemradio");
  await expect(statusOptions.first()).toHaveText("전체");
  await statusOptions.nth(1).click();
  await expect(page.getByTestId("imaging-order-filter")).toHaveAccessibleName(/조건 1개 적용 중$/);
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await page.getByTestId("imaging-order-filter").click();
  await page.getByRole("menuitemradio", { name: "전체", exact: true }).click();
  // Every header control is 28px high, the size the lab and dispensing headers use.
  const toolHeights = await Promise.all([
    page.getByTestId("imaging-order-filter"), page.getByTestId("imaging-order-sort"),
    page.getByRole("button", { name: /^테이블 보기 밀도/ }), page.getByRole("button", { name: "PACS", exact: true }),
    page.getByTestId("imaging-order-more"),
  ].map(async tool => (await tool.boundingBox())?.height));
  expect(new Set(toolHeights)).toEqual(new Set([28]));
  await page.getByTestId("imaging-order-more").click();
  await expect(page.getByRole("menuitem", { name: "링크 복사", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  const dialog = page.getByRole("dialog", { name: "실제 수행기록" });
  const record = async (interpretation: string) => {
    await dialog.getByRole("button", { name: "현재 시각", exact: true }).click();
    await dialog.getByLabel("영상 수행 구분", { exact: false }).click();
    await page.getByRole("option", { name: "새 영상 촬영", exact: true }).click();
    await dialog.getByLabel("실제 획득·검토한 영상 뷰", { exact: false }).fill("합성 뷰");
    await dialog.getByLabel("실제 촬영·판독 프로토콜", { exact: false }).fill("합성 프로토콜");
    await dialog.getByLabel("영상 품질", { exact: false }).click();
    await page.getByRole("option", { name: "판독 가능", exact: true }).click();
    await dialog.getByLabel("영상 소견", { exact: false }).fill("합성 소견");
    await dialog.getByLabel("판독 결과", { exact: false }).fill(interpretation);
    await dialog.getByRole("button", { name: "수행기록 저장 및 완료" }).click();
  };
  await expect(page.getByRole("button", { name: "수행기록·이력", exact: true })).toHaveCount(0);
  await table.getByRole("button", { name: `${names[0]} 수행기록·이력` }).click();
  await expect(dialog.getByTestId("execution-result-subject")).toHaveText(`세트 3건 중 1번째 · ${names[0]}`);
  await record("합성 판독 1");
  // Saving completes that order and the dialog moves on to the next one still in progress.
  await expect(dialog.getByTestId("execution-result-subject")).toHaveText(`세트 3건 중 2번째 · ${names[1]}`);
  await expect(dialog.getByLabel("판독 결과", { exact: false })).toHaveValue("");
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  expect(posted).toEqual([ids[0]]);
  await expect(table.getByTestId(`imaging-order-detail-row-live-imaging-${ids[0]}`)).toContainText("확인");

  // Each row opens the record of its own order.
  await table.getByRole("button", { name: `${names[2]} 수행기록·이력` }).click();
  await expect(dialog.getByTestId("execution-result-subject")).toHaveText(`세트 3건 중 3번째 · ${names[2]}`);
  await record("합성 판독 3");
  await expect(dialog.getByTestId("execution-result-subject")).toHaveText(`세트 3건 중 2번째 · ${names[1]}`);
  await record("합성 판독 2");
  await expect(dialog.getByText("버전 1", { exact: false })).toBeVisible();
  expect(posted).toEqual([ids[0], ids[2], ids[1]]);
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page.getByTestId("imaging-study-status-label")).toHaveText("확인");
  expect(runtimeErrors).toEqual([]);
});

test("the order change alert names the changes and highlights the changed order of an imaging set", async ({ page }) => {
  await grantWorkspace(page);
  const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
  const setOrderId = "97122000-0000-4000-8000-000000000009";
  const encounterId = "97122000-0000-4000-8000-000000000008";
  const ids = [1, 2, 3].map(index => `97122000-0000-4000-8000-00000000000${index}`);
  const names = ["합성 흉부 방사선", "합성 복부 방사선", "합성 복부 초음파"];
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, route => {
    const queueType = new URL(route.request().url()).searchParams.get("queueType");
    return route.fulfill({ json: { ok: true, workItems: queueType === "imaging" ? ids.map((id, index) => ({
      workspaceId, id, orderId: id, encounterId, taskId: id, taskAttemptNo: 1, requestCycle: 1, rowRevision: 2, status: "in_progress",
      queueType: "imaging", assignedToUserId: ids[0], requestedByUserId: ids[0], orderSetOrderId: setOrderId, orderSetName: "합성 영상 검사 세트",
      orderSortOrder: index + 1, createdAt: "2026-12-05T00:00:00.000Z", updatedAt: "2026-12-05T00:00:00.000Z",
      sourceSnapshot: { patientName: "합성 세트 영상 환자", guardianName: "합성 보호자", orderDisplayName: names[index],
        requestingVetName: "합성 수의사", rowType: "set_child", parentOrderId: setOrderId },
    })) : [] } });
  });
  await page.route("**/fulfillment/instruction-review?*", route => {
    const taskIds = new URL(route.request().url()).searchParams.get("taskIds")?.split(",") ?? [];
    // The changed order is not confirmed yet; the first one has an edit this user already confirmed (#17).
    return route.fulfill({ json: { ok: true, reviews: taskIds.map(taskId => ({ taskId, requiresAcknowledgement: taskId === ids[1], previous: null, snapshots: [],
      current: taskId === ids[0] ? { chartId: encounterId, scope: "imaging", versions: { imaging: 1 }, versionKey: "a".repeat(64),
        entries: [{ scope: "imaging", kind: "clinical_edit", orderId: ids[0], revision: 1, instruction: "촬영 부위: 흉부 → 흉부 측면\n사유: 합성 확인한 변경",
          deleted: false, actorName: "합성 수의사", createdAt: "2026-12-05T00:30:00.000Z" }] }
      : taskId === ids[1] ? { chartId: encounterId, scope: "imaging", versions: { imaging: 2 }, versionKey: "b".repeat(64),
        entries: [{ scope: "imaging", kind: "clinical_edit", orderId: ids[1], revision: 2, instruction: "촬영 부위: 복부 → 복부 측면\n사유: 합성 부위 조정",
          deleted: false, actorName: "합성 수의사", createdAt: "2026-12-05T01:00:00.000Z" }] } : null })) } });
  });

  await page.goto(`/w/${workspaceId}/imaging?date=2026-12-05&imagingStudyId=live-imaging-${ids[0]}&modulePanel=open&right=closed`);
  // #13: one line that names the change; the fields and reason stay in the change dialog.
  const alert = page.getByRole("status", { name: "수정된 영상 오더 1건이 있습니다" });
  await expect(alert).toContainText("합성 수의사");
  await expect(alert).not.toContainText("합성 부위 조정");
  const table = page.getByRole("table", { name: "영상검사 Order 상세정보", exact: true });
  const changed = table.getByTestId(`imaging-order-detail-row-live-imaging-${ids[1]}`);
  await alert.getByRole("button", { name: "수정된 오더 보기" }).click();
  await expect(changed).toHaveAttribute("data-order-change-highlight", "");
  await expect(table.locator("[data-order-change-highlight]")).toHaveCount(1);
  await expect(changed).toBeInViewport();
  await expect(changed).not.toHaveAttribute("data-order-change-highlight", { timeout: 4_000 });
});
