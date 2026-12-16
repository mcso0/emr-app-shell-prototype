import { expect, test } from "@playwright/test";
import { installChartSaveSession, workspaceId as saveSessionWorkspaceId, workspaceBId as saveSessionWorkspaceBId } from "./fixtures/chart-order-save-session";
import type { Locator, Page } from "@playwright/test";
import { installShellNotificationApi } from "./support/shell-notification-api";

test.beforeEach(async ({ page }, info) => {
  if (info.title.startsWith("global notification")) {
    await installShellNotificationApi(page);
  }
});

const fullDemoQuery =
  "scenario=kong-vomit&patientId=patient-kong&encounterId=encounter-kong-260501&labResultId=lab-result-kong-cbc&imagingStudyId=imaging-kong-abdomen&invoiceId=invoice-kong-260501&modulePanel=open&aside=closed";

async function expectUrlSearchParams(page: Page, expected: Record<string, string>) {
  await expect
    .poll(() => {
      const url = new URL(page.url());

      return Object.fromEntries(
        Object.keys(expected).map((key) => [key, url.searchParams.get(key)]),
      );
    })
    .toEqual(expected);
}

async function resolveCssColor(page: Page, value: string) {
  return page.evaluate((colorValue) => {
    const probe = document.createElement("span");
    probe.style.color = colorValue;
    document.body.appendChild(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, value);
}

function expectRect(value: Awaited<ReturnType<ReturnType<Page["locator"]>["boundingBox"]>>): asserts value is NonNullable<typeof value> {
  expect(value).not.toBeNull();
}

async function expectSameCenterX(first: Locator, second: Locator) {
  await expect
    .poll(async () => {
      const firstBox = await first.boundingBox();
      const secondBox = await second.boundingBox();

      if (!firstBox || !secondBox) {
        return Number.POSITIVE_INFINITY;
      }

      return Math.abs(
        firstBox.x +
          firstBox.width / 2 -
          (secondBox.x + secondBox.width / 2),
      );
    })
    .toBeLessThanOrEqual(1);
}

async function expectHorizontalGap(page: Page, leftTestId: string, rightTestId: string, expectedGap: number) {
  const leftBox = await page.getByTestId(leftTestId).boundingBox();
  const rightBox = await page.getByTestId(rightTestId).boundingBox();

  expectRect(leftBox);
  expectRect(rightBox);
  expect(Math.round(rightBox.x - (leftBox.x + leftBox.width))).toBe(expectedGap);
}

async function waitForTestIdWidth(page: Page, testId: string, expectedWidth: number) {
  await expect
    .poll(async () => {
      const box = await page.getByTestId(testId).boundingBox();
      return box ? Math.round(box.width) : null;
    })
    .toBe(expectedWidth);
}

async function clearWorkspaceTabs(page: Page) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const resetStatus = await page.evaluate(async () => {
    const route = "/w/clair-demo/home?modulePanel=open";
    const response = await fetch("/api/workspaces/clair-demo/app-shell/workspace-tabs", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-clair-demo-session-user-id": "playwright-default-session",
      },
      body: JSON.stringify({
        activeTabId: "tab-app-shell-reset",
        tabs: [
          {
            id: "tab-app-shell-reset",
            title: "원내 현황",
            closable: false,
            history: [route],
            historyIndex: 0,
            moduleId: "home",
            surfaceType: "module",
            surfaceId: "home",
            dedupeKey: "clair-demo:module:home",
            lastRoute: route,
            updatedAt: "2026-06-25T09:00:00.000Z",
          },
        ],
      }),
    });

    return response.status;
  });
  expect(resetStatus).toBe(200);
  await page.evaluate(() => {
    window.sessionStorage.removeItem("clair-workspace-tabs:v1:clair-demo");
    window.localStorage.removeItem("clair-workspace-tabs-duplicate-warning-hidden:v1:clair-demo");
  });
}

async function mockResetWorkspaceTabsSession(page: Page) {
  const route = "/w/clair-demo/home?modulePanel=open";
  const payload = {
    ok: true,
    status: 200,
    payload: {
      activeTabId: "tab-app-shell-reset",
      tabs: [
        {
          id: "tab-app-shell-reset",
          title: "원내 현황",
          closable: false,
          history: [route],
          historyIndex: 0,
          moduleId: "home",
          surfaceType: "module",
          surfaceId: "home",
          dedupeKey: "clair-demo:module:home",
          lastRoute: route,
          updatedAt: "2026-06-25T09:00:00.000Z",
        },
      ],
    },
    enforcedBy: "workspace-tabs-session",
  };

  await page.route("**/api/workspaces/clair-demo/app-shell/workspace-tabs", async (route) => {
    const method = route.request().method();

    if (method !== "GET" && method !== "PUT") {
      await route.continue();
      return;
    }

    await route.fulfill({
      contentType: "application/json",
      json: payload,
      status: 200,
    });
  });
}

function getWorkspaceTablist(page: Page) {
  return page.getByRole("tablist", { name: "열린 업무 탭" });
}

function getNavRail(page: Page) {
  return page.getByRole("navigation");
}

async function expectActiveWorkspaceTab(page: Page, name: string) {
  await expect(getWorkspaceTablist(page).getByRole("tab", { name: new RegExp(name) })).toHaveAttribute(
    "aria-selected",
    "true",
  );
}

test("dispensing shell supports panels and drawer", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing");
  await expect(page.getByRole("heading", { name: "조제 지시서" })).toBeVisible();

  await page.getByRole("button", { name: "조제 이력 패널 열기" }).hover();
  await expect(page.locator("[data-slot='tooltip-content']").filter({ hasText: "조제 이력" })).toBeVisible();
  await page.getByRole("button", { name: "조제 이력 패널 열기" }).click();
  await expect(page.getByText("26.04.11")).toBeVisible();
  const contentAside = page.locator("[data-slot='content-aside-panel']");
  await expect(contentAside).toHaveCSS("min-width", "280px");
  await expect(contentAside).toHaveCSS("background-color", await resolveCssColor(page, "var(--emr-content-aside-bg)"));
  await expect(contentAside).toHaveCSS("padding-left", "16px");
  const historyGroupTitle = page.getByTestId("history-group-toggle-26.04.11");
  await expect(historyGroupTitle).toHaveCSS("height", "32px");
  await expect(historyGroupTitle).toHaveCSS("padding-left", "4px");
  await expect(historyGroupTitle.locator("svg").first()).toHaveCSS("width", "14px");
  const firstHistoryItem = page.locator("[data-slot='content-history-item']").first();
  await expect(firstHistoryItem).toHaveCSS("border-radius", "6px");
  await expect(firstHistoryItem).toHaveCSS("padding-top", "4px");
  await expect(firstHistoryItem.locator("svg").first()).toHaveCSS("width", "12px");

  await page.getByRole("button", { name: "조제 이력 패널 접기" }).click();
  await page.getByTestId("order-row-section-0-o-10023").click({ position: { x: 100, y: 20 } });
  await expect(page.getByText("상세 정보")).toBeVisible();
  await expect(page.locator('input[value="Atorvastatin 20mg"]')).toBeVisible();

  await expect(page.getByRole("button", { name: "상세 닫기" })).toBeVisible();

  await page.getByTestId("order-queue-item-dispensing-queue-1").click();
  await expect(page.getByRole("heading", { name: "처치 지시서" })).toBeVisible();
  const treatmentHistoryCloseButton = page.getByRole("button", { name: "처치 이력 패널 접기" });
  if (await treatmentHistoryCloseButton.count()) {
    await treatmentHistoryCloseButton.click();
  }
  await page.getByRole("button", { name: "처치 이력 패널 열기" }).hover();
  await expect(page.locator("[data-slot='tooltip-content']").filter({ hasText: "처치 이력" })).toBeVisible();
});

test("legacy chart route opens treatment shell without tab sync loop", async ({ page }) => {
  await page.goto("/w/clair-demo/chart");

  await expect(page.getByTestId("module-side-panel-title")).toHaveText("진료/차트");
  await expect(page.getByRole("tab", { name: "기본 S/O" })).toBeVisible();
  await expect(page).toHaveURL(/modulePanel=open/);
  await expect(page).not.toHaveURL(/right=/);
});

