import { expect, test, type Page } from "@playwright/test";

import { syntheticInstruction } from "../src/features/dispensing/instruction-fixtures";
import { SESSION_WORKSPACES_STORAGE_KEY } from "../src/features/auth/workspace-session";
import { PREPARED_EMPTY_CLINIC_WORKSPACE_ID } from "../src/lib/emr-domain/demo-workspaces";

async function grantSyntheticWorkspaceAccess(page: Page) {
  await page.addInitScript(
    ([storageKey, workspaceId]) => {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          currentWorkspaceId: workspaceId,
          workspaces: [{
            id: workspaceId,
            displayName: "합성 테스트 병원",
            representativeName: "합성 관리자",
            contactEmail: "owner@synthetic.test",
            contactPhone: null,
            subscriptionStatus: "trialing",
            createdBySessionId: "playwright-default-session",
            createdAt: "2026-10-04T00:00:00.000Z",
          }],
          memberships: [{
            id: "synthetic-membership",
            workspaceId,
            userSessionId: "playwright-default-session",
            displayName: "합성 관리자",
            email: "admin@synthetic.test",
            roles: ["hospital_admin"],
            status: "active",
            createdAt: "2026-10-04T00:00:00.000Z",
            activatedAt: "2026-10-04T00:00:00.000Z",
          }],
          invitations: [],
          updatedAt: "2026-10-04T00:00:00.000Z",
        }),
      );
    },
    [SESSION_WORKSPACES_STORAGE_KEY, PREPARED_EMPTY_CLINIC_WORKSPACE_ID],
  );
}

const screens = [
  { queueType: "dispensing", module: "dispensing", activity: "조제" },
  { queueType: "treatment", module: "dispensing", activity: "처치" },
  { queueType: "lab", module: "lab", activity: "검사" },
  { queueType: "imaging", module: "imaging", activity: "판독" },
] as const;

