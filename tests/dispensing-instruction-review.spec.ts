import { expect, test, type Page } from "@playwright/test";
import { syntheticInstruction } from "../src/features/dispensing/instruction-fixtures";
import type { InstructionCommand, InstructionDocument } from "../src/features/fulfillment/instruction-contract";
import { createDefaultWorkspaceVitalSettingsSnapshot } from "../src/features/patient-vitals/workspace-vital-settings";
import { SESSION_WORKSPACES_STORAGE_KEY } from "../src/features/auth/workspace-session";
import { PREPARED_EMPTY_CLINIC_WORKSPACE_ID as workspaceId } from "../src/lib/emr-domain/demo-workspaces";

const id = "97080000-0000-4000-8000-000000000081";
const secondId = "97080000-0000-4000-8000-000000000082";
const patientId = "97080000-0000-4000-8000-000000000083";

async function install(page: Page, options: { beforeNavigate?: () => Promise<void>; queueType?: "dispensing" | "treatment"; set?: boolean; requester?: boolean; failSave?: boolean; failReopen?: boolean; emptyOral?: boolean; profileFailure?: boolean; started?: boolean; hold?: boolean; canUnassign?: boolean; owner?: "mine" | "other"; failAssignment?: boolean; staleAssignment?: boolean; assignmentDelay?: number; layoutFixture?: boolean; differentPatient?: boolean; itemLayout?: boolean } = {}) {
  await page.addInitScript(([key, workspaceId]) => localStorage.setItem(key, JSON.stringify({
    currentWorkspaceId: workspaceId, workspaces: [{ id: workspaceId, displayName: "합성 검증 병원", representativeName: "합성 관리자", contactEmail: "synthetic@example.test", contactPhone: null, subscriptionStatus: "trialing", createdBySessionId: "playwright-default-session", createdAt: "2026-06-14T00:00:00.000Z" }],
    memberships: [{ id: "synthetic-membership", workspaceId, userSessionId: "playwright-default-session", displayName: "합성 관리자", email: "synthetic@example.test", roles: ["hospital_admin"], status: "active", createdAt: "2026-06-14T00:00:00.000Z", activatedAt: "2026-06-14T00:00:00.000Z" }], invitations: [], updatedAt: "2026-06-14T00:00:00.000Z",
  })), [SESSION_WORKSPACES_STORAGE_KEY, workspaceId]);
  const document: InstructionDocument = {
    ...structuredClone(syntheticInstruction), queueType: options.queueType ?? "dispensing", rootOrderId: id, rootTaskId: id, name: "합성 검증 오더", isSet: options.set ?? false,
    mainAssigneeId: options.owner || options.started ? "synthetic-owner" : null, mainAssigneeName: options.owner || options.started ? "합성 기존 담당자" : null, revision: "1", finalized: false,
    canClaim: !options.owner && !options.started, canTakeover: options.owner === "other", canStart: options.owner === "mine" && !options.started, canResume: false, canUnassign: options.canUnassign ?? false, canCompleteAll: options.requester ?? true, canEditInstruction: false,
    pauseReason: options.hold ? "order_edit" : null,
    changes: [], instruction: "", oralInstruction: { chartId: id, revision: 2,
      instruction: options.emptyOral ? " \n " : "합성 경구제 전체 지시입니다. 긴 지시사항의 줄바꿈과 닫기 버튼을 확인합니다. ".repeat(3),
      history: [{ revision: 1, instruction: "이전 지시", createdAt: "2026-10-30T00:00:00.000Z", actorId: "synthetic-author", actorName: "합성 작성자" }], snapshots: [] },
    items: (options.set ? [id, secondId] : [id]).map((itemId, index) => ({
      ...structuredClone(syntheticInstruction.items[0]), id: itemId, taskId: itemId, orderId: itemId, name: `합성 품목 ${index + 1}`,
      status: options.started ? "in_progress" : "requested", assigneeId: options.owner || options.started ? "synthetic-owner" : null, assigneeName: options.owner || options.started ? "합성 기존 담당자" : null, canAssign: false, canComplete: options.requester ?? true, canReopen: false,
      resultRequired: false, hasResult: false, instruction: "개별 지시",
      plan: { detailSchemaVersion: 1, detailInputs: { route: "PO", dose: 0.5, doseUnit: "T", totalQuantity: 1, totalQuantityUnit: "T", doseBasis: "patient", compoundNote: "합성 조제 메모", guardianNote: "합성 보호자 전달 메모" }, calculationOutputs: { plannedPracticalTotalQuantity: 1, dispenseUnit: "T" } },
    })),
  };
  if (options.layoutFixture) {
    document.instruction = "합성 세트 지시";
    document.items[1].assigneeId = "synthetic-second-assignee";
    document.items[1].assigneeName = "합성 보조 담당자";
  }
  if (options.itemLayout) {
    document.items[0].name = "cm.order.synthetic.long-dispensing-item-name".repeat(2);
    document.items.forEach((item, index) => {
      item.plan = {
        ...item.plan,
        detailInputs: {
          ...item.plan.detailInputs as object,
          doseUnit: index === 0 ? "application" : "T",
          totalQuantityUnit: index === 0 ? "APPL" : "synthetic long dispensing unit",
        },
        calculationOutputs: {},
      };
    });
  }
  const actions: string[] = [];
  const writes: string[] = [];
  const completionWrites: InstructionCommand[] = [];
  const reopenWrites: InstructionCommand[] = [];
  let failReopen = options.failReopen;
  let failures = options.failSave ? 1 : 0;
  let staleAssignment = options.staleAssignment;
  let requiresAcknowledgement = false;
  let assignmentFailures = options.failAssignment ? 1 : 0;
  const assignmentWrites: Record<string, unknown>[] = [];
  const workItems = () => document.items.map(item => ({ id: item.id, workspaceId, orderId: item.id, encounterId: id, patientId: options.differentPatient && item.id === secondId ? secondId : patientId,
    taskId: item.taskId, taskAttemptNo: item.attemptNo, requestCycle: item.attemptNo, rowRevision: Number(document.revision), status: document.pauseReason ? "paused" : item.status, pauseReason: document.pauseReason,
    queueType: options.queueType ?? "dispensing", assignedToUserId: item.assigneeId, requestedByUserId: id,
    patientName: "합성 환자", guardianName: "합성 보호자", requesterName: "합성 수의사",
    startedAt: item.status === "in_progress" ? "2026-10-31T00:05:00.000Z" : null,
    createdAt: "2026-10-31T00:00:00.000Z", updatedAt: "2026-10-31T00:00:00.000Z", sourceSnapshot: { inHospitalOrderName: item.name },
  }));
  const historyItems = ["2026-10-30T06:22:08Z", "2026-10-30T05:16:32Z", "2026-10-24T02:09:14Z", "2026-10-20T07:32:51Z"].map((createdAt, index) => ({
    ...workItems()[0],
    id: id.slice(0, -1) + (index + 3),
    encounterId: secondId,
    createdAt,
    sourceSnapshot: { inHospitalOrderName: "합성 과거 오더 " + (index + 1) },
  }));
  const category = options.queueType ?? "dispensing";
  const layoutInstructions = [
    { scope: "overall", instruction: "합성 전체 지시" },
    { scope: category, instruction: "합성 분류 지시".repeat(24) },
  ].map(entry => ({ ...entry, revision: 1, deleted: false, actorName: null, createdAt: null }));
  await page.route(`**/api/workspaces/${workspaceId}/staff`, route => route.fulfill({ json: { ok: true, staff: [] } }));
  await page.route(`**/api/workspaces/${workspaceId}/vital-settings`, route => route.fulfill({ json: createDefaultWorkspaceVitalSettingsSnapshot(false) }));
  await page.route(`**/api/workspaces/${workspaceId}/patient-vitals/history?*`, route => route.fulfill({ json: { ok: true, measurements: [] } }));
  await page.route("**/fulfillment/instruction-review?*", route => {
    const taskIds = new URL(route.request().url()).searchParams.get("taskIds")?.split(",") ?? [];
    const current = options.emptyOral ? null : {
      chartId: id,
      scope: category,
      entries: options.layoutFixture ? layoutInstructions : [{ scope: category, revision: 1, instruction: document.oralInstruction!.instruction, deleted: false, legacy: true, actorName: null, createdAt: null }],
      versions: { [category]: 1 },
      versionKey: "a".repeat(64),
    };
    return route.fulfill({ json: { ok: true, reviews: taskIds.map(taskId => ({ taskId, requiresAcknowledgement, previous: null, snapshots: [], current })) } });
  });
  await page.route("**/fulfillment/work-items?*", route => {
    const params = new URL(route.request().url()).searchParams;
    const current = params.get("queueType") === category ? workItems() : [];
    const past = options.layoutFixture && current.length && params.has("patientId") ? historyItems : [];
    return route.fulfill({ json: { ok: true, workItems: [...current, ...past] } });
  });
  await page.route(`**/api/workspaces/${workspaceId}/customer/patient/${patientId}/profile-overview`, route => options.profileFailure
    ? route.fulfill({ status: 503, json: { ok: false } })
    : route.fulfill({ json: { ok: true, overview: { subjectId: patientId, subjectType: "patient", profile: { id: patientId, name: "합성 환자", birthDate: "2020-01-01", breed: "말티즈", sex: "female", neutered: true, species: "dog" }, relationships: { guardians: [] }, access: { information: { allowed: true, requiredPermission: "patient:view" } } } } }));
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*/assignees`, route => route.fulfill({ json: { ok: true, assignees: [{ userId: "synthetic-owner", displayName: "합성 담당자" }] } }));
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*/instruction`, async route => {
    if (route.request().method() === "PATCH") {
      const command = route.request().postDataJSON() as InstructionCommand;
      const { action } = command;
      actions.push(action);
      if (action === "claim" || action === "takeover") {
        const { startWork } = command;
        assignmentWrites.push(route.request().postDataJSON());
        await new Promise(resolve => setTimeout(resolve, options.assignmentDelay ?? 80));
        if (staleAssignment) {
          staleAssignment = false; document.revision = String(Number(document.revision)+1);
          document.mainAssigneeName = "합성 새 담당자";
          return route.fulfill({ status: 409, json: { ok: false, error: "revision_conflict" } });
        }
        if (assignmentFailures-- > 0) return route.fulfill({ status: 503, json: { ok: false } });
        document.mainAssigneeId = "synthetic-owner"; document.mainAssigneeName = "합성 담당자";
        document.canClaim = false; document.canTakeover = false; document.canStart = startWork !== true; document.canUnassign = true; document.canCompleteAll = true;
        document.items.forEach(item => {
          if (item.status === "completed") return;
          item.assigneeId = "synthetic-owner"; item.assigneeName = "합성 담당자"; item.canComplete = true;
          if (startWork === true && (item.status === "requested" || item.status === "paused")) {
            item.status = "in_progress";
          }
        });
      } else if (action === "start") {
        document.canStart = false;
        document.items.forEach(item => { if (item.status === "requested") item.status = "in_progress"; });
      } else if (action === "unassign") {
        document.mainAssigneeId = null;
        document.mainAssigneeName = null;
        document.canClaim = true;
        document.canUnassign = false;
        document.items.forEach(item => {
          if (item.status !== "in_progress") return;
          item.status = "paused";
          item.assigneeId = null;
          item.assigneeName = null;
        });
      } else if (action === "reopen") {
        reopenWrites.push(command);
        if (failReopen) {
          failReopen = false;
          return route.fulfill({ status: 503, json: { ok: false } });
        }
        const item = document.items.find(item => item.id === command.itemId && item.canReopen);
        if (!item) return route.fulfill({ status: 403, json: { ok: false, error: "permission_missing" } });
        item.status = "in_progress";
        item.canComplete = true;
        item.canReopen = false;
        document.finalized = false;
        document.canCompleteAll = true;
        document.canUnassign = true;
      } else if (action === "complete" || action === "complete_all") {
        completionWrites.push(command);
        if (failures-- > 0) return route.fulfill({ status: 503, json: { ok: false } });
        const targets = action === "complete" ? document.items.filter(item => item.id === command.itemId) : document.items;
        targets.forEach(item => { item.status = "completed"; item.canComplete = false; item.canReopen = Boolean(item.assigneeId); });
        document.finalized = action === "complete_all" || !document.isSet;
        document.canCompleteAll = !document.finalized;
      } else return route.fulfill({ status: 400, json: { ok: false, error: "invalid_transition" } });
      document.revision = String(Number(document.revision) + 1);
    }
    await route.fulfill({ json: { ok: true, document } });
  });
  await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/*/execution`, route => {
    writes.push(route.request().method());
    return route.fulfill({ status: 400, json: { ok: false } });
  });
  if (options.differentPatient) await page.route(`**/customer/patient/${secondId}/profile-overview`, async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.fulfill({ json: { ok: true, overview: { subjectId: secondId, subjectType: "patient", profile: { id: secondId, name: "다른 합성 환자", birthDate: "2020-01-01", breed: "말티즈", sex: "female", neutered: true, species: "dog" }, relationships: { guardians: [] }, access: { information: { allowed: true, requiredPermission: "patient:view" } } } } });
  });
  await options.beforeNavigate?.();
  await page.goto(`/w/${workspaceId}/dispensing?date=2026-10-31&workItemId=${id}&queueItemId=live-fulfillment-${id}&modulePanel=open&aside=closed&right=closed`);
  if (options.started) await expect(page.getByRole("heading", { name: category === "treatment" ? "처치 지시서" : "조제 지시서", exact: true })).toBeVisible();
  else await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  if (!options.started) {
    const entryAction = page.getByRole("button", { name: options.owner === "mine" ? "업무 시작하기" : "담당하기", exact: true });
    await expect(entryAction).toBeEnabled();
    await expect(entryAction).toHaveCSS("height", "32px");
  }
  return { document, writes, actions, assignmentWrites, completionWrites, reopenWrites, requireInstructionReview: () => { requiresAcknowledgement = true; } };
}

for (const [queueType, label] of [["dispensing", "조제"], ["treatment", "처치"]] as const) {
  test(`${queueType} shows the status beside the title and the start time in the info bar`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { actions } = await install(page, { queueType, started: true, canUnassign: true });
    const header = page.locator('[data-slot="emr-page-header"]').filter({
      has: page.getByRole("heading", { name: `${label} 지시서`, exact: true }),
    });
    const complete = header.getByRole("button", { name: `${label} 완료`, exact: true });
    const group = header.getByRole("group", { name: `${label} 완료 보조 작업` });
    const arrow = group.getByRole("button", { name: "업무 상태 변경" });
    const info = page.locator('[data-slot="instruction-info-card"]');
    const request = info.getByText("요청 일시", { exact: true }).locator("..");
    const requestTime = request.getByText("2026.10.31 09:00", { exact: true });
    const start = info.getByText(`${label} 시작 일시`, { exact: true }).locator("..");
    const startTime = start.getByText("2026.10.31 09:05", { exact: true });
    const title = header.getByRole("heading", { name: `${label} 지시서`, exact: true });
    const badge = header.getByTestId("instruction-status-label");
    const narrow = header.getByRole("button", { name: "좁게 보기", exact: true });
    // Start time moved from the header to the info bar, next to 요청 일시, in the same date+time form.
    await expect(header.getByText(/시작 일시/)).toHaveCount(0);
    await expect(startTime).toBeVisible();
    await expect(page.getByTestId("instruction-status-label")).toHaveCount(1);
    await expect(info.getByTestId("instruction-status-label")).toHaveCount(0);
    await expect(badge).toHaveText("진행중");
    // Patient info is shown once, in the patient bar above.
    await expect(info.getByText("환자 정보", { exact: true })).toHaveCount(0);
    await expect(complete).toHaveCount(1);
    await expect(group.getByRole("button", { name: `${label} 완료`, exact: true })).toBeEnabled();
    await expect(info.getByText(`${label} 담당`, { exact: true })).toHaveCount(0);

    await narrow.click();
    const workspace = page.getByTestId("workspace-document");
    await expect(workspace).toHaveAttribute("data-width-mode", "narrow");
    await expect(workspace).toHaveCSS("max-width", "1120px");
    for (const width of [1920, 768]) {
      await page.setViewportSize({ width, height: 1080 });
      await expect(requestTime).toBeInViewport({ ratio: 0.99 });
      await expect(startTime).toBeInViewport({ ratio: 0.99 });
      await expect(badge).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => startTime.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
      const [titleBox, badgeBox] = await Promise.all([title.boundingBox(), badge.boundingBox()]);
      const gap = badgeBox!.x - (titleBox!.x + titleBox!.width);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThanOrEqual(8);
      expect(Math.abs(badgeBox!.y + badgeBox!.height / 2 - titleBox!.y - titleBox!.height / 2)).toBeLessThan(2);
    }
    await page.setViewportSize({ width: 1920, height: 1080 });
    const headerBox = (await header.boundingBox())!;
    const infoBox = (await info.boundingBox())!;
    await page.screenshot({
      path: testInfo.outputPath("instruction-header.png"),
      clip: { x: headerBox.x, y: headerBox.y, width: headerBox.width, height: infoBox.y + infoBox.height - headerBox.y },
    });

    await arrow.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "담당 취소" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(arrow).toBeFocused();
    await complete.click();
    const confirm = page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "취소" }).click();
    expect(actions).toEqual([]);
  });
}

test("unassigned requester completes dispensing without result input and retries the same command on failure", async ({ page }) => {
  const { actions, writes, document, completionWrites } = await install(page, { failSave: true });
  await expect(page.getByRole("button", { name: "조제 완료", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "완료 메뉴 열기" }).click();
  await page.getByRole("menuitem", { name: "조제 완료", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" });
  await expect(dialog.getByRole("button", { name: /수행값 입력/ })).toHaveCount(0);
  expect(actions).toEqual([]); expect(writes).toEqual([]);
  await dialog.getByRole("button", { name: "완료", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(document.items[0].status).toBe("requested");
  await dialog.getByRole("button", { name: "완료", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(completionWrites[0].commandId).toBe(completionWrites[1].commandId);
  expect(writes).toEqual([]);
  expect(actions).toEqual(["complete_all", "complete_all"]);
  expect(document.items[0].assigneeId).toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { name: "조제 지시서", exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("instruction-status-label")).toHaveText("완료");
  await expect(page.getByRole("button", { name: "업무 상태 변경" })).toHaveCount(0);
});

test("treatment history is available only after a displayable revision", async ({ page }) => {
  const { document, actions } = await install(page, { queueType: "treatment", started: true });
  const card = page.locator("[data-instruction-card]");
  const history = card.getByRole("button", { name: "수정이력" });
  const divider = card.locator("[data-instruction-history-divider]");
  await expect(card).toBeVisible();
  await expect(history).toHaveCount(0);
  await expect(divider).toHaveCount(0);

  const revision = syntheticInstruction.changes[0];
  document.changes = [{ ...revision, orderId: document.items[0].orderId }];
  await page.reload();
  await expect(history).toBeVisible();
  await expect(divider).toBeVisible();
  await history.click();
  const dialog = page.getByRole("dialog", { name: "수정 이력" });
  const event = dialog.getByTestId("instruction-revision-event");
  await expect(dialog.getByRole("heading", { name: /^\d{4}년 \d{1,2}월 \d{1,2}일$/ })).toBeVisible();
  await expect(event).toContainText(/\d{2}:\d{2} 수정 요청/);
  await expect(event.getByText(/^요청자 /)).toBeVisible();
  await expect(event.getByText("수정", { exact: true })).toHaveCount(0);
  await expect(event).not.toContainText("오더 수정 · 재요청");
  await expect(event.getByLabel("처치 오더 변경 내용")).toContainText(/1회 용량0\.25 [A-Za-z]+0\.5 [A-Za-z]+차이 \+0\.25/);
  await expect(dialog.getByRole("button", { name: "닫기", exact: true })).toBeVisible();
  expect(actions).toEqual([]);
});

test("treatment set completes one item and then the rest without result input", async ({ page }) => {
  const { actions, writes, document } = await install(page, { queueType: "treatment", set: true, started: true });
  await page.getByRole("button", { name: "합성 품목 1 완료", exact: true }).click();
  const item = page.getByRole("dialog", { name: "이 항목을 완료하시겠습니까?" });
  await expect(item.getByRole("button", { name: /수행값 입력/ })).toHaveCount(0);
  await item.getByRole("button", { name: "완료", exact: true }).click();
  await expect(item).not.toBeVisible();
  expect(document.items.map(row => row.status)).toEqual(["completed", "in_progress"]);
  expect(document.finalized).toBe(false);
  await page.getByRole("button", { name: "처치 완료", exact: true }).click();
  const set = page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" });
  await expect(set.getByText("미완료 항목 1개도 함께 완료됩니다.")).toBeVisible();
  await set.getByRole("button", { name: "완료", exact: true }).click();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("완료");
  expect(document.items.map(row => row.status)).toEqual(["completed", "completed"]);
  expect(actions).toEqual(["complete", "complete_all"]);
  expect(writes).toEqual([]);
});

test("completed dispensing is read-only and reopening a single order can be retried", async ({ page }) => {
  const { actions, document, reopenWrites } = await install(page, { started: true, failReopen: true });
  await page.getByRole("button", { name: "조제 완료", exact: true }).click();
  await page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" }).getByRole("button", { name: "완료", exact: true }).click();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("완료");

  const row = page.getByRole("row").filter({ hasText: "합성 품목 1" });
  // The completed row button stays pressable: it reopens that one item.
  const completedButton = row.getByRole("button", { name: "합성 품목 1 완료", exact: true });
  await expect(completedButton).toHaveAttribute("aria-pressed", "true");
  await completedButton.click();
  const rowReopen = page.getByRole("dialog", { name: "합성 품목 1 완료를 취소하시겠습니까?" });
  await expect(rowReopen).toContainText("이 항목과 조제 업무가 진행중으로 돌아갑니다.");
  await rowReopen.getByRole("button", { name: "닫기", exact: true }).first().click();
  await expect(rowReopen).not.toBeVisible();
  await expect(row.getByRole("button", { name: /^합성 품목 1 담당자 / })).toBeDisabled();
  // Each route group holds one item here: a one-item card has no filter, sort or status subheadings (#10④⑤).
  const card = page.locator("[data-instruction-card]").filter({ has: row });
  await expect(card.getByRole("button", { name: /^필터/ })).toHaveCount(0);
  await expect(card.getByRole("button", { name: /^정렬/ })).toHaveCount(0);
  await expect(card.locator("[data-instruction-section-heading]")).toHaveCount(0);
  await expect(card).toContainText("개별 오더 1건");
  await expect(card).toContainText("1/1 완료");
  await card.getByRole("button", { name: "테이블 보기 밀도: 기본 간격" }).click();
  await page.getByRole("menuitemradio", { name: "넓은 간격" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "수정이력" })).toHaveCount(0);
  await expect(page.locator("[data-instruction-card] [data-instruction-history-divider]")).toHaveCount(0);
  expect(actions).toEqual(["complete_all"]);

  const stateMenu = page.getByRole("button", { name: "업무 상태 변경" });
  await stateMenu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: /담당 취소|업무 취소/ })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "진행 중으로 변경" }).click();
  const reopen = page.getByRole("dialog", { name: "진행 중으로 변경하시겠습니까?" });
  await expect(reopen).toContainText("합성 검증 오더");
  await reopen.getByRole("button", { name: "취소" }).click();
  expect(actions).toEqual(["complete_all"]);
  await stateMenu.click();
  await page.getByRole("menuitem", { name: "진행 중으로 변경" }).click();
  const submit = reopen.getByRole("button", { name: "진행 중으로 변경" });
  await submit.click();
  await expect(reopen.getByRole("alert")).toContainText("변경을 저장하지 못했습니다.");
  await expect(page.getByTestId("instruction-status-label")).toHaveText("완료");
  expect(document.items[0].status).toBe("completed");
  await submit.click();
  await expect(reopen).not.toBeVisible();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  expect(reopenWrites).toHaveLength(2);
  expect(reopenWrites[0]).toMatchObject({ action: "reopen", itemId: id });
  expect(reopenWrites[0]).toEqual(reopenWrites[1]);
});

test("completed execution history is read-only and the document menu preserves correction", async ({ page }) => {
  const { document, actions } = await install(page, { started: true });
  document.items[0].hasResult = true;
  await page.route("**/fulfillment/work-items/*/execution", route => {
    expect(route.request().method()).toBe("GET");
    const planSha256 = "a".repeat(64);
    return route.fulfill({ json: { ok: true, context: {
      workspaceId, workItemId: id, taskId: id, orderId: id, encounterId: id,
      attemptNo: 1, workItemRevision: Number(document.revision), status: "completed",
      clinicalOrderType: "dispensing", isCurrentAttempt: true, resultRequired: false, canRecord: true,
      planSnapshot: { calculationOutputs: { plannedPracticalTotalQuantity: 1, dispenseUnit: "T" } },
      planSha256, results: [{
        id: secondId, version: 1, previousResultId: null, schemaVersion: 1,
        payload: { preparedQuantity: 1, preparedUnit: "T" },
        performedByUserId: id, recordedByUserId: id, performedAt: "2026-10-31T01:00:00.000Z", recordedAt: "2026-10-31T01:00:00.000Z",
        varianceReason: null, amendmentReason: null, planSha256,
      }],
    } } });
  });
  await page.getByRole("button", { name: "조제 완료", exact: true }).click();
  await page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" }).getByRole("button", { name: "완료", exact: true }).click();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("완료");
  // The card menu keeps only copy actions (#19); 수행기록 opens from the document menu.
  await page.getByRole("button", { name: "합성 검증 오더 더 보기" }).first().click();
  await expect(page.getByRole("menuitem", { name: "내용 복사", exact: true })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "수행기록", exact: true })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "지시서 새로고침", exact: true })).toHaveCount(0);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
  await page.getByRole("menuitem", { name: "내용 복사", exact: true }).click();
  await expect(page.getByText("오더 내용을 복사했습니다.")).toBeVisible();
  const [title, header, row] = (await page.evaluate(() => navigator.clipboard.readText())).split("\n").map(line => line.split("\t"));
  expect(title).toEqual(["합성 검증 오더"]);
  expect(header[0]).toBe("항목");
  expect(row[0]).toBe("합성 품목 1");
  expect(row).toHaveLength(header.length);
  const record = page.getByRole("dialog", { name: "실제 수행기록", exact: true });

  await page.getByRole("button", { name: "문서 추가 작업" }).click();
  await page.getByRole("menuitem", { name: "수행기록 정정", exact: true }).click();
  await page.getByRole("dialog", { name: "수행기록 정정", exact: true }).getByRole("button", { name: "합성 품목 1", exact: true }).click();
  await expect(record.getByRole("button", { name: "기록 정정", exact: true })).toBeEnabled();
  // The plan names its amount as the instruction does.
  await expect(record.getByText("요청 조제량", { exact: true }).locator("..")).toContainText("1 TAB");
  expect(actions).toEqual(["complete_all"]);
});

test("completed treatment set reopens one selected item and releases only its remaining work", async ({ page }) => {
  const { actions, document, reopenWrites } = await install(page, { queueType: "treatment", set: true, started: true });
  await page.getByRole("button", { name: "오더별 보기", exact: true }).click();
  const card = page.getByTestId(`order-queue-item-live-fulfillment-${secondId}`);
  const sibling = page.getByTestId(`order-queue-item-live-fulfillment-${id}`);
  const completed = page.getByTestId("order-queue-status-completed");
  const inProgress = page.getByTestId("order-queue-status-inProgress");
  const waiting = page.getByTestId("order-queue-status-waiting");
  await page.getByRole("button", { name: "처치 완료", exact: true }).click();
  await page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" }).getByRole("button", { name: "완료", exact: true }).click();
  await expect(completed.locator(card)).toBeVisible();

  await page.getByRole("button", { name: "업무 상태 변경" }).click();
  await page.getByRole("menuitem", { name: "진행 중으로 변경" }).click();
  const dialog = page.getByRole("dialog", { name: "진행 중으로 변경하시겠습니까?" });
  const submit = dialog.getByRole("button", { name: "진행 중으로 변경" });
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole("radio")).toHaveCount(2);
  await dialog.getByRole("radio", { name: "합성 품목 2" }).click();
  await submit.click();
  await expect(dialog).not.toBeVisible();
  await expect(inProgress.locator(card)).toBeVisible();
  await expect(completed.locator(sibling)).toHaveAttribute("data-selected", "true");
  await expect(page.getByRole("button", { name: "합성 품목 1 완료", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "합성 품목 2 완료", exact: true })).toBeEnabled();
  expect(reopenWrites).toEqual([expect.objectContaining({ action: "reopen", itemId: secondId })]);
  expect(document.items.map(item => item.status)).toEqual(["completed", "in_progress"]);

  await inProgress.locator(card).click();
  await expect(inProgress.locator(card)).toHaveAttribute("data-selected", "true");
  await page.getByRole("button", { name: "업무 상태 변경" }).click();
  await page.getByRole("menuitem", { name: "담당 취소" }).click();
  const prework = page.getByTestId("fulfillment-prework");
  await expect(prework).toBeVisible();
  await expect(waiting.locator(card)).toHaveAttribute("data-selected", "true");
  await expect(completed.locator(sibling)).toBeVisible();
  expect(document.items.map(item => [item.status, item.assigneeId])).toEqual([
    ["completed", "synthetic-owner"], ["paused", null],
  ]);
  await page.reload();
  await expect(prework).toBeVisible();
  await expect(waiting.locator(card)).toHaveAttribute("data-selected", "true");
  await prework.getByRole("button", { name: "담당하기", exact: true }).click();
  await page.getByRole("dialog", { name: "이 업무를 담당하시겠습니까?" }).getByRole("button", { name: "담당하기", exact: true }).click();
  await expect(inProgress.locator(card)).toHaveAttribute("data-selected", "true");
  await expect(completed.locator(sibling)).toBeVisible();
  expect(actions).toEqual(["complete_all", "reopen", "unassign", "claim"]);
});

test("claim assigns and starts before opening the instruction", async ({ page }) => {
  await page.setViewportSize({ width: 1624, height: 1000 });
  const { actions, assignmentWrites } = await install(page, { requester: false, emptyOral: true });
  await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  await expect(page.getByRole("button", { name: "합성 품목 1 완료", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "조제 완료", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "오더 정보" })).toBeVisible();
  expect(actions).toEqual([]);
  await page.screenshot({ path: test.info().outputPath("dispensing-desktop.png") });
  await page.setViewportSize({ width: 768, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("dispensing-narrow.png") });
  await page.setViewportSize({ width: 1624, height: 1000 });
  await page.getByRole("button", { name: "담당하기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "이 업무를 담당하시겠습니까?" });
  await expect(dialog.getByRole("definition").first()).toHaveText("미지정 → 나");
  await expect(dialog.getByRole("definition").nth(1)).toHaveText(/조제\s*합성 품목 1/);
  await expect(dialog.getByText("현재 담당:", { exact: false })).toHaveCount(0);
  await dialog.getByRole("button", { name: "담당하기", exact: true }).click();
  await expect(page.getByTestId("fulfillment-prework")).toHaveCount(0);
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  await expect(page.getByRole("button", { name: "조제 시작", exact: true })).toHaveCount(0);
  expect(actions).toEqual(["claim"]);
  expect(assignmentWrites[0]).toMatchObject({ startWork: true });
  await page.reload();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  await expect(page.getByRole("button", { name: "조제 시작", exact: true })).toHaveCount(0);
});

test("designated owner starts directly from prework", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const { actions } = await install(page, { owner: "mine", emptyOral: true });
  await page.getByRole("button", { name: "업무 시작하기" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("fulfillment-prework")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "조제 지시서", exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  await expect(page.locator('[data-slot="instruction-info-card"]')).toContainText(/조제 시작 일시\s*2026.10.31 09:05/);
  await page.screenshot({ path: test.info().outputPath("dispensing-after-start.png") });
  expect(actions).toEqual(["start"]);
  expect(errors).toEqual([]);
});

test("direct start still requires acknowledgement of changed instructions", async ({ page }) => {
  const { actions } = await install(page, { owner: "mine", requester: false });
  let requiresAcknowledgement = true;
  await page.route("**/fulfillment/instruction-review*", route => {
    if (route.request().method() === "POST") {
      requiresAcknowledgement = false;
      return route.fulfill({ json: { ok: true } });
    }
    if (!requiresAcknowledgement) return route.fallback();
    return route.fulfill({ json: { ok: true, reviews: [{
      taskId: id, requiresAcknowledgement: true, previous: null, snapshots: [],
      current: { chartId: id, scope: "dispensing", versions: { dispensing: 2 }, versionKey: "b".repeat(64),
        entries: [{ scope: "dispensing", revision: 2, instruction: "합성 최신 지시", deleted: false, legacy: false, actorName: null, createdAt: null }] },
    }] } });
  });
  const start = page.getByRole("button", { name: "업무 시작하기", exact: true });
  await start.click();
  const review = page.getByRole("dialog", { name: "총괄 지시사항 확인" });
  await expect(review).toBeVisible();
  await expect(page.getByRole("dialog", { name: "업무를 시작하시겠습니까?" })).toHaveCount(0);
  expect(actions).toEqual([]);
  await review.getByRole("button", { name: "지시 확인" }).click();
  await expect(review).not.toBeVisible();
  await start.click();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  expect(actions).toEqual(["start"]);
});

for (const queueType of ["dispensing", "treatment"] as const) {
  test(`${queueType} held instruction stays readable and disables work actions`, async ({ page }) => {
    const { actions } = await install(page, { queueType, started: true, canUnassign: true, hold: true });
    const name = queueType === "dispensing" ? "조제" : "처치";
    await expect(page.getByTestId("instruction-status-label")).toHaveText("일시중지");
    await expect(page.getByTestId("instruction-status-label-icon")).toHaveAttribute("data-state-icon-state", "hold");
    await expect(page.getByTestId("order-edit-hold")).toContainText("수의사가 오더를 수정 중입니다.");
    await expect(page.getByRole("table").getByText("합성 품목 1", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: `${name} 완료`, exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "업무 상태 변경" })).toBeDisabled();
    await expect(page.getByRole("table").getByRole("button", { name: "합성 품목 1 완료", exact: true })).toBeDisabled();
    const toggle = page.getByTestId("patient-queue-view-toggle");
    if (await toggle.getAttribute("aria-pressed") !== "true") await toggle.click();
    const card = page.getByTestId(`order-queue-item-live-fulfillment-${id}`);
    await expect(card.getByText("일시중지", { exact: true })).toBeVisible();
    await toggle.click();
    const group = page.getByTestId("order-queue-status-paused");
    await expect(group.locator(card)).toBeVisible();
    await expect(group.locator('[data-state-icon-state="hold"]').first()).toBeVisible();
    expect(actions).toEqual([]);
  });

  test(`${queueType} re-request returns to prework after unassign and resumes on reclaim`, async ({ page }, testInfo) => {
    const failAssignment = queueType === "dispensing";
    const { document, actions, assignmentWrites } = await install(page, { queueType, started: true, failAssignment });
    const item = document.items[0];
    const dispensing = queueType === "dispensing";
    const editedAt = "2026-10-31T00:20:00Z";
    const before = queueType === "dispensing"
      ? { detailSchemaVersion: 1, detailInputs: { ...item.plan.detailInputs as object, frequency: "bid" },
        calculationOutputs: { plannedPracticalTotalQuantity: 6, dispenseUnit: "APPL" } }
      : { detailSchemaVersion: 3, detailInputs: { method: "변경 전 합성 처치" } };
    const after = queueType === "dispensing"
      ? { ...before, detailInputs: { ...before.detailInputs, frequency: "tid" },
        calculationOutputs: { plannedPracticalTotalQuantity: 9, dispenseUnit: "APPL" } }
      : { ...before, detailInputs: { method: "수정된 합성 처치" } };
    item.status = "requested";
    item.attemptNo = 2;
    item.taskId = secondId;
    item.plan = after;
    document.rootTaskId = secondId;
    document.revision = "2";
    document.firstStartedAt = "2026-10-31T00:05:00+00:00";
    document.canStart = true;
    document.canUnassign = true;
    document.changes = [{ id: "synthetic-edit", orderId: id, createdAt: editedAt,
      actorName: "합성 수의사", changeType: "re_request",
      before: { ...before, instruction: item.instruction }, after: { ...after, instruction: item.instruction } }];
    const emptyDocument = { chartId: id, scope: queueType, entries: [], versions: {}, versionKey: "a".repeat(64) };
    let requiresAcknowledgement = true;
    let failAcknowledgement = dispensing;
    let mismatch = false;
    let version = 2;
    let rejectFirstReview = queueType === "dispensing";
    const acknowledgementVersions: string[] = [];
    await page.route("**/fulfillment/instruction-review*", route => {
      const versionKey = String(version).repeat(64);
      if (route.request().method() === "POST") {
        expect(route.request().postDataJSON()).toEqual({ taskId: secondId, versionKey });
        acknowledgementVersions.push(versionKey);
        if (failAcknowledgement) {
          failAcknowledgement = false;
          return route.fulfill({ status: 503, json: { ok: false } });
        }
        if (rejectFirstReview) {
          rejectFirstReview = false;
          version++;
          return route.fulfill({ status: 409, json: { ok: false, error: "instruction_version_conflict" } });
        }
        requiresAcknowledgement = false;
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ json: { ok: true, reviews: [{
        taskId: secondId, requiresAcknowledgement, previous: emptyDocument,
        snapshots: [1, 2].map(attemptNo => ({
          phase: "requested", attemptNo, document: emptyDocument, capturedAt: editedAt,
        })),
        current: { chartId: id, scope: queueType, versions: { [queueType]: version }, versionKey,
          entries: [{ scope: queueType, orderId: id, kind: "clinical_edit", revision: version,
            instruction: dispensing ? "빈도: bid → tid\n사유: 합성 복용 주기 조정" : "처치 방법: 변경 전 합성 처치 → 수정된 합성 처치\n사유: 합성 처치 방법 조정",
            deleted: false, legacy: false, actorName: "합성 수의사",
            createdAt: mismatch ? "2026-10-31T00:25:00Z" : editedAt }] },
      }] } });
    });

    await page.goto(`/w/${workspaceId}/dispensing?date=2026-10-31&modulePanel=open&aside=closed&right=closed`);
    const card = page.getByTestId(`order-queue-item-live-fulfillment-${id}`);
    await card.click();
    // #15: the change dialog uses the banner's wording.
    const restart = page.getByRole("dialog", { name: dispensing ? "수정된 조제 오더 1건이 있습니다" : "수정된 처치 오더 1건이 있습니다" });
    // The first entry opens the change dialog once; the gray inline alert keeps the change afterwards.
    await expect(restart).toBeVisible();
    await expect(restart.getByLabel(dispensing ? "조제 오더 변경 내용" : "처치 오더 변경 내용")).toBeVisible();
    await restart.getByRole("button", { name: "닫기", exact: true }).last().click();
    await expect(restart).not.toBeVisible();
    expect(actions).toEqual([]);
    // Entering again for the same change does not reopen it.
    await page.reload();
    await card.click();
    const banner = page.getByRole("status", { name: dispensing ? "수정된 조제 오더 1건이 있습니다" : "수정된 처치 오더 1건이 있습니다" });
    await expect(banner).toBeVisible();
    await expect(restart).toHaveCount(0);
    // #13: the banner only announces the change; the row, the dialog and the history carry the details.
    await expect(banner).not.toContainText("수정된 합성 처치");
    await expect(banner).not.toContainText(dispensing ? "합성 복용 주기 조정" : "합성 처치 방법 조정");
    const toggle = page.getByTestId("patient-queue-view-toggle");
    await expect(toggle).toBeEnabled();
    if (await toggle.getAttribute("aria-pressed") !== "true") await toggle.click();
    await expect(card.getByText("재요청", { exact: true })).toBeVisible();
    await expect(card.getByText("09:00 합성 수의사 요청", { exact: true })).toBeVisible();
    await toggle.click();
    await expect(page.getByTestId("order-queue-status-reRequested").locator(card)).toBeVisible();
    await expect(page.getByTestId("order-queue-status-waiting")).toHaveCount(0);
    await expect(page.getByTestId("fulfillment-prework")).toHaveCount(0);
    await expect(page.getByTestId("instruction-status-label")).toHaveText("재요청");
    const startedAt = page.locator('[data-slot="instruction-info-card"]')
      .getByText(`${queueType === "dispensing" ? "조제" : "처치"} 시작 일시`, { exact: true }).locator("..")
      .getByText("2026.10.31 09:05", { exact: true });
    await expect(startedAt).toBeVisible();
    // A one-item card shows the change inline without a 수정됨 subheading (#10④).
    const modified = page.locator("[data-instruction-card]").filter({ hasText: "합성 품목 1" });
    await expect(modified).toContainText("합성 품목 1");
    if (queueType === "dispensing") {
      await expect(modified.getByRole("button", { name: /빈도 .*변경 내용 보기/ })).toBeVisible();
      await expect(modified).toContainText(/tid|하루 3회/i);
    } else {
      await expect(modified).toContainText("수정된 합성 처치");
    }
    expect(actions).toEqual([]);

    const continueWork = page.getByRole("button", { name: "업무 이어가기" });
    await expect(page.getByRole("button", { name: dispensing ? "조제 완료" : "처치 완료", exact: true })).toHaveCount(0);
    await expect(page.getByText("합성 기존 담당자", { exact: true }).first()).toBeVisible();
    const review = restart;
    const confirmLabel = "변경 확인";
    if (dispensing) {
      // The changed fields and reason are in the change dialog, not repeated in the banner.
      await expect(banner).not.toContainText("요청 조제량");
      await expect(banner.getByRole("button", { name: "변경 내용 보기" })).toHaveCount(0);
      expect(acknowledgementVersions).toEqual([]);
    }
    await continueWork.click();
    await expect(restart).toBeVisible();
    expect(actions).toEqual([]);
    const confirmContinue = restart.getByRole("button", { name: "업무 이어가기" });
    await expect(restart.getByLabel(dispensing ? "조제 오더 변경 내용" : "처치 오더 변경 내용")).toBeVisible();
    if (queueType === "dispensing") {
      await confirmContinue.click();
      await expect(restart.getByRole("alert")).toContainText("확인을 저장하지 못했습니다.");
      await expect(restart.getByText("합성 복용 주기 조정")).toBeVisible();
      expect(actions).toEqual([]);
      await confirmContinue.click();
      await expect(restart.getByRole("alert")).toContainText("지시가 다시 변경되었습니다.");
      await expect(page.getByTestId("instruction-status-label")).toHaveText("재요청");
      expect(actions).toEqual([]);
    }
    await confirmContinue.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(restart).not.toBeVisible();
    // #15: continuing goes on to the changed row, as "수정된 오더 보기" does.
    await expect(page.locator(`tr[data-order-change-highlight]`).first()).toBeAttached();
    await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
    await expect(page.getByTestId("order-queue-status-inProgress").locator(card)).toBeVisible();
    await expect(startedAt).toBeVisible();
    await expect(modified).toContainText("합성 품목 1");
    expect(actions).toEqual(["start"]);
    expect(acknowledgementVersions).toEqual(queueType === "dispensing"
      ? ["2".repeat(64), "2".repeat(64), "3".repeat(64)] : ["2".repeat(64)]);

    await page.getByRole("button", { name: "업무 상태 변경" }).click();
    const selectedUrl = page.url();
    await page.getByRole("menuitem", { name: "담당 취소", exact: true }).click();
    const prework = page.getByTestId("fulfillment-prework");
    const claim = prework.getByRole("button", { name: "담당하기", exact: true });
    const instructionHeading = page.getByRole("heading", { name: dispensing ? "조제 지시서" : "처치 지시서", exact: true });
    await expect(claim).toBeVisible();
    await expect(instructionHeading).toHaveCount(0);
    await expect(prework.getByTestId("instruction-status-label")).toHaveText("재요청");
    expect(page.url()).toBe(selectedUrl);
    await expect(page.getByTestId("order-queue-status-reRequested").locator(card)).toBeVisible();
    requiresAcknowledgement = true;
    await page.reload();
    await expect(claim).toBeEnabled();
    await expect(instructionHeading).toHaveCount(0);
    await expect(prework.getByTestId("instruction-status-label")).toHaveText("재요청");
    await expect(prework.getByText("합성 품목 1", { exact: true }).first()).toBeVisible();
    if (await toggle.getAttribute("aria-pressed") !== "true") await toggle.click();
    await expect(card.getByText("재요청", { exact: true })).toBeVisible();
    await toggle.click();
    await expect(page.getByTestId("order-queue-status-reRequested").locator(card)).toBeVisible();
    if (dispensing) {
      await page.setViewportSize({ width: 1383, height: 866 });
      await page.screenshot({ path: testInfo.outputPath("rerequest-prework.png"), animations: "disabled" });
    }

    const claimWork = async () => {
      await claim.click();
      await page.getByRole("dialog", { name: "이 업무를 담당하시겠습니까?" })
        .getByRole("button", { name: "담당하기", exact: true }).click();
    };
    await claimWork();
    await expect(review).toBeVisible();
    if (dispensing) {
      await expect(review.getByLabel("조제 오더 변경 내용")).toBeVisible();
      await expect(review.getByText("합성 복용 주기 조정")).toBeVisible();
    }
    await review.getByRole("button", { name: "닫기", exact: true }).last().click();
    await expect(review).not.toBeVisible();
    await prework.getByRole("button", { name: "변경 내용 보기", exact: true }).click();
    expect(actions).toEqual(["start", "unassign"]);
    await review.getByRole("button", { name: confirmLabel }).click();
    await expect(review).not.toBeVisible();
    await expect(prework.getByTestId("instruction-status-label")).toHaveText("재요청");
    expect(actions).toEqual(["start", "unassign"]);

    version++;
    requiresAcknowledgement = true;
    await claimWork();
    await review.getByRole("button", {
      name: dispensing ? "확인하고 조제 계속" : "확인하고 처치 계속",
    }).click();
    if (failAssignment) {
      await expect(page.getByText("변경을 저장하지 못했습니다. 다시 시도해 주세요.")).toBeVisible();
      await expect(prework.getByTestId("instruction-status-label")).toHaveText("재요청");
      const acknowledgementCount = acknowledgementVersions.length;
      await claimWork();
      await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
      expect(acknowledgementVersions).toHaveLength(acknowledgementCount);
      expect(assignmentWrites[1].commandId).toBe(assignmentWrites[0].commandId);
    }
    await expect(page.getByTestId("order-queue-status-inProgress").locator(card)).toBeVisible();
    await expect(instructionHeading).toBeVisible();
    await expect(prework).toHaveCount(0);
    await expect(startedAt).toBeVisible();
    await expect(modified).toContainText("합성 품목 1");
    expect(actions).toEqual(failAssignment ? ["start", "unassign", "claim", "claim"] : ["start", "unassign", "claim"]);
    expect(assignmentWrites[0]).toEqual(expect.objectContaining({ action: "claim", startWork: true }));

    // #17: a change this user confirmed is no longer counted in the alert; the row and the history keep it.
    await expect(banner).toHaveCount(0);
    requiresAcknowledgement = true;
    await page.reload();
    await expect(banner).toBeVisible();

    // "수정된 오더 보기" opens the changed row and highlights it briefly, like the chart's "오더 차트로 이동".
    const changedRow = page.locator(`tr[data-item="${id}"]`);
    await banner.getByRole("button", { name: "수정된 오더 보기" }).click();
    await expect(changedRow).toHaveAttribute("data-order-change-highlight", "");
    await expect(changedRow).toBeInViewport();
    await expect(changedRow).not.toHaveAttribute("data-order-change-highlight", { timeout: 4_000 });

    if (dispensing) {
      mismatch = true;
      await page.reload();
      // An unmatched revision falls back to the server's change note in the same alert.
      const unmatched = page.getByRole("status", { name: "수정된 조제 오더 1건이 있습니다" });
      await expect(unmatched).toBeVisible();
      await expect(unmatched).not.toContainText("요청 조제량");
    }
  });
}

test("takeover requires a reason, retains it on failure and retries one command", async ({ page }) => {
  const { actions, assignmentWrites } = await install(page, { owner: "other", set: true, failAssignment: true, requester: false });
  await page.getByRole("button", { name: "담당하기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "담당자를 변경하시겠습니까?" });
  await expect(dialog.getByRole("definition").first()).toHaveText("합성 기존 담당자 → 나");
  await expect(dialog.getByRole("list", { name: "대상 오더" }).getByRole("listitem")).toHaveText(["합성 품목 1", "합성 품목 2"]);
  const confirm = dialog.getByRole("button", { name: "담당 변경", exact: true });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("담당 변경 사유").fill("교대 근무로 인계합니다.");
  await confirm.dblclick();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByLabel("담당 변경 사유")).toHaveValue("교대 근무로 인계합니다.");
  expect(assignmentWrites).toHaveLength(1);
  await confirm.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  await expect(page.getByRole("button", { name: "조제 시작", exact: true })).toHaveCount(0);
  expect(actions).toEqual(["takeover", "takeover"]);
  expect(assignmentWrites[0].commandId).toBe(assignmentWrites[1].commandId);
  expect(assignmentWrites[1]).toMatchObject({ startWork: true, reason: "교대 근무로 인계합니다." });
});

test("takeover keeps the reason when a new instruction must be acknowledged", async ({ page }) => {
  const { actions, assignmentWrites } = await install(page, { owner: "other", requester: false });
  let newInstruction = false;
  await page.route("**/fulfillment/work-items/*/instruction", route => {
    if (route.request().method() !== "PATCH" || newInstruction || actions.length) return route.fallback();
    newInstruction = true;
    actions.push("takeover");
    return route.fulfill({ status: 409, json: { ok: false, error: "instruction_ack_required" } });
  });
  await page.route("**/fulfillment/instruction-review*", route => {
    if (route.request().method() === "POST") {
      newInstruction = false;
      return route.fulfill({ json: { ok: true } });
    }
    if (!newInstruction) return route.fallback();
    return route.fulfill({ json: { ok: true, reviews: [{
      taskId: id, requiresAcknowledgement: true, previous: null, snapshots: [],
      current: { chartId: id, scope: "dispensing", versions: { dispensing: 2 }, versionKey: "b".repeat(64),
        entries: [{ scope: "dispensing", revision: 2, instruction: "합성 최신 지시", deleted: false, legacy: false, actorName: null, createdAt: null }] },
    }] } });
  });

  const entry = page.getByTestId("fulfillment-prework");
  const takeover = page.getByRole("dialog", { name: "담당자를 변경하시겠습니까?" });
  await entry.getByRole("button", { name: "담당하기", exact: true }).click();
  await takeover.getByLabel("담당 변경 사유").fill("합성 교대 사유");
  await takeover.getByRole("button", { name: "담당 변경", exact: true }).click();
  await expect(takeover).not.toBeVisible();
  await expect(entry).toBeVisible();
  const review = page.getByRole("dialog", { name: "총괄 지시사항 확인" });
  await review.getByRole("button", { name: "지시 확인" }).click();
  await expect(review).not.toBeVisible();

  await entry.getByRole("button", { name: "담당하기", exact: true }).click();
  await expect(takeover.getByLabel("담당 변경 사유")).toHaveValue("합성 교대 사유");
  await takeover.getByRole("button", { name: "담당 변경", exact: true }).click();
  await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
  await expect(page.getByRole("button", { name: "조제 시작", exact: true })).toHaveCount(0);
  expect(actions).toEqual(["takeover", "takeover"]);
  expect(assignmentWrites[0]).toMatchObject({ startWork: true, reason: "합성 교대 사유" });
});

test("patient demographics, explicit memo display, all density options and responsive oral infobar", async ({ page }) => {
  await page.setViewportSize({ width: 1624, height: 1000 });
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  const { actions } = await install(page, { started: true });
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}/dispensing`));
  // Patient details live in the patient bar; the info bar no longer repeats them (#13).
  await expect(page.getByTestId("instruction-patient-summary")).toHaveCount(0);
  await expect(page.locator(".instruction-document-surface")).toContainText("조제 메모: 합성 조제 메모");
  await expect(page.locator(".instruction-document-surface")).not.toContainText("patient");
  await expect(page.getByRole("button", { name: /수행기록·이력/ })).toHaveCount(0);
  // The legacy oral instruction is an overall-instruction row under the info bar (묶음 H), not a closable aside.
  const bar = page.getByRole("region", { name: "경구제 지시" });
  await expect(bar).toBeVisible();
  const row = page.locator(`tr[data-item='${id}']`).first();
  for (const [label, height] of [["좁은 간격", 36], ["기본 간격", 40], ["넓은 간격", 52]] as const) {
    await page.getByRole("button", { name: /^테이블 보기 밀도/ }).first().click();
    await page.getByRole("menuitemradio", { name: label, exact: true }).click();
    await expect.poll(async () => Math.round((await row.boundingBox())!.height)).toBe(height);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).not.toBeVisible();
  }
  await page.screenshot({ path: "/tmp/clair-instruction-review-desktop.png", fullPage: false });
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(bar).toBeVisible();
  const barBox = (await bar.boundingBox())!;
  expect(barBox.x + barBox.width).toBeLessThanOrEqual(900);
  await page.screenshot({ path: "/tmp/clair-instruction-review-compact.png", fullPage: false });
  expect(actions).toEqual([]); expect(errors).toEqual([]);
});