test("global command palette searches and opens patient context", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  await page.getByRole("button", { name: "전역 통합 검색 열기" }).click();
  await expect(page.getByRole("dialog", { name: "통합 검색과 빠른 실행" })).toBeVisible();
  await expect(page.getByText("빠른 실행", { exact: true })).toBeVisible();

  await page.getByRole("textbox", { name: "통합 검색" }).fill("콩이");
  const patientResult = page.getByRole("button", { name: /콩이.*환자/ });
  await expect(patientResult).toBeVisible();
  await patientResult.click();

  await expect(page).toHaveURL(/drawer=reception-patient%3Apatient-kong/);
  await expect(page.getByRole("heading", { name: "환자 정보", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "환자 정보", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("global command palette opens patient guardian registration from any workspace module", async ({
  page,
}) => {
  await mockResetWorkspaceTabsSession(page);
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/billing?modulePanel=open&aside=closed");

  await page.getByRole("button", { name: "전역 통합 검색 열기" }).click();
  await page.locator("#command-result-action-register-patient").click();

  await expect(page.getByRole("heading", { name: "신규 등록" })).toBeVisible();
  await expect(page.getByText("환자/보호자 모두 신규 등록")).toBeVisible();
  await expect(page).toHaveURL(/\/w\/clair-demo\/billing\?modulePanel=open&aside=closed/);
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("heading", { name: "신규 보호자 등록" })).toBeVisible();
  await expect(page.getByRole("button", { name: "이전" })).toBeVisible();
  await page.getByRole("button", { name: "이전" }).click();
  await expect(page.getByRole("heading", { name: "신규 등록" })).toBeVisible();
});

test("global command palette opens new reception drawer from any workspace module", async ({
  page,
}) => {
  await mockResetWorkspaceTabsSession(page);
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/billing?modulePanel=open&aside=closed&right=open");

  await page.getByRole("button", { name: "전역 통합 검색 열기" }).click();
  await page.locator("#command-result-action-new-reception").click();

  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/w/clair-demo/billing");
  const drawer = page.getByTestId("workspace-drawer");
  await expect(drawer).toContainText("접수 생성");
  await expect(page.getByTestId("walk-in-reception-dialog")).toBeVisible();
  await expect(drawer).toHaveCSS("z-index", "40");
  await expect(page.locator(".emr-workspace-rightpanel-responsive")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(drawer).toHaveCSS("background-color", "rgb(255, 255, 255)");

  await expect
    .poll(async () => {
      const drawerBox = await drawer.boundingBox();
      const frameBox = await page.getByTestId("workspace-frame").boundingBox();

      if (!drawerBox || !frameBox) {
        return Number.POSITIVE_INFINITY;
      }

      return Math.abs(
        Math.round(drawerBox.x + drawerBox.width - (frameBox.x + frameBox.width)),
      );
    })
    .toBeLessThanOrEqual(1);

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const drawerElement = document.querySelector("[data-testid='workspace-drawer']");
        const rightPanelElement = document.querySelector(".emr-workspace-rightpanel-responsive");

        if (!drawerElement || !rightPanelElement) {
          return false;
        }

        const panelRect = rightPanelElement.getBoundingClientRect();
        const topElement = document.elementFromPoint(panelRect.right - 12, panelRect.top + 64);

        return topElement ? drawerElement.contains(topElement) : false;
      }),
    )
    .toBe(true);
});

test("global command palette renders Cheongdam API-backed search results", async ({ page }) => {
  const workspaceId = "workspace-clair-cheongdam";
  await page.route(`**/api/workspaces/${workspaceId}/command/search?**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        query: "해피",
        filter: "all",
        enforcedBy: "command-search",
        sourceState: { patientGuardian: "ready", reception: "ready", staff: "ready" },
        results: [
          {
            id: "patient-patient-cheongdam-happy",
            kind: "patient",
            title: "해피",
            subtitle: "CD-P-0001 · 말티즈 · 박보호 · 010-4911-0001",
            badge: "환자",
            href: `/w/${workspaceId}/reception?modulePanel=open&patientId=patient-cheongdam-happy&drawer=reception-patient%3Apatient-cheongdam-happy`,
            lookupItem: {
              patient: {
                id: "patient-cheongdam-happy",
                workspaceId,
                patientNo: "CD-P-0001",
                name: "해피",
                species: "dog",
                breed: "말티즈",
                sex: "female",
                neutered: true,
                handlingCautionLocked: true,
                status: "active",
                createdAt: "2026-07-05T09:00:00+09:00",
                updatedAt: "2026-07-05T09:00:00+09:00",
              },
              primaryGuardian: {
                id: "guardian-cheongdam-protector",
                workspaceId,
                name: "박보호",
                mobilePhone: "010-4911-0001",
                createdAt: "2026-07-05T09:00:00+09:00",
                updatedAt: "2026-07-05T09:00:00+09:00",
              },
            },
          },
        ],
      }),
    });
  });

  await page.goto(`/w/${workspaceId}/home?modulePanel=open`);
  await page.getByRole("button", { name: "전역 통합 검색 열기" }).click();
  await page.getByRole("textbox", { name: "통합 검색" }).fill("해피");

  const patientResult = page.getByRole("button", { name: /해피.*환자/ });
  await expect(patientResult).toBeVisible();
  await patientResult.click();

  await expect(page).toHaveURL(/drawer=reception-patient%3Apatient-cheongdam-happy/);
  await expect(page).not.toHaveURL(/patient-kong/);
});

test("global command palette shows loading instead of empty while Cheongdam search is pending", async ({
  page,
}) => {
  const workspaceId = "workspace-clair-cheongdam";
  let releaseSearch: () => void = () => {};
  const pendingSearch = new Promise<void>((resolve) => {
    releaseSearch = resolve;
  });

  await page.route(`**/api/workspaces/${workspaceId}/command/search?**`, async (route) => {
    await pendingSearch;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        query: "초",
        filter: "all",
        enforcedBy: "command-search",
        sourceState: { patientGuardian: "ready", reception: "ready", staff: "ready" },
        results: [
          {
            id: "staff-user-cheongdam-vet",
            kind: "staff",
            title: "초진수",
            subtitle: "수의사 · 진료팀",
            badge: "구성원",
            href: `/w/${workspaceId}/hospital-admin?modulePanel=open&section=members`,
          },
        ],
      }),
    });
  });

  await page.goto(`/w/${workspaceId}/home?modulePanel=open`);
  await page.getByRole("button", { name: "전역 통합 검색 열기" }).click();
  await page.getByRole("textbox", { name: "통합 검색" }).fill("초");

  await expect(page.getByText("검색 중")).toBeVisible();
  await expect(page.getByText("검색 결과가 없습니다.")).toHaveCount(0);

  releaseSearch();
  await expect(page.getByRole("button", { name: /초진수.*구성원/ })).toBeVisible();
});

test("global command palette opens today's reception schedule", async ({
  page,
}) => {
  await page.goto("/w/clair-demo/billing?modulePanel=open&aside=closed");

  await page.getByRole("button", { name: "전역 통합 검색 열기" }).click();
  await page.locator("#command-result-action-today-appointments").click();

  await expect(page).toHaveURL(
    /\/w\/clair-demo\/reception\?modulePanel=open&date=2026-05-01/,
  );
  await expect(
    page.getByRole("button", { name: "오늘 26.05.01 (금) 선택됨" }),
  ).toBeVisible();
});

test("global notification bell opens right drawer with badge policy count", async ({ page }) => {
  const notificationRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/workspaces/clair-demo/notifications")) {
      notificationRequests.push(`${request.method()} ${url.pathname}${url.search}`);
    }
  });

  await page.goto("/w/clair-demo/reception?modulePanel=open");

  const notificationButton = page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ });
  await expect(notificationButton).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("global-notification-badge")).toHaveText("7");
  await expect
    .poll(() =>
      notificationRequests.filter((entry) =>
        entry.includes("GET /api/workspaces/clair-demo/notifications?filter=snapshot"),
      ).length,
    )
    .toBe(1);
  expect(
    notificationRequests.some((entry) =>
      entry.includes("GET /api/workspaces/clair-demo/notifications?filter=all"),
    ),
  ).toBe(false);
  expect(
    notificationRequests.some((entry) =>
      entry.includes("GET /api/workspaces/clair-demo/notifications?filter=archived"),
    ),
  ).toBe(false);

  await notificationButton.click();

  const drawer = page.getByRole("dialog", { name: "알림" });
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("중요 알림 7개 · 안 읽음 9개");
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("안 읽음 9");
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("중요 7");
  await expect(drawer.getByTestId("global-notification-drawer-list")).toContainText("두부 처방 조제가 완료되었습니다");
  await expect(drawer.getByTestId("global-notification-drawer-list")).toContainText("보리 CBC 검체 재확인을 진행해 주세요");
  await expect(drawer.getByTestId("global-notification-drawer-list")).toContainText("루루 수액 처치가 완료되었습니다");
  await expect(drawer.getByTestId("global-notification-drawer-list")).toContainText("토리 FUJI DRI-CHEM 결과가 도착했습니다");
  await expect(drawer.getByTestId("global-notification-drawer-list")).toContainText("감자 수납 준비가 완료되었습니다");
  await expect(drawer.locator('[data-testid^="global-notification-row-"]')).toHaveCount(9);
  await expect(page).toHaveURL(/\/w\/clair-demo\/reception\?modulePanel=open/);

  await drawer.getByRole("radio", { name: "중요 7" }).click();
  await expect(drawer.getByTestId("global-notification-drawer-list")).not.toContainText(
    "두부 처방 조제가 완료되었습니다"
  );

  await drawer.getByRole("button", { name: "알림 닫기" }).click();
  await expect(drawer).toBeHidden();
  await expect(notificationButton).toHaveAttribute("aria-expanded", "false");
});

test("global notification drawer supports read, archive, and restore triage states", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ }).click();
  const drawer = page.getByRole("dialog", { name: "알림" });
  const urgentRow = drawer.getByTestId("global-notification-row-notif-order-urgent-handoff-kong-cbc");

  await expect(urgentRow).toHaveAttribute("data-notification-state", "unread");
  await urgentRow.getByRole("button", { name: "콩이 CBC 재확인이 필요합니다 읽음 처리" }).click();

  await expect(urgentRow).toHaveAttribute("data-notification-state", "read");
  await expect(drawer).toContainText("중요 알림 6개 · 안 읽음 8개");
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("안 읽음 8");

  await urgentRow.getByRole("button", { name: "콩이 CBC 재확인이 필요합니다 보관" }).click();
  await expect(drawer.getByTestId("global-notification-drawer-list")).not.toContainText(
    "콩이 CBC 재확인이 필요합니다"
  );
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("보관 2");

  await drawer.getByRole("radio", { name: "보관 2" }).click();
  await expect(urgentRow).toHaveAttribute("data-notification-archived", "true");
  await urgentRow.getByRole("button", { name: "콩이 CBC 재확인이 필요합니다 보관 해제" }).click();

  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("보관 1");
  await drawer.getByRole("radio", { name: "전체", exact: true }).click();
  await expect(urgentRow).toHaveAttribute("data-notification-archived", "false");
  await expect(urgentRow).toHaveAttribute("data-notification-state", "read");

  await drawer.getByRole("button", { name: "알림 닫기" }).click();
  await expect(page.getByRole("button", { name: /알림 센터 열기, 중요 알림 6개/ })).toBeVisible();
  await expect(page.getByTestId("global-notification-badge")).toHaveText("6");
});

test("global notification drawer all-read action clears badge-count notifications without archiving rows", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ }).click();
  const drawer = page.getByRole("dialog", { name: "알림" });

  await drawer.getByRole("button", { name: "전체 읽음" }).click();

  await expect(drawer).toContainText("중요 알림 0개 · 안 읽음 0개");
  await expect(drawer.locator('[data-testid^="global-notification-row-"]')).toHaveCount(9);
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("안 읽음 0");
  // 중요 counts unread badge notifications, so it matches the cleared bell badge.
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toContainText("중요 0");
  await expect(drawer.getByTestId("global-notification-drawer-list")).toContainText("두부 처방 조제가 완료되었습니다");
  await expect(drawer.getByRole("button", { name: "전체 읽음" })).toBeDisabled();

  await drawer.getByRole("button", { name: "알림 닫기" }).click();
  await expect(page.getByTestId("global-notification-badge")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "알림 센터 열기" })).toBeVisible();
});

test("global notification drawer persists API read and archive state for the current demo browser session", async ({ page }) => {
  const urgentNotificationId = "notif-order-urgent-handoff-kong-cbc";
  const notificationRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/workspaces/clair-demo/notifications")) {
      notificationRequests.push(`${request.method()} ${url.pathname}${url.search}`);
    }
  });

  await page.goto("/w/clair-demo/reception?modulePanel=open");
  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ }).click();
  const drawer = page.getByRole("dialog", { name: "알림" });
  const urgentRow = drawer.getByTestId(`global-notification-row-${urgentNotificationId}`);

  // Internal storage notes are not shown to clinic staff.
  await expect(drawer.getByTestId("global-notification-state-notice")).toHaveCount(0);

  await urgentRow.getByRole("button", { name: "콩이 CBC 재확인이 필요합니다 읽음 처리" }).click();
  await expect
    .poll(() =>
      notificationRequests.some((entry) =>
        entry.includes(`POST /api/workspaces/clair-demo/notifications/${urgentNotificationId}/read`),
      ),
    )
    .toBe(true);
  await urgentRow.getByRole("button", { name: "콩이 CBC 재확인이 필요합니다 보관" }).click();
  await expect
    .poll(() =>
      notificationRequests.some((entry) =>
        entry.includes(`POST /api/workspaces/clair-demo/notifications/${urgentNotificationId}/archive`),
      ),
    )
    .toBe(true);

  await expect
    .poll(() =>
      page.evaluate(() => ({
        archived: window.localStorage.getItem("clair.notifications.v0.archive"),
        read: window.localStorage.getItem("clair.notifications.v0.read"),
      })),
    )
    .toEqual({ archived: null, read: null });

  await page.reload();
  await expect(page.getByRole("button", { name: /알림 센터 열기, 중요 알림 6개/ })).toBeVisible();
  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 6개/ }).click();

  await drawer.getByRole("radio", { name: "보관 2" }).click();
  await expect(urgentRow).toHaveAttribute("data-notification-state", "read");
  await expect(urgentRow).toHaveAttribute("data-notification-archived", "true");
});

test("global notification source action navigates the current tab to the source workflow", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ }).click();
  const drawer = page.getByRole("dialog", { name: "알림" });
  const labResultRow = drawer.getByTestId("global-notification-row-notif-lab-result-kong");

  await labResultRow.getByRole("button", { name: "검사 결과 열기" }).click();

  await expect(page).toHaveURL(/\/w\/clair-demo\/lab\?modulePanel=open&labResultId=lab-result-kong-cbc/);
  await expect(drawer).toBeHidden();
});

test("global notification source action confirms before leaving dirty work", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          typeof (window as Window & { __clairSetNotificationNavigationDirty?: (dirty: boolean) => void })
            .__clairSetNotificationNavigationDirty,
      ),
    )
    .toBe("function");
  await page.evaluate(() =>
    (window as Window & { __clairSetNotificationNavigationDirty?: (dirty: boolean) => void })
      .__clairSetNotificationNavigationDirty?.(true),
  );

  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ }).click();
  const drawer = page.getByRole("dialog", { name: "알림" });
  const labResultRow = drawer.getByTestId("global-notification-row-notif-lab-result-kong");

  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toBe("작업 중인 내용이 저장되지 않을 수 있습니다. 이동하시겠습니까?");
    await dialog.dismiss();
  });
  await labResultRow.getByRole("button", { name: "검사 결과 열기" }).click();

  await expect(page).toHaveURL(/\/w\/clair-demo\/reception\?modulePanel=open/);
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("중요 알림 7개 · 안 읽음 9개");

  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toBe("작업 중인 내용이 저장되지 않을 수 있습니다. 이동하시겠습니까?");
    await dialog.accept();
  });
  await labResultRow.getByRole("button", { name: "검사 결과 열기" }).click();

  await expect(page).toHaveURL(/\/w\/clair-demo\/lab\?modulePanel=open&labResultId=lab-result-kong-cbc/);
  await expect(drawer).toBeHidden();
});

test("global notification source action shows fallback detail when source is missing", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  await page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ }).click();
  const drawer = page.getByRole("dialog", { name: "알림" });
  const deviceResultRow = drawer.getByTestId("global-notification-row-notif-device-result-tori-fuji");

  await deviceResultRow.getByRole("button", { name: "장비 결과 열기" }).click();

  await expect(page).toHaveURL(/\/w\/clair-demo\/reception\?modulePanel=open/);
  await expect(drawer.getByTestId("global-notification-fallback-detail")).toBeVisible();
  await expect(drawer.getByTestId("global-notification-fallback-detail")).toContainText(
    "원본 업무 화면을 열 수 없습니다"
  );
  await expect(drawer.getByTestId("global-notification-fallback-detail")).toContainText(
    "연결된 업무를 찾을 수 없습니다"
  );
  await expect(drawer.getByTestId("global-notification-fallback-detail")).toContainText(
    "토리 FUJI DRI-CHEM 결과가 도착했습니다"
  );
  await expect(drawer).toContainText("중요 알림 6개 · 안 읽음 8개");
});

test("global notification drawer fits narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  const bell = page.getByRole("button", { name: /알림 센터 열기, 중요 알림 7개/ });
  await expect(bell).toBeVisible();
  // Mobile navigation is modal; dismiss it before opening a separate drawer.
  await page.keyboard.press("Escape");
  await bell.click();

  const drawer = page.getByRole("dialog", { name: "알림" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: "알림 닫기" })).toBeVisible();
  await expect(drawer.getByRole("radiogroup", { name: "알림 필터" })).toBeVisible();
  await expect(drawer.getByText("콩이 CBC 재확인이 필요합니다")).toBeVisible();

  const drawerBox = await drawer.boundingBox();
  expectRect(drawerBox);
  expect(Math.round(drawerBox.x)).toBeGreaterThanOrEqual(0);
  expect(Math.round(drawerBox.width)).toBeLessThanOrEqual(390);
});

test("app shell renders workspace switcher in the navigation column when module panel is open", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  const tabsBar = page.getByTestId("workspace-tabs-bar");
  const navigationColumn = page.getByTestId("shell-navigation-column");
  const modulePanelArea = page.getByTestId("module-panel-area");
  const workspaceArea = page.getByTestId("shell-workspace-area");
  const workspaceSwitcher = page.getByTestId("workspace-switcher");
  const miniCalendar = page.getByTestId("side-panel-mini-calendar");

  await expect(tabsBar.getByRole("button", { name: "clair-demo 워크스페이스 선택" })).toHaveCount(0);
  await expect(navigationColumn.getByRole("button", { name: "clair-demo 워크스페이스 선택" })).toBeVisible();
  await expect(workspaceSwitcher.getByText("VIP 동물의료센터 청담점")).toBeVisible();
  await expect(page.getByRole("button", { name: "사이드 패널 접기", exact: true })).toBeVisible();

  await expectHorizontalGap(page, "shell-navigation-column", "shell-workspace-area", 10);

  const tabsBox = await tabsBar.boundingBox();
  const navigationBox = await navigationColumn.boundingBox();
  const modulePanelBox = await modulePanelArea.boundingBox();
  const workspaceBox = await workspaceArea.boundingBox();
  const switcherBox = await workspaceSwitcher.boundingBox();
  const switcherMark = workspaceSwitcher.locator('[data-slot="workspace-switcher-mark"]');
  const switcherLabel = workspaceSwitcher.locator('[data-slot="workspace-switcher-label"]');
  const switcherChevron = workspaceSwitcher.locator(":scope > svg");

  expectRect(tabsBox);
  expectRect(navigationBox);
  expectRect(modulePanelBox);
  expectRect(workspaceBox);
  expectRect(switcherBox);
  expect(tabsBox.y).toBe(switcherBox.y);
  expect(Math.round(tabsBox.height)).toBe(32);
  expect(Math.round(switcherBox.height)).toBe(32);
  expect(Math.round(switcherBox.width)).toBeGreaterThanOrEqual(192);
  const moduleSidePanelWidth = await miniCalendar.evaluate((element) => {
    const panel = element.closest("[class*='group/emr-subpanel']");
    return panel ? Math.round(panel.getBoundingClientRect().width) : null;
  });
  const miniCalendarBox = await miniCalendar.boundingBox();
  expect(moduleSidePanelWidth).toBe(288);
  expectRect(miniCalendarBox);
  expect(Math.round(miniCalendarBox.width)).toBe(288);
  await expect(switcherLabel).not.toHaveCSS("text-overflow", "ellipsis");
  await expect(switcherLabel).toHaveText("VIP 동물의료센터 청담점");
  await expect(switcherLabel).toHaveAttribute("aria-hidden", "false");
  await expect(workspaceSwitcher).toHaveCSS("font-size", "14px");
  await expect(workspaceSwitcher).toHaveCSS("background-color", await resolveCssColor(page, "var(--emr-workspace-button-bg)"));
  await expect(workspaceSwitcher).toHaveCSS("border-color", await resolveCssColor(page, "var(--emr-workspace-button-border)"));
  await expect(switcherMark).toHaveCSS("width", "18px");
  await expect(switcherMark).toHaveCSS("height", "18px");
  await expect(switcherChevron).toHaveCSS("width", "16px");
  await expect(switcherChevron).toHaveCSS("height", "16px");
  await expect
    .poll(async () => {
      const buttonBox = await workspaceSwitcher.boundingBox();
      const markBox = await switcherMark.boundingBox();
      const chevronBox = await switcherChevron.boundingBox();
      if (!buttonBox || !markBox || !chevronBox) return null;
      return {
        left: Math.round(markBox.x - buttonBox.x),
        right: Math.round(buttonBox.x + buttonBox.width - (chevronBox.x + chevronBox.width)),
      };
    })
    .toEqual({ left: 7, right: 7 });
  expect(switcherBox.width).toBeLessThan(navigationBox.width);
  expect(workspaceBox.y - (tabsBox.y + tabsBox.height)).toBe(10);
  expect(modulePanelBox.y - (switcherBox.y + switcherBox.height)).toBe(10);
  expect(modulePanelBox.height).toBe(workspaceBox.height);
});

test("shared side-panel header uses the 56px frame with horizontal-only inset", async ({ page }) => {
  await page.goto("/w/clair-demo/lab?modulePanel=open&aside=closed&right=closed");

  const collapseButton = page.getByRole("button", { name: "사이드 패널 접기", exact: true });
  const header = collapseButton.locator("..");

  await expect(header).toHaveCSS("height", "56px");
  await expect(header).toHaveCSS("padding-top", "0px");
  await expect(header).toHaveCSS("padding-right", "16px");
  await expect(header).toHaveCSS("padding-bottom", "0px");
  await expect(header).toHaveCSS("padding-left", "16px");
});

test("workspace switcher reads persisted workspace display name from server list", async ({ page }) => {
  let logoRevision = 4;
  let logoUrl = "/clair-logo-mark.svg";

  await page.route("**/api/workspaces", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        workspaces: [
          {
            id: "persisted-hanbit",
            displayName: "Persisted Hanbit Animal Hospital",
            membershipId: "membership-persisted-hanbit",
            roles: ["hospital_admin"],
            status: "active",
            logo: {
              revision: logoRevision,
              url: logoUrl,
            },
          },
        ],
        enforcedBy: "workspace-membership-reader",
      }),
    });
  });

  await page.goto("/w/persisted-hanbit/reception?modulePanel=open");

  await expect(page.getByTestId("workspace-switcher")).toContainText(
    "Persisted Hanbit Animal Hospital"
  );
  await expect(
    page
      .getByTestId("workspace-switcher")
      .locator('[data-slot="workspace-switcher-logo-image"]')
  ).toHaveAttribute("src", "/clair-logo-mark.svg");

  logoRevision = 5;
  logoUrl = "/pwa-icon-192.png";
  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("clair.workspaceIdentity.changed", {
        detail: { workspaceId: "persisted-hanbit" },
      })
    );
  });
  await expect(
    page
      .getByTestId("workspace-switcher")
      .locator('[data-slot="workspace-switcher-logo-image"]')
  ).toHaveAttribute("src", "/pwa-icon-192.png");
});

test("workspace switcher lists active memberships and changes workspace without carrying clinical context", async ({
  page,
}) => {
  const workspaces = buildWorkspaceSwitcherFixture();

  await page.route("**/api/workspaces", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        workspaces,
        enforcedBy: "workspace-membership-reader",
      }),
    });
  });

  await page.goto(
    "/w/clair-demo/treatment?modulePanel=open&aside=closed&encounterId=encounter-kong-260501"
  );
  await page.getByTestId("workspace-switcher").click();

  const popover = page.getByTestId("workspace-switcher-popover");
  await expect(popover).toBeVisible();
  await expect(popover.locator('[data-testid^="workspace-switcher-option-"]')).toHaveCount(6);
  await expect(popover).not.toContainText("활성 멤버십");
  await expect(
    popover.getByTestId("workspace-switcher-option-clair-demo")
  ).toHaveAttribute("aria-current", "true");

  const search = popover.getByRole("combobox", { name: "워크스페이스 검색" });
  await expect(search).toBeVisible();
  await search.fill("한빛");
  // Wait for the first clinical route response from Next's local dev server.
  const workspaceNavigation = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/w/workspace-hanbit/treatment" && response.ok();
  });
  await popover.getByTestId("workspace-switcher-option-workspace-hanbit").click();
  await workspaceNavigation;

  await expect(page).toHaveURL(/\/w\/workspace-hanbit\/treatment\?/);
  const targetUrl = new URL(page.url());
  expect(targetUrl.searchParams.get("modulePanel")).toBe("open");
  expect(targetUrl.searchParams.get("aside")).toBe("closed");
  expect(targetUrl.searchParams.has("encounterId")).toBe(false);
});

test("workspace switcher retries a failed membership list read", async ({ page }) => {
  let shouldFail = true;

  await page.route("**/api/workspaces", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }

    if (shouldFail) {
      await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        workspaces: buildWorkspaceSwitcherFixture().slice(0, 2),
        enforcedBy: "workspace-membership-reader",
      }),
    });
  });

  await page.goto("/w/clair-demo/reception?modulePanel=open");
  await page.getByTestId("workspace-switcher").click();

  const popover = page.getByTestId("workspace-switcher-popover");
  await expect(popover.getByText("저장된 목록을 표시하고 있습니다.")).toBeVisible();

  shouldFail = false;
  await popover.getByRole("button", { name: "다시 시도" }).click();
  await expect(
    popover.getByTestId("workspace-switcher-option-workspace-hanbit")
  ).toBeVisible();
  await expect(popover.getByText("저장된 목록을 표시하고 있습니다.")).toHaveCount(0);
});

test("workspace switcher confirms before leaving unsaved work", async ({ page }) => {
  const session = await installChartSaveSession(page, { includeSecondWorkspace: true });
  await session.goto();
  await session.pauseReadyClock();
  await expect
    .poll(() =>
      page.evaluate(
        () => typeof window.__clairSetNotificationNavigationDirty,
      ),
    )
    .toBe("function");
  await page.evaluate(() => {
    window.__clairSetNotificationNavigationDirty?.(true);
  });

  await page.getByTestId("workspace-switcher").click();
  await page
    .getByTestId(`workspace-switcher-option-${saveSessionWorkspaceBId}`)
    .click();

  const dialog = page.getByRole("dialog", { name: "워크스페이스를 전환하시겠습니까?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "계속 작성" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${saveSessionWorkspaceId}/treatment`));

  await page.getByTestId("workspace-switcher").click();
  await page
    .getByTestId(`workspace-switcher-option-${saveSessionWorkspaceBId}`)
    .click();
  await dialog.getByRole("button", { name: "저장하지 않고 전환" }).click();

  await expect(page).toHaveURL(new RegExp(`/w/${saveSessionWorkspaceBId}/treatment\\?`));
  session.assertNoUnexpectedTraffic();
});

