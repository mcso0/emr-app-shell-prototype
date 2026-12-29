import { expect, test, type Page } from "@playwright/test";

const liveWorkspaceId = "workspace-clair-cheongdam";

async function freezeBrowserClock(page: Page, iso: string) {
  await page.addInitScript((fixedIso) => {
    const RealDate = Date;
    const fixedTime = new RealDate(fixedIso).getTime();

    class MockDate extends RealDate {
      constructor(value?: string | number | Date) {
        if (value === undefined) {
          super(fixedTime);
          return;
        }

        super(value);
      }

      static now() {
        return fixedTime;
      }
    }

    window.Date = MockDate as DateConstructor;
  }, iso);
}

async function mockWorkspaceWithDayStatuses(page: Page) {
  await freezeBrowserClock(page, "2026-07-14T10:26:00+09:00");
  await page.route(
    `**/api/workspaces/${liveWorkspaceId}/staff?date=*`,
    async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          ok: true,
          status: 200,
          staff: [
            {
              id: "49110000-0000-4000-8000-000000000003",
              displayName: "이수지",
              initial: "이",
              roles: ["vet"],
              status: "active",
              operationalStatus: {
                code: "available",
                label: "진료가능",
                source: "time_clock",
              },
            },
            {
              id: "49110000-0000-4000-8000-000000000004",
              displayName: "김도윤",
              initial: "김",
              roles: ["vet"],
              status: "active",
              operationalStatus: {
                code: "leave",
                label: "휴가중",
                source: "schedule",
              },
            },
            {
              id: "49110000-0000-4000-8000-000000000005",
              displayName: "박서연",
              initial: "박",
              roles: ["vet"],
              status: "active",
              operationalStatus: {
                code: "scheduled",
                label: "근무 예정",
                source: "schedule",
              },
            },
          ],
        },
      });
    },
  );
  await page.route(
    `**/api/workspaces/${liveWorkspaceId}/reception/queue**`,
    async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          ok: true,
          status: 200,
          queue: [],
          enforcedBy: "reception-queue-read",
        },
      });
    },
  );
  await page.route(
    `**/api/workspaces/${liveWorkspaceId}/reception/calendar/day?**`,
    async (route) => {
      await route.fulfill({
        status: 200,
        json: {
          ok: true,
          status: 200,
          records: [],
          enforcedBy: "reception-calendar-read",
        },
      });
    },
  );
}

test("toolbar keeps the full date and every control while it narrows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/w/clair-demo/reception?modulePanel=open&right=closed");

  const toolbar = page.getByTestId("schedule-toolbar");
  const heading = page.getByTestId("reception-date-heading");
  const businessHours = page.getByTestId("reception-business-hours-badge");
  const registration = toolbar.getByRole("button", {
    name: "환자/보호자 등록",
  });
  const create = page.getByTestId("schedule-check-in-button");
  const veterinarianFilter = page.getByTestId(
    "reception-veterinarian-filter-trigger",
  );
  const toolbarWidth = async () =>
    Math.round((await toolbar.boundingBox())?.width ?? 0);
  const fitsWithoutClipping = () =>
    toolbar.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const controls = [
        ...element.querySelectorAll<HTMLElement>(
          "button, [data-testid='reception-date-heading']",
        ),
      ].filter((control) => control.getClientRects().length > 0);

      return (
        element.scrollWidth <= element.clientWidth &&
        controls.every((control) => {
          const box = control.getBoundingClientRect();
          return box.left >= bounds.left && box.right <= bounds.right;
        })
      );
    });

  await expect(heading).toHaveText("26년 5월 1일(금)");
  await expect(businessHours).toHaveText("업무시간09:00-19:00");
  await expect(registration).toHaveText("환자/보호자 등록");
  await expect(create).toHaveText("접수/예약 생성");
  await expect(veterinarianFilter).toHaveText("이수지 +9", {
    useInnerText: true,
  });
  expect(await fitsWithoutClipping()).toBe(true);

  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await toolbarWidth()).toBeLessThanOrEqual(1010);
  expect(await toolbarWidth()).toBeGreaterThan(850);
  await expect(registration).toBeVisible();
  await expect(registration.getByText("환자/보호자 등록")).toBeHidden();
  await expect(registration).toHaveCSS("width", "32px");
  await expect(create).toHaveText("접수/예약 생성");
  await expect(heading).toHaveText("26년 5월 1일(금)");
  expect(await fitsWithoutClipping()).toBe(true);

  await page.setViewportSize({ width: 1100, height: 800 });
  expect(await toolbarWidth()).toBeLessThanOrEqual(850);
  expect(await toolbarWidth()).toBeGreaterThan(680);
  await expect(businessHours).toHaveText("09:00-19:00", {
    useInnerText: true,
  });
  await expect(create).toHaveText("생성", { useInnerText: true });
  await expect(create).toHaveAccessibleName("접수/예약 생성");
  await expect(heading).toHaveText("26년 5월 1일(금)");
  expect(await fitsWithoutClipping()).toBe(true);

  await page.setViewportSize({ width: 1040, height: 800 });
  expect(await toolbarWidth()).toBeLessThanOrEqual(680);
  expect(await toolbarWidth()).toBeGreaterThan(580);
  await expect(businessHours).toBeHidden();
  await expect(heading).toHaveText("5월 1일(금)", { useInnerText: true });
  await expect(heading).toHaveAttribute("aria-label", "26년 5월 1일(금) 표시 중");
  await expect(veterinarianFilter).toHaveText("이수지 +9", {
    useInnerText: true,
  });
  expect(await fitsWithoutClipping()).toBe(true);

  await page.setViewportSize({ width: 940, height: 800 });
  expect(await toolbarWidth()).toBeLessThanOrEqual(580);
  await expect(veterinarianFilter).toHaveText("10", { useInnerText: true });
  await expect(veterinarianFilter).toHaveAccessibleName("이수지 +9");
  expect(await fitsWithoutClipping()).toBe(true);
});