test("instruction units fit both columns, the table fits without a scrollbar and only clipped item names reveal a tooltip", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { document: fixture } = await install(page, { started: true, set: true, itemLayout: true });
  const rows = page.locator("[data-instruction-table] tr[data-item]");
  const nameText = (index: number) => rows.nth(index).locator('td[data-column-id="name"] [data-emr-cell-text-mode]');
  const longName = nameText(0);
  const shortName = nameText(1);
  const tooltips = page.locator('[data-slot="tooltip-content"]');
  const tooltip = tooltips.filter({ hasText: fixture.items[0].name });

  for (const width of [1920, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(500); await page.screenshot({ path: `/tmp/inst-${width}.png` }); // DEBUG
    await expect(longName).toHaveCSS("white-space", "nowrap");
    await expect(longName).toHaveCSS("text-overflow", "ellipsis");
    await expect(longName).toHaveAttribute("tabindex", "0");
    await expect(shortName).toHaveAttribute("tabindex", "-1");
    for (const [column, values] of [
      ["doseUnit", ["APPL", "TAB"]],
      ["totalUnit", ["APPL", "synthetic long dispensing unit"]],
    ] as const) {
      const units = rows.locator(`td[data-column-id="${column}"] [data-emr-cell-text-mode]`);
      await expect(units).toHaveText([...values]);
      await expect.poll(() => units.evaluateAll((labels) => labels.every((label) => label.scrollWidth <= label.clientWidth))).toBe(true);
    }
    // #7: the table fits its card, so no horizontal scrollbar takes height.
    const scroll = page.locator('[data-instruction-table] [data-slot="table-container"]').first();
    if (width === 1920) {
      await expect.poll(() => scroll.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await page.mouse.move(0, 0);
    await longName.hover();
    await expect(tooltip).toBeVisible();
    await shortName.hover();
    await expect(tooltips).toHaveCount(0);
  }

  // #17: headers stay on one line. Each unit follows its quantity under the same short name.
  await expect(page.getByRole("table").first().getByRole("columnheader", { name: "단위", exact: true })).toHaveCount(2);
  for (const name of ["단위", "복약지도", "요청 조제량"]) {
    const header = page.getByRole("columnheader", { name, exact: true }).first();
    await expect(header).toBeVisible();
    expect(await header.evaluate((element) => element.getBoundingClientRect().height)).toBeLessThanOrEqual(44);
  }
  await rows.nth(0).getByRole("button", { name: /지시 접기/ }).focus();
  await page.keyboard.press("Tab");
  await expect(longName).toBeFocused();
  await expect(tooltip).toBeVisible();
});

test("dispensing item columns resize live together and the changed frequency badge stays compact", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { document: fixture, actions } = await install(page, { started: true, set: true, itemLayout: true });
  const item = fixture.items[0];
  item.name = "cm.order.synthetic.long-dispensing-item-name-for-resize";
  const before = { ...item.plan, detailInputs: { ...item.plan.detailInputs as object, frequency: "bid" } };
  const after = { ...before, detailInputs: { ...before.detailInputs, frequency: "tid" } };
  item.plan = after;
  fixture.changes = [{
    id: "synthetic-frequency-change", orderId: item.orderId, createdAt: "2026-10-31T00:20:00Z",
    actorName: "합성 수의사", changeType: "re_request",
    before: { ...before, instruction: item.instruction }, after: { ...after, instruction: item.instruction },
  }];
  await page.reload();

  const row = page.locator(`tr[data-item='${item.id}']`);
  const badge = row.locator("[data-instruction-frequency]");
  await expect(badge.getByRole("button")).toHaveText(/BID\s*→\s*TID/);
  await expect(badge).toHaveCSS("padding-inline-start", "6px");
  await expect(badge).toHaveCSS("padding-inline-end", "6px");
  await expect(badge).toHaveCSS("height", "22px");
  expect((await badge.boundingBox())!.width).toBeLessThan(80);
  // #39: a frequency change is shown in its cell, so the row has no repeated change note.
  await expect(page.locator("[data-instruction-note-change]")).toHaveCount(0);

  const grips = page.getByRole("button", { name: "항목 컬럼 너비 조절" });
  const widths = () => page.locator('[data-instruction-table] th[data-column-id="name"]')
    .evaluateAll((headers) => headers.map((header) => Math.round(header.getBoundingClientRect().width)));
  await expect(grips).toHaveCount(2);
  const grip = grips.first();
  await expect(grip).toHaveCSS("cursor", "col-resize");
  const [initial] = await widths();
  expect(initial).toBeGreaterThanOrEqual(280);
  await expect.poll(widths).toEqual([initial, initial]);
  const handle = (await grip.boundingBox())!;
  // The header cell clips the outer half of the grip, so grab its inner half.
  await page.mouse.move(handle.x + 2, handle.y + handle.height / 2);
  await page.mouse.down();
  try {
    await page.mouse.move(handle.x + 2 - 80, handle.y + handle.height / 2, { steps: 20 });
    // Both dispensing tables follow the pointer together.
    await expect.poll(async () => {
      const [first, second] = await widths();
      return first === second && Math.abs(first - (initial - 80)) <= 8;
    }).toBe(true);
  } finally {
    await page.mouse.up();
  }
  const [dragged] = await widths();
  await grip.press("ArrowLeft");
  await expect.poll(widths).toEqual([dragged - 8, dragged - 8]);
  await grip.press("Home");
  await expect.poll(widths).toEqual([initial, initial]);
  expect(actions).toEqual([]);
});

test("profile read failure stays distinct from missing demographics", async ({ page }) => {
  await install(page, { profileFailure: true, started: true });
  // The info bar no longer shows patient details (#13), so a profile failure cannot leak "미상" into the document.
  await expect(page.locator(".instruction-document-surface")).toBeVisible();
  await expect(page.getByTestId("instruction-patient-summary")).toHaveCount(0);
  await expect(page.locator(".instruction-document-surface")).not.toContainText("미상");
});


test("takeover conflict refreshes the owner and keeps the reason until a new command", async ({ page }) => {
  const { assignmentWrites } = await install(page, { owner: "other", staleAssignment: true, requester: false });
  await page.getByRole("button", { name: "담당하기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "담당자를 변경하시겠습니까?" });
  await dialog.getByLabel("담당 변경 사유").fill("교대 인계");
  const confirm = dialog.getByRole("button", { name: "담당 변경", exact: true });
  await confirm.click();
  await expect(dialog.getByRole("definition").first()).toHaveText("합성 새 담당자 → 나");
  await expect(dialog.getByRole("alert")).toContainText("업무 내용이나 담당자가 변경");
  await expect(confirm).toBeDisabled();
  await expect(dialog.getByLabel("담당 변경 사유")).toHaveValue("교대 인계");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "담당하기", exact: true }).click();
  await confirm.click();
  await expect(dialog).not.toBeVisible();
  expect(assignmentWrites).toHaveLength(2);
  expect(assignmentWrites[0].commandId).not.toBe(assignmentWrites[1].commandId);
  expect(assignmentWrites[1].expectedRevision).toBe("2");
});

test("late claim response cannot open the newly selected instruction", async ({ page }) => {
  const { assignmentWrites } = await install(page, { set: true, requester: false, assignmentDelay: 900 });
  const pending = page.waitForRequest(request => request.method() === "PATCH" && request.url().endsWith("/instruction"));
  await page.getByRole("button", { name: "담당하기", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "담당하기", exact: true }).click();
  await pending;
  const selected = page.waitForRequest(request => request.method() === "GET" && request.url().endsWith(`/${secondId}/instruction`));
  await page.evaluate((nextId) => { const url = new URL(location.href); url.searchParams.set("workItemId", nextId); url.searchParams.set("queueItemId", `live-fulfillment-${nextId}`); history.pushState(null, "", url); }, secondId);
  await selected;
  await expect.poll(() => assignmentWrites.length).toBe(1);
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  await expect(page.getByRole("button", { name: "조제 시작", exact: true })).toHaveCount(0);
});

for (const owner of [undefined, "mine", "other"] as const) {
  test(`treatment ${owner ?? "unassigned"} uses common entry`, async ({ page }) => {
    await page.setViewportSize({ width: 1624, height: 1000 });
    const { actions, assignmentWrites } = await install(page, { queueType: "treatment", owner, requester: false, emptyOral: true });
    const entry = page.getByTestId("fulfillment-prework");
    await expect(entry.getByRole("columnheader", { name: "처치 계획" })).toBeVisible();
    await expect(entry.getByRole("button", { name: "완료 메뉴 열기" })).toHaveCount(0);
    await expect(entry.locator("header")).toContainText("합성 보호자");
    await expect(page.getByTestId("workspace-document-toolbar")).toBeHidden();
    await page.screenshot({ path: test.info().outputPath(`treatment-${owner ?? "none"}.png`) });
    if (!owner) {
      await page.setViewportSize({ width: 768, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath("treatment-narrow.png") });
    }
    const label = owner === "mine" ? "업무 시작하기" : "담당하기";
    await entry.getByRole("button", { name: label, exact: true }).click();
    const dialog = page.getByRole("dialog");
    if (owner === "mine") {
      await expect(dialog).toHaveCount(0);
    } else {
      await expect(dialog.getByRole("definition").first()).toHaveText(owner === "other" ? "합성 기존 담당자 → 나" : "미지정 → 나");
      await expect(dialog.getByRole("definition").nth(1)).toContainText("합성 품목 1");
      if (owner === "other") await dialog.getByLabel("담당 변경 사유").fill("합성 교대 사유");
      await dialog.getByRole("button", { name: owner === "other" ? "담당 변경" : "담당하기", exact: true }).click();
    }
    await expect(entry).toHaveCount(0);
    await expect(page.getByTestId("instruction-status-label")).toHaveText("진행중");
    await expect(page.getByRole("button", { name: "처치 시작", exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "처치 지시서", exact: true })).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: test.info().outputPath(`treatment-after-${owner ?? "claim"}.png`) });
    expect(actions).toEqual([owner === "mine" ? "start" : owner === "other" ? "takeover" : "claim"]);
    if (owner !== "mine") expect(assignmentWrites[0]).toMatchObject({
      startWork: true,
      ...(owner === "other" ? { reason: "합성 교대 사유" } : {}),
    });
  });
}