test("workspace switcher popover stays inside a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/workspaces", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        workspaces: buildWorkspaceSwitcherFixture().slice(0, 2),
        enforcedBy: "workspace-membership-reader",
      }),
    });
  });

  // An open compact side panel is a modal sheet; test the accessible rail state.
  await page.goto("/w/clair-demo/reception?modulePanel=closed");
  await expect(page.getByTestId("module-side-panel-host")).toHaveAttribute("data-panel-mode", "hidden");
  await page.getByTestId("workspace-switcher").click();

  const popover = page.getByTestId("workspace-switcher-popover");
  await expect(popover).toBeVisible();
  const box = await popover.boundingBox();
  expectRect(box);
  expect(Math.round(box.x)).toBeGreaterThanOrEqual(0);
  expect(Math.round(box.x + box.width)).toBeLessThanOrEqual(390);
  expect(Math.round(box.width)).toBeLessThanOrEqual(370);
});

test("workspace switcher sends a non-admin target membership to workspace home", async ({
  page,
}) => {
  await page.route("**/api/workspaces", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        workspaces: buildWorkspaceSwitcherFixture().slice(0, 2),
        enforcedBy: "workspace-membership-reader",
      }),
    });
  });

  await page.goto("/w/clair-demo/orders?modulePanel=open&section=settings");
  await page.getByTestId("workspace-switcher").click();
  await page
    .getByTestId("workspace-switcher-option-workspace-hanbit")
    .click();

  await expect(page).toHaveURL(/\/w\/workspace-hanbit\/home\?modulePanel=open/);
  expect(new URL(page.url()).searchParams.has("section")).toBe(false);
});