for (const screen of screens) {
  for (const status of ["requested", "in_progress"] as const) {
    const action = status === "requested" ? "담당 변경" : "담당 인계";

    const scenario = screen.module === "dispensing" ? `${status} instruction assignment` : action;
    test(`${screen.queueType} ${scenario} preserves loading, candidates and failed-read feedback`, async ({ page }) => {
      await grantSyntheticWorkspaceAccess(page);
      await page.route("**/*", async (route) => {
        const hostname = new URL(route.request().url()).hostname;
        if (hostname !== "127.0.0.1" && hostname !== "localhost") {
          await route.abort();
          return;
        }
        await route.fallback();
      });

      const workspaceId = PREPARED_EMPTY_CLINIC_WORKSPACE_ID;
      const workItemId = `synthetic-${screen.queueType}-${status}`;
      const awaitingClaim = screen.module === "dispensing" && status === "requested";
      const workItem = {
        workspaceId,
        id: workItemId,
        orderId: workItemId,
        encounterId: `synthetic-encounter-${screen.queueType}`,
        queueType: screen.queueType,
        status,
        requestCycle: 1,
        rowRevision: 1,
        assignedToUserId: awaitingClaim ? null : "user-tech",
        assignedToDisplayName: awaitingClaim ? null : "합성 현재 담당자",
        canManage: true,
        requestedByUserId: "user-vet",
        patientName: "합성 환자",
        guardianName: "합성 보호자",
        requesterName: "합성 수의사",
        createdAt: "2026-10-04T09:00:00.000Z",
        updatedAt: "2026-10-04T09:00:00.000Z",
        sourceSnapshot: {
          orderDisplayName: "합성 업무",
          serviceItemId: "synthetic-service",
          instruction: "합성 테스트 지시",
        },
      };
      await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items?*`, async (route) => {
        const queueType = new URL(route.request().url()).searchParams.get("queueType");
        await route.fulfill({ json: { ok: true, workItems: queueType === screen.queueType ? [workItem] : [] } });
      });

      if (screen.module === "dispensing") {
        await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}/instruction`, route => route.fulfill({
          json: { ok: true, document: { ...structuredClone(syntheticInstruction),
            rootOrderId: workItemId, rootTaskId: workItemId, isSet: false, queueType: screen.queueType,
            name: "합성 업무", mainAssigneeId: workItem.assignedToUserId,
            mainAssigneeName: workItem.assignedToDisplayName, canClaim: awaitingClaim,
            items: [{ ...syntheticInstruction.items[0], id: workItemId, orderId: workItemId, taskId: workItemId,
              name: "합성 업무", status, assigneeId: workItem.assignedToUserId, assigneeName: workItem.assignedToDisplayName }],
          } },
        }));
      }

      const reads: Array<{ pathname: string; method: string; actor: string | undefined }> = [];
      const mutations: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "PATCH" && request.url().includes("/fulfillment/")) {
          mutations.push(request.url());
        }
      });
      let releaseCandidates: (() => void) | undefined;
      await page.route(`**/api/workspaces/${workspaceId}/fulfillment/work-items/${workItemId}/assignees`, async (route) => {
        const request = route.request();
        reads.push({
          pathname: new URL(request.url()).pathname,
          method: request.method(),
          actor: request.headers()["x-clair-demo-session-user-id"],
        });
        if (reads.length === 1) {
          await new Promise<void>((resolve) => { releaseCandidates = resolve; });
          if (screen.module === "dispensing") {
            if (status === "requested") {
              await route.fulfill({ json: { ok: true, assignees: null } });
            } else {
              await route.abort("failed");
            }
            return;
          }
          await route.fulfill({ json: { ok: true, assignees: [
            { userId: "user-tech", displayName: "합성 현재 담당자" },
            { userId: "user-admin", displayName: "합성 다음 담당자", title: "합성 직책" },
          ] } });
        } else if (screen.module === "dispensing") {
          await route.fulfill({ json: { ok: true, assignees: [
            { userId: "user-tech", displayName: "합성 현재 담당자" },
            { userId: "user-admin", displayName: "합성 다음 담당자" },
          ] } });
        } else {
          await route.fulfill({ status: 503, json: { ok: false } });
        }
      });

      try {
        const selection = screen.module === "dispensing"
          ? `&workItemId=${workItemId}&queueItemId=live-fulfillment-${workItemId}&encounterId=${workItem.encounterId}`
          : "";
        await page.goto(`/w/${workspaceId}/${screen.module}?modulePanel=open&aside=closed${selection}`);
        const queueItemTestId = screen.module === "dispensing"
          ? `order-queue-item-live-fulfillment-${workItemId}`
          : `${screen.module}-queue-item-live-${screen.module}-${workItemId}`;
        if (screen.module === "dispensing") await expect(page.getByTestId(queueItemTestId)).toBeVisible();
        else await page.getByTestId(queueItemTestId).click();

        if (screen.module === "dispensing") {
          const choose = awaitingClaim
            ? page.getByRole("button", { name: "담당하기", exact: true })
            : page.getByRole("button", { name: "합성 업무 담당자 합성 현재 담당자", exact: true });
          await expect.poll(() => reads.length).toBe(1);
          expect(await choose.evaluateAll(buttons => buttons.every(button =>
            button.matches(":disabled, [aria-disabled=true]"),
          ))).toBe(true);
          releaseCandidates?.();
          const alert = page.getByRole("alert").filter({ hasText: "담당자 정보를 불러오지 못했습니다. 다시 조회해 주세요." });
          await expect(alert).toBeVisible();
          if (awaitingClaim) {
            await expect(page.getByRole("rowheader", { name: "합성 업무", exact: true })).toBeVisible();
          } else {
            await expect(page.locator(`tr[data-item="${workItemId}"]`)).toContainText("합성 업무");
          }
          await alert.getByRole("button", { name: "다시 조회", exact: true }).click();
          await expect.poll(() => reads.length).toBe(2);
          await expect(alert).toHaveCount(0);
          await expect(choose).toBeEnabled();
          if (awaitingClaim) {
            expect(mutations).toEqual([]);
            return;
          }
          await choose.click();
          const picker = page.getByTestId("emr-assignee-picker");
          await expect(picker.getByRole("option", { name: "합성 현재 담당자(나)", exact: true })).toHaveAttribute("aria-current", "true");
          await expect(picker.getByRole("option", { name: "합성 다음 담당자", exact: true })).toBeEnabled();
          await page.keyboard.press("Escape");
          expect(mutations).toEqual([]);
          return;
        }

        const openCandidates = async () => {
          await page.getByRole("button", { name: "담당자 합성 현재 담당자 변경", exact: true }).click();
        };
        await openCandidates();
        await expect(page.getByTestId("emr-assignee-picker").getByRole("status")).toHaveText("담당자 불러오는 중");
        await expect.poll(() => reads.length).toBe(1);
        releaseCandidates?.();
        const picker = page.getByTestId("emr-assignee-picker");
        // The signed-in synthetic user is listed first as "(나)"; the current assignee is marked, not disabled.
        await expect(picker.getByRole("option", { name: "합성 현재 담당자(나)", exact: true })).toHaveAttribute("aria-current", "true");
        await expect(picker.getByRole("option", { name: "합성 다음 담당자 · 합성 직책", exact: true })).toBeEnabled();
        if (status === "in_progress") {
          await picker.getByRole("option", { name: "합성 다음 담당자 · 합성 직책", exact: true }).click();
          const dialog = page.getByRole("dialog", { name: `${screen.activity} ${action}`, exact: true });
          await expect(dialog.getByRole("combobox", { name: "인계할 담당자" })).toContainText("합성 다음 담당자");
          await dialog.getByRole("textbox", { name: "인계 사유", exact: true }).fill("합성 테스트 인계");
          await expect(dialog.getByRole("button", { name: "저장", exact: true })).toBeEnabled();
          await dialog.getByRole("button", { name: "취소", exact: true }).click();
        } else {
          await page.keyboard.press("Escape");
        }
        await openCandidates();
        await expect(page.getByText("담당자 목록을 불러오지 못했습니다.", { exact: true })).toBeVisible();
        await expect(page.getByTestId("emr-assignee-picker")).toContainText("선택 가능한 담당자가 없습니다.");
        expect(mutations).toEqual([]);
      } finally {
        releaseCandidates?.();
      }
    });
  }
}