for (const [queueType, label] of [["dispensing", "조제"], ["treatment", "처치"]] as const) {
  test(label + " prework uses the approved header, order disclosure, scoped instructions and dated history", async ({ page }, testInfo) => {
    const { actions, writes, requireInstructionReview } = await install(page, { queueType, set: true, owner: "mine", layoutFixture: true });
    const entry = page.getByTestId("fulfillment-prework");
    const menu = entry.getByRole("button", { name: "완료 메뉴 열기" });
    await expect(menu).toHaveCSS("height", "32px");
    await expect(menu).toHaveCSS("width", "32px");
    await expect(entry.getByRole("button", { name: "업무 시작하기" }).locator("svg")).toHaveCount(0);
    await menu.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: label + " 완료" })).toBeVisible();
    await expect(page.getByRole("menuitem")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();

    const summary = entry.locator("dl").filter({ hasText: "요청 시각" });
    await expect(summary.locator("dt")).toHaveText(["오더명", "요청 시각", "요청자", "담당자"]);
    await expect(summary).toContainText("합성 품목 1외 1건");
    await expect(summary.locator("dd > span > svg")).toHaveCount(2);
    await expect(summary.locator('[data-slot="avatar"]')).toHaveCount(2);
    const table = entry.getByRole("region", { name: "요청된 " + label + " 오더" });
    await expect(table.getByRole("columnheader", { name: "항목 담당" })).toBeVisible();
    // The same order columns as the instruction; 담당자 and 작업 여부 start once the work is claimed.
    await expect(table.getByRole("columnheader")).toHaveText(queueType === "dispensing"
      ? ["지시 펼침", "항목", "일수", "빈도", "회분", "1회 용량", "단위", "요청 조제량", "단위", "복약지도", "보관", "항목 담당"]
      : ["지시 펼침", "항목", "빈도", "처치 계획", "항목 담당"]);
    const toggle = table.getByRole("button", { name: /합성 품목 1 지시/ });
    await expect(toggle).toHaveCSS("height", "24px");
    await expect(toggle).toHaveCSS("width", "24px");
    const details = table.locator("[data-instruction-note-row]");
    await expect(details).toHaveCount(2);
    await expect(details.first()).toContainText("개별 지시");
    await expect(details.first()).not.toContainText("오더별 지시:");
    await toggle.click();
    await expect(details.first()).toBeHidden();
    await expect(details.last()).toBeVisible();
    await toggle.press("Enter");
    await expect(details.first()).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const instructions = entry.locator("section").filter({ has: page.getByRole("heading", { name: label + " 요청 사항" }) });
    for (const scope of ["전체 지시", label + " 지시", "세트 지시"]) {
      await expect(instructions.getByText(scope, { exact: true })).toHaveCount(1);
    }
    await expect(instructions.getByRole("button")).toHaveCount(0);
    expect(await instructions.locator("p").evaluateAll(paragraphs => new Set(paragraphs.map(node => node.previousElementSibling?.getBoundingClientRect().width)).size)).toBe(1);
    const history = entry.getByTestId("fulfillment-prework-history-timeline");
    await expect(history).toContainText("2026년 10월 30일");
    await expect(history).toContainText("15:22:08");
    await expect(history.locator("ol").locator("li")).toHaveCount(3);
    await expect(history).not.toContainText("합성 품목 1");
    await entry.getByRole("button", { name: "전체 이력 보기" }).click();
    await expect(history.locator("ol").locator("li")).toHaveCount(4);
    await entry.getByRole("button", { name: "이력 접기" }).press("Enter");
    await expect(history.locator("ol").locator("li")).toHaveCount(3);
    await expect(history).not.toContainText("합성 기존 담당자");

    await history.screenshot({ path: testInfo.outputPath("prework-history.png") });
    await entry.locator("header").scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("prework-desktop.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "사이드 패널 접기" }).click();
    await expect(page).toHaveURL(/modulePanel=closed/);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(toggle).toBeVisible();
    await expect.poll(() => instructions.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("prework-narrow.png") });
    await menu.click();
    await page.getByRole("menuitem", { name: label + " 완료" }).click();
    const completion = page.getByRole("dialog", { name: "오더를 완료하시겠습니까?" });
    await expect(completion.getByRole("button", { name: "완료", exact: true })).toBeEnabled();
    await completion.getByRole("button", { name: "취소", exact: true }).click();
    requireInstructionReview();
    await entry.getByRole("button", { name: "업무 시작하기" }).click();
    await expect(page.getByRole("dialog", { name: "총괄 지시사항 확인" }).getByRole("button", { name: "지시 확인" })).toBeVisible();
    expect(actions).toEqual([]);
    expect(writes).toEqual([]);
  });
}