test("app shell keeps compact workspace switcher and nav rail visible on narrow viewports", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/w/clair-demo/reception?modulePanel=closed");
  await expect(page.getByTestId("module-side-panel-host")).toHaveAttribute("data-panel-mode", "hidden");

  const navigationColumn = page.getByTestId("shell-navigation-column");
  const workspaceArea = page.getByTestId("shell-workspace-area");
  const workspaceSwitcher = page.getByTestId("workspace-switcher");
  const modulePanelArea = page.getByTestId("module-panel-area");
  const navRail = getNavRail(page);
  const navRailContent = navRail.locator(":scope > div").first();

  await expect(navigationColumn).toBeVisible();
  await expect(workspaceSwitcher).toBeVisible();
  await expect(workspaceSwitcher.getByText("VIP 동물의료센터 청담점")).toBeHidden();
  await expect(getNavRail(page).getByRole("link", { name: "홈 화면", exact: true })).toBeVisible();
  await expect(page.getByTestId("module-side-panel-title")).toBeHidden();
  await expectHorizontalGap(page, "shell-navigation-column", "shell-workspace-area", 10);

  const navigationBox = await navigationColumn.boundingBox();
  const switcherBox = await workspaceSwitcher.boundingBox();
  const modulePanelBox = await modulePanelArea.boundingBox();
  const workspaceBox = await workspaceArea.boundingBox();
  const navRailBox = await navRail.boundingBox();

  expectRect(navigationBox);
  expectRect(switcherBox);
  expectRect(modulePanelBox);
  expectRect(workspaceBox);
  expectRect(navRailBox);
  expect(Math.round(navRailBox.width)).toBe(52);
  await expect(navRail).toHaveCSS("padding", "10px");
  await expect(navRailContent).toHaveCSS("gap", "10px");
  expect(Math.round(navigationBox.width)).toBe(52);
  expect(Math.round(switcherBox.width)).toBe(52);
  expect(Math.round(switcherBox.height)).toBe(32);
  expect(Math.round(modulePanelBox.width)).toBe(52);
  expect(workspaceBox.width).toBeGreaterThan(300);
});

function buildWorkspaceSwitcherFixture() {
  return [
    {
      id: "clair-demo",
      displayName: "VIP 동물의료센터 청담점",
      membershipId: "membership-clair-demo",
      roles: ["hospital_admin"],
      status: "active",
    },
    {
      id: "workspace-hanbit",
      displayName: "한빛동물병원",
      membershipId: "membership-workspace-hanbit",
      roles: ["vet"],
      status: "active",
    },
    {
      id: "workspace-pureun",
      displayName: "푸른동물의료센터",
      membershipId: "membership-workspace-pureun",
      roles: ["front_desk"],
      status: "active",
    },
    {
      id: "workspace-bom",
      displayName: "봄동물병원",
      membershipId: "membership-workspace-bom",
      roles: ["technician"],
      status: "active",
    },
    {
      id: "workspace-on",
      displayName: "온동물의료센터",
      membershipId: "membership-workspace-on",
      roles: ["vet"],
      status: "active",
    },
    {
      id: "workspace-dam",
      displayName: "담동물병원",
      membershipId: "membership-workspace-dam",
      roles: ["front_desk"],
      status: "active",
    },
  ];
}

test("app shell collapses workspace switcher with the navigation column", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=closed");
  await waitForTestIdWidth(page, "shell-navigation-column", 52);

  const navigationColumn = page.getByTestId("shell-navigation-column");
  const workspaceSwitcher = page.getByTestId("workspace-switcher");
  const workspaceMark = workspaceSwitcher.locator('[data-slot="workspace-switcher-mark"]');
  const workspaceLabel = workspaceSwitcher.locator('[data-slot="workspace-switcher-label"]');
  const workspaceChevron = workspaceSwitcher.locator(":scope > svg");

  await expect(workspaceSwitcher).toBeVisible();
  await expect(workspaceLabel).toHaveCount(0);
  await expect(workspaceChevron).toBeVisible();
  await expect(page.getByRole("button", { name: "사이드 패널 펼치기" })).toBeVisible();
  await expectHorizontalGap(page, "shell-navigation-column", "shell-workspace-area", 10);

  const navigationBox = await navigationColumn.boundingBox();
  const switcherBox = await workspaceSwitcher.boundingBox();
  const markBox = await workspaceMark.boundingBox();

  expectRect(navigationBox);
  expectRect(switcherBox);
  expectRect(markBox);
  expect(Math.round(navigationBox.width)).toBe(52);
  expect(Math.round(switcherBox.width)).toBe(52);
  expect(Math.round(switcherBox.height)).toBe(32);
  expect(Math.round(markBox.width)).toBe(18);
  await expect(workspaceChevron).toHaveCSS("width", "16px");
  await expect(workspaceChevron).toHaveCSS("height", "16px");
  const chevronBox = await workspaceChevron.boundingBox();
  expectRect(chevronBox);
  expect(Math.round(markBox.x - switcherBox.x)).toBe(7);
  expect(Math.round(switcherBox.x + switcherBox.width - (chevronBox.x + chevronBox.width))).toBe(7);
});

test("workspace switcher label restores its motion state when the module panel reopens", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open");

  const workspaceSwitcher = page.getByTestId("workspace-switcher");
  const workspaceLabel = workspaceSwitcher.locator('[data-slot="workspace-switcher-label"]');
  const workspaceLabelContent = workspaceSwitcher.locator('[data-slot="workspace-switcher-label-content"]');
  const collapseButton = page.getByRole("button", { name: "사이드 패널 접기", exact: true });

  await expect(workspaceLabel).toHaveAttribute("aria-hidden", "false");
  await expect(workspaceLabelContent).toHaveCSS("filter", "blur(0px)");
  await expect(workspaceLabelContent).toHaveCSS("opacity", "1");

  await collapseButton.click();
  await expect(page).toHaveURL(/modulePanel=closed/);
  await expect(workspaceLabel).toHaveCount(0);

  await page.getByRole("button", { name: "사이드 패널 펼치기" }).click();
  await expect(page).toHaveURL(/modulePanel=open/);
  await expect(workspaceLabel).toHaveAttribute("aria-hidden", "false");
  await expect(workspaceLabelContent).toHaveCSS("filter", "blur(0px)");
  await expect(workspaceLabelContent).toHaveCSS("opacity", "1");
});

test("dispensing table supports hover selection and bulk completion", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing");

  const row = page.getByTestId("order-row-section-0-o-10024");
  const checkbox = row.getByRole("checkbox");

  await expect(row.getByText("요청").first()).toBeVisible();
  const statusBadge = row.getByTestId("order-status-badge-o-10024");
  const statusIcon = statusBadge.getByTestId("order-status-badge-o-10024-icon");
  await expect(statusIcon).toHaveCSS("width", "12px");
  await expect(statusIcon).toHaveCSS("height", "12px");
  await expect(statusIcon).toHaveCSS("color", await resolveCssColor(page, "var(--emr-status-neutral-text)"));
  await expect(checkbox).toHaveCSS("opacity", "1");
  expect(
    await checkbox.evaluate(
      (element) => getComputedStyle(element, "::before").borderColor,
    ),
  ).toBe(
    await resolveCssColor(page, "var(--clair-color-atomic-neutral-300)"),
  );
  const completedCheckbox = page.getByTestId("order-row-section-0-o-10027").getByRole("checkbox");
  const canceledCheckbox = page.getByTestId("order-row-section-0-o-10028").getByRole("checkbox");
  await expect(completedCheckbox).toBeDisabled();
  await expect(completedCheckbox).toHaveCSS("opacity", "0.5");
  expect(
    await completedCheckbox.evaluate(
      (element) => getComputedStyle(element, "::before").borderColor,
    ),
  ).toBe(
    await resolveCssColor(page, "var(--clair-color-atomic-neutral-300)"),
  );
  await expect(canceledCheckbox).toBeDisabled();
  await expect(canceledCheckbox).toHaveCSS("opacity", "0.5");
  expect(
    await canceledCheckbox.evaluate(
      (element) => getComputedStyle(element, "::before").borderColor,
    ),
  ).toBe(
    await resolveCssColor(page, "var(--clair-color-atomic-neutral-300)"),
  );

  await checkbox.click();
  await expect(page.getByText("상세 정보")).toBeHidden();
  await expect(page.getByText("선택한 오더 1개")).toBeVisible();

  await page.getByRole("button", { name: "선택 오더 완료" }).click();
  await expect(page.getByText("선택한 오더 1개")).toBeHidden();
  await expect(row.getByText("완료").first()).toBeVisible();
  await expect(checkbox).toBeDisabled();
  await expect(checkbox).toHaveCSS("opacity", "0.5");
});

test("dispensing drawer active row stays separate from bulk selection", async ({
  page,
}) => {
  await page.goto("/w/clair-demo/dispensing");
  await page.getByTestId("order-queue-item-dispensing-queue-0").click();

  const detailRow = page.getByTestId("order-row-section-0-o-10023");
  await detailRow.click({ position: { x: 100, y: 20 } });

  await expect(page.getByText("상세 정보")).toBeVisible();
  await expect(detailRow).toHaveAttribute("data-detail-active", "true");
  await expect(detailRow).toHaveAttribute("data-state", "selected");
  await expect(detailRow).toHaveAttribute("aria-current", "true");
  await expect(detailRow.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByText(/선택한 오더 \d+개/)).toHaveCount(0);

  await page.getByRole("button", { name: "상세 닫기" }).click();
  await expect(detailRow).not.toHaveAttribute("data-detail-active", "true");
  await expect(detailRow).not.toHaveAttribute("aria-current", "true");

  const bulkRow = page.getByTestId("order-row-section-0-o-10024");
  await bulkRow.getByRole("checkbox").click();
  await expect(bulkRow).toHaveAttribute("data-state", "selected");
  await expect(bulkRow).not.toHaveAttribute("data-detail-active", "true");
  await expect(page.getByText("선택한 오더 1개")).toBeVisible();
  await expect(page.getByText("상세 정보")).toBeHidden();
});

test("dispensing table aligns selection header and row checkboxes", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const row = page.getByTestId("order-row-section-0-o-10024");
  const table = page.locator("table").filter({ has: row });
  const headerCheckbox = table.getByRole("checkbox", { name: "전체 선택" });
  const rowCheckbox = row.getByRole("checkbox", {
    name: "Amoxicillin 500(mg) C head 1mg 선택",
  });

  await expect(table).toBeVisible();
  await expect(row).toBeVisible();
  await expect(headerCheckbox).toBeVisible();
  await expect(rowCheckbox).toBeVisible();
  await expectSameCenterX(headerCheckbox, rowCheckbox);
});

test("dispensing table column grips resize with a minimum width", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing");
  await page.getByTestId("order-queue-item-dispensing-queue-0").click();

  const grip = page.getByRole("button", { name: "상태 컬럼 너비 조절" }).first();
  const header = page.locator('th[data-column-id="status"]').first();
  const before = await header.boundingBox();
  const gripBox = await grip.boundingBox();

  expect(before).not.toBeNull();
  expect(gripBox).not.toBeNull();

  await page.mouse.move(gripBox!.x + gripBox!.width / 2, gripBox!.y + gripBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(gripBox!.x - 240, gripBox!.y + gripBox!.height / 2);
  await page.mouse.up();

  const after = await header.boundingBox();
  expect(after).not.toBeNull();
  expect(after!.width).toBeGreaterThanOrEqual(76);
  expect(after!.width).toBeLessThanOrEqual(before!.width);
});

test("dispensing order group segmented control filters groups", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=closed&aside=closed");

  const allFilter = page.getByRole("button", { name: "전체 12" });
  const oralFilter = page.getByRole("button", { name: "경구제 6" });
  const otherFilter = page.getByRole("button", { name: "기타 6" });

  await expect(allFilter).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("경구제 오더 그룹")).toBeVisible();
  await expect(page.getByText("기타 오더 그룹")).toBeVisible();

  await otherFilter.click();
  await expect(otherFilter).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("경구제 오더 그룹")).toBeHidden();
  await expect(page.getByText("기타 오더 그룹")).toBeVisible();

  await oralFilter.click();
  await expect(oralFilter).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("경구제 오더 그룹")).toBeVisible();
  await expect(page.getByText("기타 오더 그룹")).toBeHidden();
});

test("dispensing order group section can collapse and expand", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const firstRow = page.getByTestId("order-row-section-0-o-10023");
  const collapseButton = page.getByRole("button", { name: "항생제 세트 A 접기" }).first();

  await expect(firstRow).toBeVisible();
  await expect(collapseButton).toHaveAttribute("aria-expanded", "true");

  await collapseButton.click();
  await expect(firstRow).toBeHidden();
  const expandButton = page.getByRole("button", { name: "항생제 세트 A 펼치기" }).first();
  await expect(expandButton).toHaveAttribute("aria-expanded", "false");

  await expandButton.click();
  await expect(firstRow).toBeVisible();
  await expect(collapseButton).toHaveAttribute("aria-expanded", "true");
});