test("day arrows and 오늘 move the operating date", async ({ page }) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open&right=closed");

  const dateControl = page.getByTestId("reception-date-control");
  const heading = page.getByTestId("reception-date-heading");
  const today = dateControl.getByRole("button", { name: "오늘 일자로 이동" });

  await expect(heading).toHaveText("26년 5월 1일(금)");
  await expect(today).toBeDisabled();

  await dateControl.getByRole("button", { name: "다음 날짜" }).click();
  await expect(heading).toHaveText("26년 5월 2일(토)");
  await expect(page).toHaveURL(/date=2026-05-02/);
  await expect(today).toBeEnabled();

  await dateControl.getByRole("button", { name: "이전 날짜" }).click();
  await dateControl.getByRole("button", { name: "이전 날짜" }).click();
  await expect(heading).toHaveText("26년 4월 30일(목)");
  await expect(page).toHaveURL(/date=2026-04-30/);

  await today.click();
  await expect(heading).toHaveText("26년 5월 1일(금)");
  await expect(today).toBeDisabled();
});

test("lane header counts the day's visits and swaps the summary for its actions", async ({
  page,
}) => {
  await page.goto("/w/clair-demo/reception?modulePanel=open&right=closed");

  const lane = page
    .getByTestId("veterinarian-lane-header")
    .filter({ hasText: "이수지" });
  const summary = lane.getByTestId("veterinarian-lane-summary");
  const actions = lane.getByTestId("veterinarian-lane-header-actions");

  // 이수지 has three cards on the fixture day and one of them is a no-show.
  await expect(page.locator('[data-testid^="appointment-card-"]')).not.toHaveCount(0);
  await expect(lane.getByTestId("veterinarian-lane-schedule-count")).toHaveText(
    "2건",
  );
  await expect(summary).toHaveCSS("opacity", "1");
  await expect(actions).toHaveCSS("opacity", "0");

  await lane.hover();
  await expect(summary).toHaveCSS("opacity", "0");
  await expect(actions).toHaveCSS("opacity", "1");
  await expect(
    lane.getByRole("button", { name: "이수지 레인 숨기기" }),
  ).toBeVisible();
  await expect(
    lane.getByRole("button", { name: "이수지 수의사 옵션" }),
  ).toBeVisible();
});

test("lane header shows the day status on a solid veterinarian colour", async ({
  page,
}) => {
  await mockWorkspaceWithDayStatuses(page);
  await page.goto(`/w/${liveWorkspaceId}/reception?modulePanel=open`);

  await expect(page.getByTestId("veterinarian-operational-status")).toHaveText([
    "진료가능",
    "휴가중",
    "근무 예정",
  ]);

  const header = page.getByTestId("veterinarian-lane-header").first();
  const name = header.getByTestId("veterinarian-lane-name");
  const avatar = header.getByTestId("veterinarian-lane-avatar");

  await expect(header.getByTestId("veterinarian-lane-summary")).toHaveText(
    "진료가능·0건",
  );
  await expect(header).toHaveCSS("background-color", "rgb(49, 130, 206)");
  await expect(header).toHaveCSS("border-top-color", "rgb(99, 179, 237)");
  await expect(header).toHaveCSS("border-radius", "10px");
  await expect(header).toHaveCSS("height", "40px");
  await expect(header).toHaveCSS("column-gap", "8px");
  await expect(header).toHaveCSS("padding-left", "8px");
  await expect(header).toHaveCSS("padding-right", "12px");
  await expect(header).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(name).toHaveCSS("font-size", "14px");
  await expect(name).toHaveCSS("font-weight", "600");
  await expect(
    header.getByTestId("veterinarian-operational-status"),
  ).toHaveCSS("font-size", "13px");
  await expect(avatar).toHaveCSS("width", "24px");
  await expect
    .poll(() =>
      avatar.evaluate(
        (element) => getComputedStyle(element, "::after").borderTopWidth,
      ),
    )
    .toBe("0px");

  await header.hover();
  const hideButton = header.getByRole("button", { name: "이수지 레인 숨기기" });
  await expect(hideButton).toHaveCSS("width", "24px");
  await expect(hideButton).toHaveCSS("height", "24px");
  await hideButton.hover();
  await expect(hideButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0.08)");
});

test("veterinarian menu separates off-duty veterinarians when the day status is known", async ({
  page,
}) => {
  await mockWorkspaceWithDayStatuses(page);
  await page.goto(`/w/${liveWorkspaceId}/reception?modulePanel=open`);

  const trigger = page.getByTestId("reception-veterinarian-filter-trigger");
  await expect(trigger).toHaveText("이수지 +2", { useInnerText: true });
  await expect(async () => {
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true", {
      timeout: 1_000,
    });
  }).toPass();

  const menu = page.getByRole("menu");
  const groups = menu.getByRole("group");
  const working = groups.filter({ hasText: "오늘 근무 수의사" });
  const offDuty = groups.filter({ hasText: "휴무·휴가" });

  await expect(working.getByRole("menuitemcheckbox")).toHaveText([
    /이수지$/,
    /박서연$/,
  ]);
  await expect(offDuty.getByRole("menuitemcheckbox")).toHaveText([/김도윤$/]);
  await expect(menu.getByText("그 외 수의사")).toHaveCount(0);
});