function deferredRead() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
async function expectOnlyPageLoading(page: Page) {
  await expect(page.getByTestId("page-loading-skeleton")).toBeVisible();
  const content = page.locator('[data-page-content][inert]').first();
  await expect(content).toHaveAttribute("inert", "");
  await expect(content).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByTestId("fulfillment-prework")).not.toBeVisible();
  await expect(content.getByRole("heading", { name: "조제 지시서", exact: true })).not.toBeVisible();
  await expect(content.locator('[data-slot="emr-instruction-header-stack"]')).not.toBeVisible();
}
for (const source of ["instruction", "assignees", "profile-overview"]) {
  test(`page boundary waits for initial ${source} and then shows prework together`, async ({ page }) => {
    const gate = deferredRead(); let requested = false;
    const ready = install(page, { beforeNavigate: async () => {
      await page.route(source === "profile-overview" ? "**/customer/patient/*/profile-overview" : `**/fulfillment/work-items/*/${source}`, async route => {
        if (route.request().method() === "GET") { requested = true; await gate.promise; }
        await route.fallback();
      });
    } });
    await expect.poll(() => requested).toBe(true);
    await expectOnlyPageLoading(page);
    if (source === "instruction") await page.screenshot({ path: test.info().outputPath("initial-loading.png") });
    gate.release(); await ready;
    await expect(page.getByTestId("page-loading-skeleton")).not.toBeVisible();
    await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  });
}
for (const owner of [undefined, "mine"] as const) {
  test(`page boundary waits for instruction after ${owner ?? "unassigned"} entry`, async ({ page }) => {
    const { actions } = await install(page, { owner });
    const gate = deferredRead(); let requested = false;
    await page.route("**/fulfillment/work-items/*/instruction", async route => {
      if (route.request().method() === "GET") { requested = true; await gate.promise; }
      await route.fallback();
    });
    const name = owner === "mine" ? "업무 시작하기" : "담당하기";
    await page.getByRole("button", { name, exact: true }).click();
    if (!owner) await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
    await expect.poll(() => requested).toBe(true);
    await expectOnlyPageLoading(page);
    await page.screenshot({ path: test.info().outputPath("entry-loading.png") });
    gate.release();
    await expect(page.getByRole("heading", { name: "조제 지시서", exact: true })).toBeVisible();
    await expect(page.getByTestId("page-loading-skeleton")).not.toBeVisible();
    expect(actions).toEqual(owner === "mine" ? ["start"] : ["claim"]);
  });
}
test("instruction refresh failure exits page loading and keeps an explicit retry", async ({ page }) => {
  await install(page, { owner: "mine" });
  await page.route("**/fulfillment/work-items/*/instruction", route => route.request().method() === "GET" ? route.fulfill({ status: 503, json: { ok: false } }) : route.fallback());
  await page.getByRole("button", { name: "업무 시작하기", exact: true }).click();
  await expect(page.getByTestId("page-loading-skeleton")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "다시 조회", exact: true }).first()).toBeVisible();
});