test("dispensing order groups support assignment status actions without add or delete", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing");
  await expect(page).toHaveURL(/aside=closed/);

  await expect(page.getByRole("button", { name: /추가|생성|새 오더/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /삭제|제거/ })).toHaveCount(0);

  const row = page.getByTestId("order-row-section-0-o-10024");

  await page.getByRole("button", { name: "담당하기" }).first().click();
  await expect(page.getByRole("button", { name: "조제중" }).first()).toBeVisible();
  await expect(page.getByText("송하윤").first()).toBeVisible();
  await expect(row.getByRole("combobox", { name: /담당 변경/ })).toContainText("송하윤");

  await page.getByRole("button", { name: "항생제 세트 A 상태 액션" }).first().click();
  await page.getByText("담당취소").click();
  await expect(page.getByRole("button", { name: "담당하기" }).first()).toBeVisible();
  await expect(row.getByRole("combobox", { name: /담당 변경/ })).toContainText("미지정");

  await page.getByRole("button", { name: "담당하기" }).first().click();
  await page.getByRole("button", { name: "항생제 세트 A 상태 액션" }).first().click();
  await page.getByRole("menuitem", { name: "완료" }).click();
  await expect(page.getByRole("button", { name: "조제완료" }).first()).toBeVisible();
  await expect(row.getByText("완료").first()).toBeVisible();
});

test("dispensing top completion action completes all child orders", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const titleBar = page.locator("[data-slot='instruction-header-title-bar']");
  await titleBar.getByRole("button", { name: "담당하기" }).click();
  await titleBar.getByRole("button", { name: "항생제 세트 A 상태 액션" }).click();
  await page.getByRole("menuitem", { name: "완료" }).click();

  await expect(titleBar.getByRole("button", { name: "조제완료" })).toBeVisible();
  const resultContent = page.locator("[data-slot='instruction-result-scroll-content']");
  const statusBadges = resultContent.locator("[data-testid^='order-status-badge-']:not([data-testid$='-icon'])");
  await expect(statusBadges).toHaveCount(12);
  await expect(statusBadges).toHaveText(Array(12).fill("완료"));
  await expect(resultContent.getByText("작업 완료 6/6")).toHaveCount(2);
});

test("dispensing assignee cell changes technician without opening drawer", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing");
  await expect(page).toHaveURL(/aside=closed/);

  const row = page.getByTestId("order-row-section-0-o-10024");
  const assigneeSelect = row.getByRole("combobox", { name: /담당 변경/ });

  await assigneeSelect.scrollIntoViewIfNeeded();
  await assigneeSelect.click();
  await page.getByRole("option", { name: "박준호" }).click();

  await expect(page.getByRole("button", { name: "상세 닫기" })).toBeHidden();
  await expect(assigneeSelect).toContainText("박준호");
  await expect(page.getByText("박준호").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "상세 닫기" })).toBeHidden();

  await row.click({ position: { x: 100, y: 20 } });
  await expect(page.getByRole("button", { name: "상세 닫기" })).toBeVisible();
});

test("dispensing history aside can open from shared URL state", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=history");

  await expect(page.getByRole("heading", { name: "조제 지시서" })).toBeVisible();
  await expect(page.getByRole("button", { name: "조제 이력 목록 접기" })).toBeVisible();
  await expect(page.getByText("5", { exact: true })).toBeVisible();
  await expect(page.getByText("26.04.11")).toBeVisible();

  const firstHistoryGroup = page.getByTestId("history-group-26.04.11");
  const firstHistoryGroupToggle = firstHistoryGroup.getByTestId("history-group-toggle-26.04.11");

  await expect(firstHistoryGroupToggle).toHaveAttribute("aria-expanded", "true");
  await firstHistoryGroupToggle.click();
  await expect(firstHistoryGroupToggle).toHaveAttribute("aria-expanded", "false");
  await expect(firstHistoryGroup.getByText("[CBC] CBC 검사 세트")).toBeHidden();
  await expect(firstHistoryGroup.getByText("Atorvastatin 20(mg) T 9:00 AM")).toBeHidden();
  await expect(page.getByTestId("history-group-26.03.12").getByText("[CBC] CBC 검사 세트")).toBeVisible();

  await firstHistoryGroupToggle.click();
  await expect(firstHistoryGroupToggle).toHaveAttribute("aria-expanded", "true");
  await expect(firstHistoryGroup.getByText("[CBC] CBC 검사 세트")).toBeVisible();
});

test("module side panel can collapse and reopen from the rail", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  await expect(page.getByTestId("module-side-panel-title")).toHaveText("조제/처치");
  await expect(page.getByTestId("nav-rail-active-item")).toHaveAttribute("aria-label", "조제/처치");
  await expect(getNavRail(page).getByRole("button", { name: "고객센터" })).toBeVisible();

  const collapseButton = page.getByRole("button", { name: "사이드 패널 접기", exact: true });
  const collapseIcon = collapseButton.locator("svg");
  const expectedIconColor = await resolveCssColor(page, "var(--clair-color-atomic-neutral-400)");
  const expectedHoverBackground = await resolveCssColor(page, "var(--emr-state-hover)");
  const expectedSelectedBackground = await resolveCssColor(page, "var(--emr-state-active)");
  const expectedDisabledColor = await resolveCssColor(page, "var(--emr-text-disabled)");

  await expect(collapseButton).toBeVisible();
  await expect
    .poll(async () => {
      const box = await collapseButton.boundingBox();
      return box ? { height: Math.round(box.height), width: Math.round(box.width) } : null;
    })
    .toEqual({ height: 24, width: 24 });
  await expect
    .poll(async () => {
      const box = await collapseIcon.boundingBox();
      return box ? { height: Math.round(box.height), width: Math.round(box.width) } : null;
    })
    .toEqual({ height: 16, width: 16 });
  await expect
    .poll(() =>
      collapseButton.evaluate((element) => {
        const style = window.getComputedStyle(element);
        return {
          backgroundColor: style.backgroundColor,
          borderRadius: style.borderRadius,
          color: style.color,
        };
      })
    )
    .toEqual({
      backgroundColor: "rgba(0, 0, 0, 0)",
      borderRadius: "4px",
      color: expectedIconColor,
    });

  await collapseButton.hover();
  await expect.poll(() => collapseButton.evaluate((element) => window.getComputedStyle(element).backgroundColor)).toBe(expectedHoverBackground);
  await collapseButton.evaluate((element) => element.setAttribute("aria-pressed", "true"));
  await expect.poll(() => collapseButton.evaluate((element) => window.getComputedStyle(element).backgroundColor)).toBe(expectedSelectedBackground);
  await collapseButton.evaluate((element) => {
    element.removeAttribute("aria-pressed");
    (element as HTMLButtonElement).disabled = true;
  });
  await expect
    .poll(() =>
      collapseButton.evaluate((element) => {
        const style = window.getComputedStyle(element);
        return {
          backgroundColor: style.backgroundColor,
          color: style.color,
          cursor: style.cursor,
          opacity: style.opacity,
        };
      })
    )
    .toEqual({
      backgroundColor: "rgba(0, 0, 0, 0)",
      color: expectedDisabledColor,
      cursor: "not-allowed",
      opacity: "1",
    });
  await collapseButton.evaluate((element) => {
    (element as HTMLButtonElement).disabled = false;
  });
  await collapseButton.hover();
  await page.waitForTimeout(800);
  await expect(page.locator("[data-slot='tooltip-content']").filter({ hasText: "사이드 패널 접기" })).toHaveCount(0);

  await collapseButton.click();
  await expect(page).toHaveURL(/modulePanel=closed/);
  const expandButton = page.getByRole("button", { name: "사이드 패널 펼치기" });
  await expect(expandButton).toBeVisible();
  await expandButton.hover();
  await expect(page.locator("[data-slot='tooltip-content']").filter({ hasText: "사이드 패널 펼치기" })).toBeVisible();

  await expandButton.click();
  await expect(page).toHaveURL(/modulePanel=open/);
  await expect(page.getByTestId("module-side-panel-title")).toHaveText("조제/처치");
});

test("home navigation preserves the collapsed module panel", async ({ page }) => {
  await mockResetWorkspaceTabsSession(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=closed&aside=closed");
  await expect(page.getByRole("button", { name: "사이드 패널 펼치기", exact: true })).toBeVisible();
  await getNavRail(page).getByRole("link", { name: "홈 화면", exact: true }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/home/);
  await expect(page).toHaveURL(/modulePanel=closed/);
  await expect(page.getByTestId("module-side-panel-host")).toHaveAttribute("data-panel-mode", "hidden");
  await getNavRail(page).getByRole("link", { name: "조제/처치", exact: true }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/dispensing/);
  await expect(page).toHaveURL(/modulePanel=closed/);
  await expect(page.getByTestId("module-side-panel-host")).toHaveAttribute("data-panel-mode", "hidden");
});

test("shell navigation keeps demo query context across modules", async ({ page }) => {
  await page.goto(`/w/clair-demo/treatment?${fullDemoQuery}&date=2026-05-01`);
  await expect(page.getByLabel("환자 컨텍스트 정보").getByText("콩이")).toBeVisible();

  await page.getByRole("button", { name: "사이드 패널 접기", exact: true }).click();
  await expect(page).toHaveURL(/modulePanel=closed/);
  await expectUrlSearchParams(page, {
    scenario: "kong-vomit",
    patientId: "patient-kong",
    encounterId: "encounter-kong-260501",
    date: "2026-05-01",
    labResultId: "lab-result-kong-cbc",
    imagingStudyId: "imaging-kong-abdomen",
    invoiceId: "invoice-kong-260501",
  });

  await getNavRail(page).getByRole("link", { name: "임상병리검사" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/lab/);
  await expect(page.getByRole("textbox", { name: "WBC 결과값" })).toHaveValue("21.4");
  await expectUrlSearchParams(page, {
    scenario: "kong-vomit",
    patientId: "patient-kong",
    encounterId: "encounter-kong-260501",
    date: "2026-05-01",
  });
  expect(new URL(page.url()).searchParams.get("labResultId")).toBeNull();
  expect(new URL(page.url()).searchParams.get("imagingStudyId")).toBeNull();
  expect(new URL(page.url()).searchParams.get("invoiceId")).toBeNull();
});

test("module side panel order type segmented control filters side orders", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const sidePanel = page.locator("aside").first();
  const orderTypeFilter = sidePanel.getByRole("group", { name: "오더 유형 필터" });
  const allFilter = orderTypeFilter.getByRole("button", { name: /^전체 \d+$/ });
  const dispensingFilter = orderTypeFilter.getByRole("button", { name: /^조제 \d+$/ });
  const treatmentFilter = orderTypeFilter.getByRole("button", { name: /^처치 \d+$/ });

  await expect(page.getByTestId("module-side-panel-title")).toHaveText("조제/처치");
  await expect
    .poll(async () =>
      orderTypeFilter.evaluate((filter) => {
        const title = document.querySelector("[data-testid='module-side-panel-title']");
        if (!title) return false;

        return filter.getBoundingClientRect().top > title.getBoundingClientRect().bottom;
      }),
    )
    .toBe(true);
  await expect(sidePanel.getByText("전체 오더")).toHaveCount(0);
  await expect(allFilter).toHaveAttribute("aria-pressed", "true");
  await expect(sidePanel.getByText("항생제 세트 A")).toBeVisible();
  await expect(sidePanel.getByText("수액 처치", { exact: true })).toBeVisible();
  await expect(sidePanel.getByText("네뷸라이징")).toBeVisible();

  const treatmentCard = page.getByTestId("order-queue-item-dispensing-queue-1");
  const treatmentCardAction = page.getByTestId("order-queue-item-action-dispensing-queue-1");
  await expect(treatmentCard).toContainText(/외래\s*나비\s*·\s*오세아/);
  await expect(treatmentCard).toHaveCSS("row-gap", "2px");
  await expect(treatmentCard).toHaveCSS("column-gap", "2px");
  await expect(treatmentCardAction).toHaveCSS("opacity", "0");
  await treatmentCard.hover();
  await treatmentCardAction.click({ force: true });
  await expect(page.getByRole("menu", { name: "나비 수액 처치 더보기" })).toContainText("지시서 열기");
  await expect(page.getByRole("menu", { name: "나비 수액 처치 더보기" })).toContainText("환자 정보");
  await expect(treatmentCard).not.toHaveAttribute("data-selected", "true");
  await page.mouse.click(8, 8);

  const sortControl = sidePanel.getByTestId("order-queue-sort-control");
  const filterControl = sidePanel.getByTestId("order-queue-filter-control");
  const searchControl = sidePanel.getByTestId("order-queue-search-control");

  await expect(sortControl).toHaveAttribute("aria-label", "대기열 정렬");
  await expect(sortControl).toHaveAttribute("data-sort-key", "request");
  await expect(sortControl).toHaveText("");
  await expect(filterControl).toHaveAttribute("aria-label", "대기열 필터");
  await expect(sidePanel.getByTestId("order-queue-density-control")).toHaveCount(0);
  await expect(searchControl).toHaveAttribute("aria-label", "대기열 검색 열기");
  await searchControl.click();
  await expect(sidePanel.getByLabel("조제/처치 업무 검색")).toBeVisible();
  await page.keyboard.press("Escape");

  await sortControl.click();
  await expect(page.getByRole("menu").filter({ hasText: "정렬" })).toContainText("대기 긴 순");
  await page.getByRole("menuitemradio", { name: "대기 긴 순" }).click();
  await expect(sortControl).toHaveAttribute("data-sort-key", "wait");
  await expect(sortControl).toHaveText("");
  await page.keyboard.press("Escape");

  await filterControl.click();
  await page.getByRole("menuitemradio", { name: "담당 미정" }).click();
  await expect(filterControl).toHaveAttribute("data-filter", "unassigned");
  await expect(sidePanel.getByText("소염제 세트")).toBeVisible();
  await expect(sidePanel.getByText("항생제 세트 A")).toBeHidden();
  await page.keyboard.press("Escape");

  await filterControl.click();
  await page.getByRole("menuitemradio", { name: "전체 조건" }).click();
  await expect(filterControl).toHaveAttribute("data-filter", "all");
  await page.keyboard.press("Escape");

  await treatmentFilter.click();
  await expect(treatmentFilter).toHaveAttribute("aria-pressed", "true");
  await expect(sidePanel.getByText("수액 처치", { exact: true })).toBeVisible();
  await expect(sidePanel.getByText("네뷸라이징")).toBeVisible();
  await expect(sidePanel.getByText("항생제 세트 A")).toBeHidden();

  await dispensingFilter.click();
  await expect(dispensingFilter).toHaveAttribute("aria-pressed", "true");
  await expect(sidePanel.getByText("항생제 세트 A")).toBeVisible();
  await expect(sidePanel.getByText("위장약 세트")).toBeVisible();
  await expect(sidePanel.getByText("수액 처치")).toBeHidden();
});

test("order queue side panel renders status group titles with CDS V2 icon tokens", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const sidePanel = page.locator("aside").first();
  await expect(sidePanel.getByTestId("order-queue-status-reRequested")).toContainText("재요청");
  await expect(sidePanel.getByTestId("order-queue-status-inProgress")).toContainText("진행중");
  await expect(sidePanel.getByTestId("order-queue-status-waiting")).toContainText("대기중");
  await expect(sidePanel.getByTestId("order-queue-status-completed")).toContainText("완료");
  await expect(sidePanel.getByTestId("order-queue-status-canceled")).toContainText("취소");

  await expect(sidePanel.getByTestId("order-queue-status-reRequested-count")).toHaveCSS("color", await resolveCssColor(page, "var(--emr-sidepanel-list-title-count)"));
  await expect(sidePanel.getByTestId("order-queue-status-inProgress-count")).toHaveCSS("color", await resolveCssColor(page, "var(--emr-sidepanel-list-title-count)"));
  await expect(sidePanel.getByTestId("order-queue-status-waiting-count")).toHaveCSS("color", await resolveCssColor(page, "var(--emr-sidepanel-list-title-count)"));
  await expect(sidePanel.getByTestId("order-queue-status-completed-count")).toHaveCSS("color", await resolveCssColor(page, "var(--emr-sidepanel-list-title-count)"));
  await expect(sidePanel.getByTestId("order-queue-status-canceled-count")).toHaveCSS("color", await resolveCssColor(page, "var(--emr-sidepanel-list-title-count)"));

  const reRequestedIcon = sidePanel.getByTestId("order-queue-status-reRequested-status-icon");
  await expect(reRequestedIcon).toHaveAttribute("data-state-icon-state", "rework");
  await expect(reRequestedIcon).toHaveCSS("width", "16px");
  await expect(reRequestedIcon).toHaveCSS("height", "16px");
  await expect
    .poll(() =>
      reRequestedIcon.evaluate((icon) => {
        const paths = Array.from(icon.querySelectorAll("path"));
        return {
          accentFill: getComputedStyle(paths[1]).fill,
          glyphFill: getComputedStyle(paths[3]).fill,
          pathCount: paths.length,
          stroke: getComputedStyle(paths[2]).stroke,
          strokeWidth: getComputedStyle(paths[2]).strokeWidth,
        };
      }),
    )
    .toEqual({
      accentFill: await resolveCssColor(page, "var(--emr-sidepanel-state-icon-rework-bg)"),
      glyphFill: await resolveCssColor(page, "var(--emr-sidepanel-state-icon-rework-fg)"),
      pathCount: 4,
      stroke: await resolveCssColor(page, "var(--emr-sidepanel-state-icon-rework-border)"),
      strokeWidth: "1.5px",
    });

  await expect(sidePanel.getByTestId("order-queue-status-inProgress-status-icon")).toHaveAttribute("data-state-icon-state", "in-progress");
  await expect(sidePanel.getByTestId("order-queue-status-waiting-status-icon")).toHaveAttribute("data-state-icon-state", "to-do");
  await expect(sidePanel.getByTestId("order-queue-status-completed-status-icon")).toHaveAttribute("data-state-icon-state", "done");
  await expect(sidePanel.getByTestId("order-queue-status-canceled-status-icon")).toHaveAttribute("data-state-icon-state", "cancel");
});

