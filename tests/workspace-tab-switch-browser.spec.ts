import { expect, test, type Page } from "@playwright/test";

const tablist = (page: Page) => page.getByRole("tablist", { name: "열린 업무 탭" });
const mainMenu = (page: Page) => page.getByRole("navigation", { name: "워크스페이스 주요 메뉴" });

async function openLabInSecondTab(page: Page) {
  await page.goto("/w/clair-demo/home?modulePanel=open");
  await page.getByRole("button", { name: "새 업무 탭", exact: true }).click();
  await expect(tablist(page).getByRole("tab")).toHaveCount(2);
  await mainMenu(page).getByRole("link", { name: "임상병리검사", exact: true }).click();
  await expect(page).toHaveURL(/\/lab\?/);
  await expect(tablist(page).getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true");
}

test("switching workspace tabs does not wait for a server render", async ({ page }) => {
  await openLabInSecondTab(page);
  const serverRenders: string[] = [];
  await page.route("**/*", async (route) => {
    const headers = route.request().headers();
    if (!headers["rsc"] || headers["next-router-prefetch"]) return route.fallback();
    serverRenders.push(route.request().url());
    await route.abort();
  });

  await tablist(page).getByRole("tab").nth(0).click();
  await expect(page).toHaveURL(/\/home/);
  await expect(tablist(page).getByRole("tab").nth(0)).toHaveAttribute("aria-selected", "true");
  await tablist(page).getByRole("tab").nth(1).click();
  await expect(page).toHaveURL(/\/lab\?/);
  expect(serverRenders).toEqual([]);
});

test("switching between two tabs on the same screen adds no history entry", async ({ page }) => {
  await page.goto("/w/clair-demo/lab?modulePanel=open");
  const tabs = tablist(page).getByRole("tab");
  // The panel state joins the URL once the screen has settled.
  await expect(page).toHaveURL(/\/lab\?.*right=/);
  const settledUrl = page.url();
  await page.getByRole("button", { name: "새 업무 탭", exact: true }).click();
  await expect(tabs).toHaveCount(2);
  await mainMenu(page).getByRole("link", { name: "임상병리검사", exact: true }).click();
  await expect(page).toHaveURL(settledUrl);
  const before = await page.evaluate(() => history.length);

  for (const index of [0, 1, 0]) {
    await tabs.nth(index).click();
    await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(settledUrl);
  }
  expect(await page.evaluate(() => history.length)).toBe(before);

  // The selected tab still follows later moves.
  await mainMenu(page).getByRole("link", { name: "영상검사", exact: true }).click();
  await expect(page).toHaveURL(/\/imaging\?/);
  await expect(tabs.nth(0)).toContainText("영상");
  await expect(tabs.nth(1)).toContainText("검사");
});

test("a chart queue that answers after leaving the chart does not pull the user back", async ({ page }) => {
  // The sales demo workspace keeps its own chart selection, so use a regular one.
  await page.goto("/w/workspace-clair-cheongdam/home");
  await expect(mainMenu(page)).toBeVisible();
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const queueRead = (url: URL) => url.pathname.endsWith("/chart/live-queue");
  await page.route(queueRead, async (route) => {
    await held;
    await route.fallback();
  });
  const requested = page.waitForRequest((request) => queueRead(new URL(request.url())));
  await mainMenu(page).getByRole("link", { name: "진료/차트", exact: true }).click();
  await requested;
  await expect(page).toHaveURL(/\/treatment/);
  await mainMenu(page).getByRole("link", { name: "임상병리검사", exact: true }).click();
  // Wait until the new screen has settled, panel state included.
  await expect(page).toHaveURL(/\/lab\?.*right=/);

  const answered = page.waitForResponse((response) => queueRead(new URL(response.url())));
  release();
  await answered;
  await page.waitForTimeout(1_000);
  await expect(page).toHaveURL(/\/lab/);
  await expect(tablist(page).getByRole("tab", { selected: true })).toContainText("검사");
});