test("prework A-B-A queue navigation masks each selected read and rejects the late B response", async ({ page }) => {
  await install(page, { set: true });
  const gate = deferredRead(); let blocked = false;
  await page.route(`**/fulfillment/work-items/${secondId}/instruction`, async route => {
    blocked = true; await gate.promise; await route.fallback();
  });
  const panel = page.locator("aside").first();
  await panel.getByText("합성 품목 2", { exact: true }).click();
  await expect.poll(() => blocked).toBe(true);
  await expectOnlyPageLoading(page);
  await page.screenshot({ path: test.info().outputPath("selection-loading.png") });
  await panel.getByText("합성 품목 1", { exact: true }).click();
  await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  gate.release();
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(new RegExp(`workItemId=${id}`));
  await expect(page.getByTestId("page-loading-skeleton")).not.toBeVisible();
  await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`workItemId=${secondId}`));
  await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`workItemId=${id}`));
  await expect(page.getByTestId("fulfillment-prework")).toBeVisible();
});


test("same-patient instruction selection retains the header through one loading interval with 300ms queue latency", async ({ page }) => {
  await page.setViewportSize({ width: 1673, height: 867 });
  const { document } = await install(page, { set: true, started: true });
  const header = page.locator('[data-slot="patient-context-bar"]').first();
  await expect(header).toBeVisible();
  let queueReads = 0;
  await page.route("**/fulfillment/work-items?*", async route => {
    queueReads += 1;
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.fallback();
  });
  await page.route(`**/fulfillment/work-items/${secondId}/instruction`, async route => {
    await new Promise(resolve => setTimeout(resolve, 220));
    await route.fulfill({ json: { ok: true, document: { ...document, rootTaskId: secondId, rootOrderId: secondId, isSet: false, items: document.items.filter(item => item.id === secondId) } } });
  });
  await page.route(`**/fulfillment/work-items/${secondId}/assignees`, async route => {
    await new Promise(resolve => setTimeout(resolve, 140));
    await route.fallback();
  });
  await page.route("**/fulfillment/instruction-review?*", async route => {
    await new Promise(resolve => setTimeout(resolve, 75));
    await route.fallback();
  });
  await header.evaluate(node => {
    const samples: Array<{ header: boolean; loading: boolean }> = [];
    const state = { samples, running: true };
    Object.assign(window, { instructionSelectionTrace: state });
    const sample = () => {
      if (!state.running) return;
      const loading = node.ownerDocument.querySelector('[data-testid="page-loading-skeleton"]');
      const next = { header: node.isConnected && getComputedStyle(node).visibility === "visible", loading: Boolean(loading && getComputedStyle(loading).visibility === "visible") };
      const previous = samples.at(-1);
      if (!previous || previous.header !== next.header || previous.loading !== next.loading) samples.push(next);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.getByTestId("module-side-panel-host").getByText("합성 품목 2", { exact: true }).click();
  await expect(page.getByTestId("page-loading-skeleton")).toBeVisible();
  await expect(header).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("same-patient-loading.png") });
  await expect(page.getByTestId("page-loading-skeleton")).toHaveCount(0);
  await expect(header).toBeVisible();
  const samples = await page.evaluate(() => {
    const state = (window as unknown as { instructionSelectionTrace: { running: boolean; samples: Array<{ header: boolean; loading: boolean }> } }).instructionSelectionTrace;
    state.running = false;
    return state.samples;
  });
  expect(samples.every(sample => sample.header)).toBe(true);
  expect(samples.filter((sample, index) => sample.loading && !samples[index - 1]?.loading)).toHaveLength(1);
  expect(queueReads).toBe(0);
});


test("a different patient's instruction waits for the new header context", async ({ page }) => {
  await install(page, { set: true, started: true, differentPatient: true });
  await page.getByTestId("module-side-panel-host").getByText("합성 품목 2", { exact: true }).click();
  await expect(page.getByTestId("page-loading-skeleton")).toBeVisible();
  await expect(page.locator('[data-slot="patient-context-bar"]').first()).not.toBeVisible();
  await expect(page.getByRole("heading", { name: "조제 지시서", exact: true })).not.toBeVisible();
  await expect(page.getByTestId("page-loading-skeleton")).toHaveCount(0);
  await expect(page.locator('[data-slot="patient-context-bar"]').first()).toContainText("다른 합성 환자");
});