test("order queue status groups can collapse and expand", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=history&right=closed");

  const sidePanel = page.locator("aside").first();
  const reRequestedGroup = sidePanel.getByTestId("order-queue-status-reRequested");
  const toggle = reRequestedGroup.getByRole("button", { name: "재요청 접기" });

  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(reRequestedGroup.getByTestId("order-queue-item-dispensing-queue-0")).toBeVisible();

  await toggle.click();
  const expandToggle = reRequestedGroup.getByRole("button", { name: "재요청 펼치기" });
  await expect(expandToggle).toHaveAttribute("aria-expanded", "false");
  await expect(reRequestedGroup.getByTestId("order-queue-item-dispensing-queue-0")).toBeHidden();

  await expandToggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(reRequestedGroup.getByTestId("order-queue-item-dispensing-queue-0")).toBeVisible();
});

test("orders module renders hospital admin order management instead of the placeholder queue", async ({ page }) => {
  await page.goto("/w/clair-demo/orders?modulePanel=open&aside=closed");

  await expect(page.getByTestId("nav-rail-active-item")).toHaveAttribute("aria-label", "병원관리");
  await expect(page.getByTestId("hospital-admin-menu-order-management")).toContainText("개별 Order");
  await expect(page.getByRole("heading", { name: "임상병리 검사" })).toBeVisible();
  await expect(page.getByTestId("order-queue-status-reRequested")).toHaveCount(0);
});

test("customer table uses compact scope controls and checkbox bulk selection", async ({ page }) => {
  await page.goto("/w/clair-demo/customer?modulePanel=open&aside=closed");

  const header = page.getByTestId("customer-page-header");
  const table = page.getByTestId("customer-patient-table");

  await expect(
    header.getByRole("textbox", { name: "고객관리 검색" }),
  ).toBeVisible();
  await expect(header.getByRole("button", { name: "환자/보호자 등록" })).toBeVisible();
  await expect(table).toBeVisible();
  await expect(table).toHaveCSS("border-radius", "0px");
  await expect(
    table.getByRole("textbox", { name: "고객관리 검색" }),
  ).toHaveCount(1);
  await expect(header.getByRole("heading", { name: "동물" })).toBeVisible();
  await expect(table).not.toContainText("0 / 5 선택");
  const workspaceBox = await page.getByTestId("customer-workspace").boundingBox();
  const tableBox = await table.boundingBox();
  expectRect(workspaceBox);
  expectRect(tableBox);
  expect(tableBox!.height).toBeGreaterThan(workspaceBox!.height * 0.65);

  await page.getByRole("checkbox", { name: "코코 선택" }).click();
  await expect(page.getByText("선택한 동물 1개")).toBeVisible();
  await expect(page.getByText("환자 정보")).toHaveCount(0);

  await page.getByTestId("customer-patient-row-patient-coco").click({ position: { x: 120, y: 20 } });
  await expect(page.getByRole("heading", { name: "환자 정보" })).toBeVisible();
});

test("hospital order table uses the shared data-table header without category tabs", async ({ page }) => {
  await page.goto("/w/clair-demo/orders?modulePanel=open&aside=closed");

  const header = page.getByTestId("hospital-order-page-header");
  const search = header.getByRole("textbox", { name: "오더 검색" });
  await expect(header).toHaveAttribute("data-emr-table-workspace-header", "true");
  await expect(search).toBeVisible();
  await expect(header.getByRole("heading", { name: "임상병리 검사" })).toBeVisible();
  await expect(header).not.toContainText("병원관리 / 개별 Order");
  await expect(
    page.getByRole("group", { name: "임상병리 검사 하위 타입" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "오더 필터 설정" })).toBeVisible();
  await expect(page.getByTestId("hospital-order-table")).toBeVisible();
});

test("dispensing queue selection updates existing patient and instruction context", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed&right=closed");
  await page.getByTestId("order-queue-item-dispensing-queue-0").click();

  await expect(
    page
      .getByTestId("workspace-main-content")
      .locator("[data-slot='emr-main-content-header']"),
  ).toHaveCSS("height", "56px");
  const patientContextBar = page.locator("[data-slot='patient-context-bar'] > div").first();
  await expect(patientContextBar).toHaveCSS("padding-left", "12px");
  await expect(patientContextBar).toHaveCSS("padding-right", "20px");
  const patientInfoSection = page.locator("[data-slot='patient-context-patient']");
  await expect(patientInfoSection).toHaveCSS("height", "36px");
  await expect(patientInfoSection).toHaveCSS("column-gap", "8px");
  await expect(patientInfoSection).toHaveCSS("padding-left", "6px");
  await expect(patientInfoSection.locator("span").first()).toHaveCSS("width", "24px");
  await expect(page.locator("[data-slot='emr-page-header']")).toHaveCSS("min-height", "32px");
  const instructionInfoCard = page.locator("[data-slot='instruction-info-card']");
  await expect(instructionInfoCard).toHaveCSS("min-height", "72px");
  await expect(instructionInfoCard).toHaveCSS("padding-left", "16px");
  await expect(instructionInfoCard).toHaveCSS("border-radius", "10px");
  const instructionInfoValueStyles = await instructionInfoCard
    .locator("[data-slot='instruction-info-card-value']")
    .evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);

        return {
          overflowX: style.overflowX,
          whiteSpace: style.whiteSpace,
        };
      }),
    );
  // 요청 일시 · 조제 시작 일시 · 요청 수의사 · 조제 담당; patient info lives only in the patient bar.
  expect(instructionInfoValueStyles).toHaveLength(4);
  expect(instructionInfoValueStyles).toEqual(
    instructionInfoValueStyles.map(() => ({
      overflowX: "hidden",
      whiteSpace: "nowrap",
    })),
  );

  await expect(page.getByTestId("instruction-status-label")).toHaveText("재요청");
  await expect(page.getByTestId("instruction-status-label")).toHaveCSS("background-color", "rgb(255, 250, 240)");
  await expect(page.getByTestId("instruction-status-label").locator("span")).toHaveCount(0);
  await expect(page.locator("[data-slot='instruction-header-order-info']")).toContainText(/요청 일시\s*(\d{4}\.\d{2}\.\d{2}) 10:30\s*조제 시작 일시\s*\1 10:34/);
  // Status sits next to the title, not in the info bar.
  await expect(page.locator("[data-slot='instruction-header-title-bar']").getByTestId("instruction-status-label")).toHaveText("재요청");
  const selectedQueueCard = page.getByTestId("order-queue-item-dispensing-queue-0");
  await expect(selectedQueueCard).toHaveCSS("padding-top", "8px");
  await expect(selectedQueueCard).toHaveCSS("border-radius", "10px");
  await expect(selectedQueueCard).toHaveCSS("border-color", await resolveCssColor(page, "var(--emr-sidepanel-task-card-selected-border)"));
  await expect(selectedQueueCard).toHaveCSS("background-color", await resolveCssColor(page, "var(--emr-sidepanel-task-card-selected-bg)"));
  await expect(selectedQueueCard.getByText("예약")).toHaveCSS("height", "20px");
  await expect(selectedQueueCard).toContainText("10:30 이수지 재요청");
  await expect(selectedQueueCard).toContainText("김미래");
  await expect(page.getByTestId("order-queue-item-action-dispensing-queue-0")).toHaveCSS("width", "24px");
  const unassignedQueueCard = page.getByTestId("order-queue-item-dispensing-queue-2");
  await expect(unassignedQueueCard).toContainText("미지정");

  await page.getByTestId("order-queue-item-dispensing-queue-1").click();

  const titleBar = page.locator("[data-slot='instruction-header-title-bar']");
  await expect(titleBar).toContainText("RX-260414-0007");

  await expect(
    page.locator("[data-slot='patient-context-patient']"),
  ).toContainText("나비");
  await expect(
    page.locator("[data-slot='patient-context-guardian']"),
  ).toContainText("오세아");
  await expect(
    page.locator("[data-slot='patient-context-patient']"),
  ).toContainText("러시안블루");

  const orderInfo = page.locator("[data-slot='instruction-header-order-info']");
  await expect(orderInfo).toContainText("2026.04.14 10:42");
  await expect(orderInfo).not.toContainText("환자 정보");
  await expect(orderInfo).toContainText(/요청 일시\s*(\d{4}\.\d{2}\.\d{2}) 10:42\s*처치 시작 일시\s*\1 10:45/);
  await expect(orderInfo).toContainText(/요청 수의사\s*김도윤/);
  await expect(orderInfo).toContainText(/처치 담당\s*송하윤/);
  await expect(titleBar.getByTestId("instruction-status-label")).toHaveText("진행중");
  await expect(page.getByTestId("instruction-status-label")).toHaveCSS("background-color", await resolveCssColor(page, "var(--emr-status-info-bg)"));

  const resultContent = page.locator("[data-slot='instruction-result-scroll-content']");
  await expect(resultContent).toContainText("수액 처치");
  await expect(resultContent).toContainText("Lactated Ringer's 120ml SC");
  await expect(resultContent).not.toContainText("항생제 세트 A");
});

test("treatment module renders the chart queue instead of the order queue placeholder", async ({ page }) => {
  await page.goto("/w/clair-demo/treatment?modulePanel=open&aside=closed");

  const sidePanel = page.locator("aside").first();
  await expect(sidePanel.getByText("진료 대기열")).toBeVisible();
  await expect(sidePanel.getByRole("button", { name: "진행중 접기" })).toBeVisible();
  await expect(sidePanel.getByRole("button", { name: "대기중 접기" })).toBeVisible();
  await expect(sidePanel.getByText("코코")).toBeVisible();
  const chartQueueAction = sidePanel.locator("[data-testid^='order-queue-item-action-']").first();
  await chartQueueAction.hover();
  await chartQueueAction.click({ force: true });
  await expect(page.getByRole("menu", { name: /더보기/ })).toContainText("차트 열기");
  await expect(page.getByRole("menu", { name: /더보기/ })).toContainText("보호자 정보");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await page.locator('[data-panel-id="history"]').hover();
  await page.getByRole("button", { name: "History 패널 접기" }).click();
  await expect(page).toHaveURL(/aside=closed/);
  await expect(page.getByRole("heading", { name: "History" })).toBeHidden();
  await page.getByRole("button", { name: "History 패널 펼치기" }).click();
  await expect(page).toHaveURL(/aside=closed/);
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /차트 이력 패널/ }),
  ).toBeVisible();
  await expect(page.getByRole("tab", { name: "기본 S/O" })).toBeVisible();
  await expect(page.getByText("처치 지시서")).toHaveCount(0);
});

test("dispensing does not render the patient side panel or trigger", async ({ page }) => {
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed&right=open");

  await expect(page.getByText("진료 참고 · 개인/민감 정보 · 부가 정보")).toBeHidden();
  await expect(page.getByRole("button", { name: /환자 정보 (열기|접기)/ })).toHaveCount(0);
  await expect(page).not.toHaveURL(/right=/);
});

test("workspace tabs create an initial tab and keep the final tab open", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const workspaceTabs = getWorkspaceTablist(page);

  await expect(workspaceTabs).toBeVisible();
  await expectActiveWorkspaceTab(page, "조제/처치");
  await expect(page.getByRole("button", { name: "새 업무 탭" })).toBeVisible();
  await expect(workspaceTabs.getByRole("button", { name: "조제/처치 탭 닫기" })).toHaveCount(0);

  await page.getByRole("button", { name: "새 업무 탭" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/home\?modulePanel=open/);
  await expect(page.getByText("새 탭이 생성되었습니다.")).toBeVisible();
  await expect(workspaceTabs.getByRole("tab")).toHaveCount(2);
  await expectActiveWorkspaceTab(page, "원내 현황");
  await expect(workspaceTabs.getByRole("tab", { name: /조제\/처치/ })).toHaveCount(1);
  await expect(workspaceTabs.getByRole("tab", { name: /원내 현황/ })).toHaveCount(1);
  await expect(workspaceTabs.getByRole("button", { name: "원내 현황 탭 닫기" })).toHaveCount(1);

  await workspaceTabs.getByRole("button", { name: "원내 현황 탭 닫기" }).click();
  await expect(workspaceTabs.getByRole("tab")).toHaveCount(1);
  await expectActiveWorkspaceTab(page, "조제/처치");
  await expect(workspaceTabs.getByRole("button", { name: "조제/처치 탭 닫기" })).toHaveCount(0);
});

test("workspace tabs keep navigation history per active tab", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/treatment?modulePanel=open&aside=closed");
  await expectActiveWorkspaceTab(page, "진료/차트");
  // Chart initialization normalizes chartId before the save guard can navigate.
  await expect.poll(() => new URL(page.url()).searchParams.get("chartId")).toMatch(/^soap-/);

  await getNavRail(page).getByRole("link", { name: "임상병리검사" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/lab/);
  await expectActiveWorkspaceTab(page, "검사");
  await expect(page.getByRole("button", { name: "탭 뒤로가기" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "탭 앞으로가기" })).toBeDisabled();

  await page.getByRole("button", { name: "탭 뒤로가기" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/treatment/);
  await expectActiveWorkspaceTab(page, "진료/차트");
  await expect(page.getByRole("button", { name: "탭 앞으로가기" })).toBeEnabled();

  await page.getByRole("button", { name: "새 업무 탭" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/home\?modulePanel=open/);
  await expect(page.getByText("새 탭이 생성되었습니다.")).toBeVisible();
  await expectActiveWorkspaceTab(page, "원내 현황");
  await expect(page.getByRole("button", { name: "탭 뒤로가기" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "탭 앞으로가기" })).toBeDisabled();

  await getNavRail(page).getByRole("link", { name: "수납" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/billing/);
  await expectActiveWorkspaceTab(page, "수납");
  await expect(page.getByRole("button", { name: "탭 뒤로가기" })).toBeEnabled();

  await page.getByRole("button", { name: "탭 뒤로가기" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/home/);
  await expectActiveWorkspaceTab(page, "원내 현황");
  await expect(page.getByRole("button", { name: "탭 앞으로가기" })).toBeEnabled();

  await page.getByRole("button", { name: "탭 앞으로가기" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/billing/);
  await expectActiveWorkspaceTab(page, "수납");

  await getWorkspaceTablist(page).getByRole("tab", { name: /진료\/차트/ }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/treatment/);
  await expect(page.getByRole("button", { name: "탭 앞으로가기" })).toBeEnabled();
});

test("workspace tabs restore open tabs after reload", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const workspaceTabs = getWorkspaceTablist(page);

  await page.getByRole("button", { name: "새 업무 탭" }).click();
  await getNavRail(page).getByRole("link", { name: "임상병리검사" }).click();
  await expectActiveWorkspaceTab(page, "검사");
  await expect(workspaceTabs.getByRole("tab")).toHaveCount(2);
  await expect(page).toHaveURL(/\/w\/clair-demo\/lab/);

  await page.reload();

  await expect(workspaceTabs.getByRole("tab")).toHaveCount(2);
  await expectActiveWorkspaceTab(page, "검사");
  await expect(page).toHaveURL(/\/w\/clair-demo\/lab/);

  await workspaceTabs.getByRole("tab", { name: /조제\/처치/ }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/dispensing/);
});

test("workspace tabs warn only before opening the same concrete work surface in another tab", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto(`/w/clair-demo/treatment?${fullDemoQuery}`);
  await expectUrlSearchParams(page, { encounterId: "encounter-kong-260501" });
  await expectUrlSearchParams(page, { chartId: "soap-kong-260501" });

  await page.getByRole("button", { name: "새 업무 탭" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/home/);

  await getNavRail(page).getByRole("link", { name: "진료/차트" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/treatment/);
  await expect(page.getByRole("dialog", { name: "같은 업무가 이미 열려 있습니다" })).toHaveCount(0);

  await page.getByTestId("order-queue-item-encounter-coco-260501").click();
  await expectUrlSearchParams(page, { encounterId: "encounter-coco-260501" });
  await expect(page.getByLabel("환자 컨텍스트 정보").getByText("코코", { exact: true })).toBeVisible();
  await expect(page.getByLabel("환자 컨텍스트 정보").getByText("이지은(주보호자)")).toBeVisible();

  const chartTabs = getWorkspaceTablist(page).getByRole("tab", { name: /진료\/차트/ });

  await expect(chartTabs).toHaveCount(2);
  await chartTabs.nth(0).click();
  await expectUrlSearchParams(page, { encounterId: "encounter-kong-260501" });
  await expect(page.getByLabel("환자 컨텍스트 정보").getByText("콩이", { exact: true })).toBeVisible();
  await expect(page.getByLabel("환자 컨텍스트 정보").getByText("김하늘(주보호자)")).toBeVisible();
  await chartTabs.nth(1).click();
  await expectUrlSearchParams(page, { encounterId: "encounter-coco-260501" });

  await chartTabs.nth(0).click();
  await expectUrlSearchParams(page, { encounterId: "encounter-kong-260501", chartId: "soap-kong-260501" });
  await page.getByRole("button", { name: "새 업무 탭" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/home\?modulePanel=open/);
  await expectActiveWorkspaceTab(page, "원내 현황");
  await getNavRail(page).getByRole("link", { name: "진료/차트" }).click();
  await expect(page).toHaveURL(/\/w\/clair-demo\/treatment/);
  await page.getByTestId("order-queue-item-encounter-kong-260501").click();
  const duplicateDialog = page.getByRole("dialog", { name: "같은 업무가 이미 열려 있습니다" });
  await expect(duplicateDialog).toBeVisible();
  await expect(duplicateDialog).toContainText("다른 탭에서 같은 업무를 보고 있습니다.");
  await expect(duplicateDialog).not.toContainText("기존 탭:");
  await expect(duplicateDialog.getByRole("checkbox", { name: "다시 보지 않기" })).toBeVisible();
  await expect(duplicateDialog.getByRole("button", { name: "닫기", exact: true })).toBeVisible();
  await expect(duplicateDialog.getByRole("button", { name: "이동하기" })).toBeVisible();
  await duplicateDialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(duplicateDialog).toHaveCount(0);

  await page.getByTestId("order-queue-item-encounter-kong-260501").click();
  await expect(duplicateDialog).toBeVisible();
  await page.getByRole("button", { name: "이동하기" }).click();
  await expectUrlSearchParams(page, { encounterId: "encounter-kong-260501" });
});

test("workspace tabs are hidden on mobile viewports", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/w/clair-demo/treatment?modulePanel=open&aside=closed");

  await expect(getWorkspaceTablist(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "새 업무 탭" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "탭 뒤로가기" })).toBeVisible();
});

test("workspace tab chrome follows the 10px shell rhythm", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const workspaceTabsBar = page.locator("[data-testid='workspace-tabs-bar']");
  const navigationColumn = page.getByTestId("shell-navigation-column");
  const modulePanelArea = page.getByTestId("module-panel-area");
  const workspaceArea = page.getByTestId("shell-workspace-area");
  const workspaceSwitcher = page.getByTestId("workspace-switcher");
  const navRail = getNavRail(page);
  const shellBox = await workspaceTabsBar.boundingBox();
  const navigationBox = await navigationColumn.boundingBox();
  const modulePanelBox = await modulePanelArea.boundingBox();
  const workspaceBox = await workspaceArea.boundingBox();
  const switcherBox = await workspaceSwitcher.boundingBox();
  const navBox = await navRail.boundingBox();

  expect(shellBox).not.toBeNull();
  expect(navigationBox).not.toBeNull();
  expect(modulePanelBox).not.toBeNull();
  expect(workspaceBox).not.toBeNull();
  expect(switcherBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(shellBox!.x - (navigationBox!.x + navigationBox!.width)).toBeCloseTo(10, 0);
  expect(workspaceBox!.x - (navigationBox!.x + navigationBox!.width)).toBeCloseTo(10, 0);
  expect(modulePanelBox!.y - (switcherBox!.y + switcherBox!.height)).toBeCloseTo(10, 0);
  expect(workspaceBox!.y - (shellBox!.y + shellBox!.height)).toBeCloseTo(10, 0);
  expect(navBox!.x - modulePanelBox!.x).toBeCloseTo(0, 0);
  expect(Math.round(shellBox!.height)).toBe(32);
  expect(Math.round(switcherBox!.height)).toBe(32);
  const searchButton = getNavRail(page).getByRole("button", { name: "전역 통합 검색 열기" });
  const searchIcon = searchButton.locator("svg");
  const customerCenterButton = getNavRail(page).getByRole("button", { name: "고객센터" });
  await expect(navRail).toHaveCSS("width", "52px");
  await expect(navRail).toHaveCSS("background-color", await resolveCssColor(page, "var(--emr-navrail-bg)"));
  await expect(navRail).toHaveCSS("border-radius", "12px");
  await expect(navRail).toHaveCSS("padding-left", "10px");
  await expect(searchButton).toHaveCSS("width", "32px");
  await expect(searchButton).toHaveCSS("height", "32px");
  await expect(searchButton).toHaveCSS("color", await resolveCssColor(page, "var(--emr-navrail-icon)"));
  await expect(searchIcon).toHaveCSS("width", "24px");
  await expect(searchIcon).toHaveCSS("height", "24px");
  await expect(customerCenterButton).toHaveCSS("width", "32px");
  await expect(customerCenterButton).toHaveCSS("height", "32px");
  await expect(searchButton).not.toContainText(
    "동물명 또는 보호자명으로 검색",
  );
  const topbarHoverColor = await resolveCssColor(page, "var(--emr-topbar-tab-hover-bg)");
  const navRailHoverColor = await resolveCssColor(page, "var(--emr-navrail-item-hover)");
  await expect
    .poll(() => searchButton.evaluate((button) => getComputedStyle(button).boxShadow))
    .toMatch(/^(none|(?:rgba\(0, 0, 0, 0\).*))/);
  await searchButton.hover();
  await expect(searchButton).toHaveCSS("background-color", navRailHoverColor);
  await expect
    .poll(() =>
      navRail.evaluate((rail) => {
        const contents = rail.firstElementChild as HTMLElement | null;
        if (!contents) return null;
        const children = Array.from(contents.children) as HTMLElement[];
        const boxes = children.map((child) => child.getBoundingClientRect());
        const gaps = boxes.slice(1).map((box, index) =>
          Math.round(box.y - (boxes[index].y + boxes[index].height)),
        );
        const dividers = children
          .filter((child) => !child.querySelector("[aria-label]"))
          .map((child) => {
            const line = child.firstElementChild as HTMLElement | null;
            const wrapperBox = child.getBoundingClientRect();
            const lineBox = line?.getBoundingClientRect();
            return {
              wrapperHeight: Math.round(wrapperBox.height),
              lineHeight: lineBox ? Math.round(lineBox.height) : null,
              lineWidth: lineBox ? Math.round(lineBox.width) : null,
              padding: getComputedStyle(child).padding,
            };
          });
        return {
          contentGap: getComputedStyle(contents).rowGap,
          contentWidth: Math.round(contents.getBoundingClientRect().width),
          divider: dividers[0],
          gaps: [...new Set(gaps)],
        };
      }),
    )
    .toEqual({
      contentGap: "10px",
      contentWidth: 32,
      divider: {
        wrapperHeight: 1,
        lineHeight: 1,
        lineWidth: 24,
        padding: "0px 6px",
      },
      gaps: [10],
    });
  const newTabButton = page.getByRole("button", { name: "새 업무 탭" });
  await newTabButton.hover();
  await expect(newTabButton).toHaveCSS("background-color", topbarHoverColor);
  const activeWorkspaceTab = getWorkspaceTablist(page).getByRole("tab").first();
  await expect(activeWorkspaceTab).toHaveCSS("height", "32px");
  await expect(activeWorkspaceTab).toHaveCSS("font-size", "14px");
  await expect(activeWorkspaceTab).toHaveCSS("line-height", /^20(?:\.0004)?px$/);
  await expect(activeWorkspaceTab).toHaveCSS("letter-spacing", "0.196px");
  await expect(activeWorkspaceTab).toHaveCSS("padding-left", "8px");
  await expect(activeWorkspaceTab).toHaveCSS("padding-right", "10px");
  await expect(activeWorkspaceTab.locator("xpath=ancestor::*[@role='presentation'][1]")).toHaveCSS(
    "background-color",
    await resolveCssColor(page, "var(--emr-topbar-tab-active-bg)"),
  );
  await expect(activeWorkspaceTab.locator("xpath=ancestor::*[@role='presentation'][1]")).toHaveCSS(
    "border-color",
    await resolveCssColor(page, "var(--emr-topbar-tab-active-border)"),
  );
  const backButton = page.getByRole("button", { name: "탭 뒤로가기" });
  const forwardButton = page.getByRole("button", { name: "탭 앞으로가기" });
  await expect(backButton).toHaveCSS("width", "32px");
  await expect(forwardButton).toHaveCSS("width", "32px");
  await expect(backButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(forwardButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(workspaceTabsBar.getByRole("button", { name: "알림" })).toHaveCSS("width", "32px");
  await expect(workspaceTabsBar.getByRole("button", { name: "도움말" })).toHaveCSS("width", "32px");
  await expect(workspaceTabsBar.getByRole("button", { name: "설정" })).toHaveCount(0);
  await expect(workspaceTabsBar.getByRole("button", { name: /프로필 메뉴/ })).toHaveCSS("width", "48px");
  await expect(workspaceTabsBar.getByRole("button", { name: /프로필 메뉴/ })).toHaveCSS(
    "background-color",
    await resolveCssColor(page, "var(--emr-topbar-profile-bg)"),
  );
  await expect
    .poll(() =>
      workspaceTabsBar.evaluate((header) => {
        const left = header.firstElementChild as HTMLElement | null;
        const right = header.lastElementChild as HTMLElement | null;
        return {
          headerGap: getComputedStyle(header).columnGap,
          leftGap: left ? getComputedStyle(left).columnGap : null,
          rightGap: right ? getComputedStyle(right).columnGap : null,
          dividerCount: header.querySelectorAll("[data-testid='workspace-topbar-divider']").length,
        };
      }),
    )
    .toEqual({
      dividerCount: 0,
      headerGap: "16px",
      leftGap: "8px",
      rightGap: "10px",
    });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const navigationColumn = document.querySelector("[data-testid='shell-navigation-column']") as HTMLElement | null;
        const topbar = document.querySelector("[data-testid='workspace-tabs-bar']") as HTMLElement | null;
        const leadingSlot = document.querySelector("[data-testid='workspace-topbar-leading-slot']") as HTMLElement | null;
        const historyControls = document.querySelector("[data-testid='workspace-history-controls']") as HTMLElement | null;
        const tablist = document.querySelector("[role='tablist'][aria-label='열린 업무 탭']") as HTMLElement | null;
        if (!navigationColumn || !topbar || !leadingSlot || !historyControls || !tablist) return null;
        const navigationRect = navigationColumn.getBoundingClientRect();
        const topbarRect = topbar.getBoundingClientRect();
        const leadingRect = leadingSlot.getBoundingClientRect();
        const historyRect = historyControls.getBoundingClientRect();
        const tablistRect = tablist.getBoundingClientRect();
        return {
          historyGap: getComputedStyle(historyControls).columnGap,
          historyRightDelta: Math.round(historyRect.right - navigationRect.right),
          leadingShift: Math.round(topbarRect.x - leadingRect.x),
          navigationWidth: Math.round(navigationRect.width),
          tablistLeftDelta: Math.round(tablistRect.x - topbarRect.x),
          topbarGap: Math.round(topbarRect.x - navigationRect.right),
          state: topbar.dataset.modulePanel,
        };
      }),
    )
    .toEqual({
      historyGap: "4px",
      historyRightDelta: 0,
      leadingShift: 0,
      navigationWidth: 350,
      tablistLeftDelta: 0,
      topbarGap: 10,
      state: "open",
    });
  await expect(backButton).toBeDisabled();
  await expect(forwardButton).toBeDisabled();
});

test("workspace tab close button uses the Figma tiny ghost hover state", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const workspaceTabs = getWorkspaceTablist(page);
  await page.getByRole("button", { name: "새 업무 탭" }).click();

  const hoverColor = await resolveCssColor(page, "var(--emr-topbar-tab-hover-bg)");
  const closeHoverColor = await resolveCssColor(page, "var(--clair-color-atomic-black-alpha-4)");
  const closeHoverTextColor = await resolveCssColor(page, "var(--clair-color-atomic-neutral-800)");
  const closeButton = workspaceTabs.getByRole("button", { name: "조제/처치 탭 닫기" }).first();
  const tabContainer = closeButton.locator("xpath=ancestor::*[@role='presentation'][1]");
  const tabButton = tabContainer.getByRole("tab").first();

  await expect(tabButton).toHaveCSS("padding-right", "0px");
  await expect(tabContainer).toHaveCSS("min-width", "80px");
  await expect(tabContainer).toHaveCSS("max-width", "148px");
  await expect(tabContainer).toHaveCSS("width", "148px");
  await expect(closeButton).toHaveCSS("width", "18px");
  await expect(closeButton).toHaveCSS("height", "18px");
  await expect(closeButton.locator("svg")).toHaveCSS("width", "14px");
  await expect(closeButton.locator("svg")).toHaveCSS("height", "14px");
  await expect(closeButton).toHaveCSS("opacity", "0");
  await tabContainer.hover();
  await expect(closeButton).toHaveCSS("opacity", "1");
  await closeButton.hover();
  await expect(tabContainer).toHaveCSS("background-color", hoverColor);
  await expect(closeButton).toHaveCSS("background-color", closeHoverColor);
  await expect(closeButton).toHaveCSS("color", closeHoverTextColor);
});

test("workspace tab icons and labels use Figma neutral colors by tab state", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=open&aside=closed");

  const workspaceTabs = getWorkspaceTablist(page);
  const defaultTextColor = await resolveCssColor(page, "var(--clair-color-atomic-neutral-600)");
  const defaultIconColor = await resolveCssColor(page, "var(--clair-color-atomic-neutral-500)");
  const activeColor = await resolveCssColor(page, "var(--clair-color-atomic-neutral-800)");

  await page.getByRole("button", { name: "새 업무 탭" }).click();
  const inactiveTab = workspaceTabs.getByRole("tab").first();
  const activeTab = workspaceTabs.getByRole("tab").nth(1);

  await expect(inactiveTab).toHaveCSS("color", defaultTextColor);
  await expect(inactiveTab.locator("svg")).toHaveCSS("color", defaultIconColor);
  await expect(activeTab).toHaveCSS("color", activeColor);
  await expect(activeTab.locator("svg")).toHaveCSS("color", activeColor);
  await expect(activeTab.locator("svg")).toHaveCSS("width", "16px");
  await expect(activeTab.locator("svg")).toHaveCSS("height", "16px");

  await inactiveTab.hover();
  await expect(inactiveTab).toHaveCSS("color", activeColor);
  await expect(inactiveTab.locator("svg")).toHaveCSS("color", activeColor);
});

test("workspace topbar keeps collapsed panel history controls in the legacy slot", async ({ page }) => {
  await clearWorkspaceTabs(page);
  await page.goto("/w/clair-demo/dispensing?modulePanel=closed&aside=closed");

  await expect
    .poll(() =>
      page.evaluate(() => {
        const topbar = document.querySelector("[data-testid='workspace-tabs-bar']") as HTMLElement | null;
        const leadingSlot = document.querySelector("[data-testid='workspace-topbar-leading-slot']") as HTMLElement | null;
        const historyControls = document.querySelector("[data-testid='workspace-history-controls']") as HTMLElement | null;
        if (!topbar || !leadingSlot || !historyControls) return null;
        const topbarRect = topbar.getBoundingClientRect();
        const leadingRect = leadingSlot.getBoundingClientRect();
        const historyRect = historyControls.getBoundingClientRect();
        return {
          historyLeftDelta: Math.round(historyRect.x - topbarRect.x),
          leadingShift: Math.round(topbarRect.x - leadingRect.x),
          state: topbar.dataset.modulePanel,
        };
      }),
    )
    .toEqual({
      historyLeftDelta: 0,
      leadingShift: 0,
      state: "closed",
    });
});

test("PWA manifest exposes install shell metadata", async ({ request, page }) => {
  const response = await request.get("/manifest.webmanifest");

  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("application/manifest+json");

  const manifest = await response.json();

  expect(manifest).toMatchObject({
    name: "CLAiR EMR",
    short_name: "CLAiR",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#E9ECF2",
    theme_color: "#18181B",
  });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        src: "/pwa-icon-192.png?v=20261013-glass-default",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      }),
      expect.objectContaining({
        src: "/pwa-icon-512.png?v=20261013-glass-default",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      }),
      expect.objectContaining({
        src: "/pwa-icon-1024.png?v=20261013-glass-default",
        sizes: "1024x1024",
        type: "image/png",
        purpose: "any",
      }),
      expect.objectContaining({
        src: "/pwa-maskable-512.png?v=20261013-glass-default",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      }),
    ]),
  );

  for (const icon of manifest.icons) {
    const asset = await request.get(icon.src);
    expect(asset.ok(), `${icon.src} should be available at install time`).toBeTruthy();
    expect(asset.headers()["content-type"]).toContain("image/png");
    const bytes = await asset.body();
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes);
  }

  await page.goto(manifest.start_url);
  await expect(page.getByRole("heading", { name: "CLAiR EMR" })).toBeVisible();
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-touch-icon.png?v=20261013-glass-default",
  );
});
