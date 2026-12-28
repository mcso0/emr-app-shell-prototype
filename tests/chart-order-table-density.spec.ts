import { expect, test } from "@playwright/test";

const chartOrderUrl =
  "/w/clair-demo/treatment?scenario=kong-vomit&patientId=patient-kong&encounterId=encounter-kong-260501&modulePanel=open&aside=closed";

test("chart order header matches the compact count tabs and current actions", async ({
  page,
}) => {
  await page.goto(chartOrderUrl);

  const orderTabs = page.getByRole("group", { name: "처방/오더 분류" });
  const orderArea = page.locator("section").filter({ has: orderTabs });
  const allOrdersTab = orderTabs.getByRole("button", {
    name: /전체오더 \d+/,
    exact: true,
  });
  const allOrdersCount = allOrdersTab.locator('[data-slot="badge"]');

  await expect(orderTabs).toHaveCSS("gap", "4px");
  await expect(orderTabs).toHaveCSS("padding", "3px");
  await expect(allOrdersTab).toHaveCSS("min-height", "24px");
  await expect(allOrdersTab).toHaveCSS("min-width", "48px");
  await expect(allOrdersTab).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(allOrdersTab).not.toHaveCSS("box-shadow", "none");
  await expect(allOrdersCount).toHaveCSS("width", "16px");
  await expect(allOrdersCount).toHaveCSS("height", "16px");
  await expect(allOrdersCount).toHaveCSS("border-radius", "9999px");

  const orderToolbar = orderArea.locator(
    '[data-slot="chart-order-toolbar-actions"]',
  );
  await expect(orderToolbar.getByRole("button", { name: "PACS" })).toHaveCount(0);
  const detailedOrderButton = orderToolbar.getByRole("button", {
    name: "상세 오더",
  });
  await expect(detailedOrderButton).toBeVisible();
  await expect(
    detailedOrderButton.locator('[data-icon="inline-start"]'),
  ).toBeVisible();
});

test("chart order table defaults to standard 40px rows", async ({ page }) => {
  await page.goto(chartOrderUrl);

  const table = page.getByRole("table", { name: "처방/오더 테이블" });
  const firstRow = table.locator("tbody > tr").first();
  const densityTrigger = page.getByRole("button", {
    name: "테이블 보기 밀도: 기본 간격",
    exact: true,
  });

  await expect(firstRow).toBeVisible();
  await expect(densityTrigger).toBeVisible();
  await expect(table).toHaveAttribute("data-emr-density", "standard");
  await expect(firstRow).toHaveCSS("height", "40px");
  await expect(firstRow.locator("td").first()).toHaveCSS("height", "40px");
  await densityTrigger.click();
  await expect(
    page.getByRole("menuitemradio", { name: "기본 간격", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
});

test("chart order table changes density and resets to standard on reload", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto(chartOrderUrl);

  const orderArea = page.locator("section").filter({
    has: page.getByRole("group", { name: "처방/오더 분류" }),
  });
  const densityTrigger = orderArea.getByRole("button", {
    name: /^테이블 보기 밀도:/,
  });
  const table = orderArea.getByRole("table", { name: "처방/오더 테이블" });
  const firstRow = table.locator("tbody > tr").first();

  await expect(firstRow).toBeVisible();
  for (const { label, density, height } of [
    { label: "좁은 간격", density: "compact", height: 36 },
    { label: "넓은 간격", density: "comfortable", height: 52 },
    { label: "기본 간격", density: "standard", height: 40 },
  ]) {
    await densityTrigger.click();
    await page.getByRole("menuitemradio", { name: label, exact: true }).click();
    await expect(densityTrigger).toHaveAccessibleName(`테이블 보기 밀도: ${label}`);
    await expect(table).toHaveAttribute("data-emr-density", density);
    await expect(firstRow).toHaveCSS("height", `${height}px`);
    const cellHeights = await firstRow.locator("td").evaluateAll((cells) =>
      cells.map((cell) => cell.getBoundingClientRect().height),
    );
    expect(cellHeights.length).toBeGreaterThan(0);
    expect(cellHeights.every((cellHeight) => cellHeight === height)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
  }

  await densityTrigger.click();
  await page.getByRole("menuitemradio", { name: "좁은 간격", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(table).toHaveAttribute("data-emr-density", "compact");
  await page.reload();
  await expect(table).toHaveAttribute("data-emr-density", "standard");
  await expect(densityTrigger).toHaveAccessibleName("테이블 보기 밀도: 기본 간격");
  await expect(firstRow).toHaveCSS("height", "40px");
});

test("chart order toolbar uses icon buttons only while its labels do not fit", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(chartOrderUrl);

  const actions = page.locator('[data-slot="chart-order-toolbar-actions"]');
  const toolbar = actions.locator("xpath=..");
  const sort = actions.getByTestId("chart-order-sort");
  const density = actions.getByRole("button", { name: /^테이블 보기 밀도:/ });
  const overflow = () =>
    toolbar.evaluate((element) => element.scrollWidth - element.clientWidth);
  const setToolbarWidth = (width: number | null) =>
    toolbar.evaluate((element, next) => {
      element.style.width = next === null ? "" : `${next}px`;
    }, width);

  await expect(page.getByTestId("chart-order-footer")).toBeVisible();
  await expect(sort).toHaveText("정렬");
  await expect(density).toHaveText("기본 간격");
  await expect(actions.getByRole("button", { name: /세트 모두|검사결과 분석/ })).toHaveCount(0);

  // The full-label width is the switch point: one pixel less turns on the icons.
  await setToolbarWidth(400);
  await expect(sort).toHaveText("");
  await setToolbarWidth(null);
  await expect(sort).toHaveText("정렬");
  const fullWidth = await toolbar.evaluate((element) => {
    const [tabs, buttons] = Array.from(element.children) as HTMLElement[];
    const style = getComputedStyle(element);
    return Math.ceil(
      tabs.getBoundingClientRect().width +
        buttons.getBoundingClientRect().width +
        parseFloat(style.columnGap) +
        parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight),
    );
  });
  await setToolbarWidth(fullWidth);
  await expect(sort).toHaveText("정렬");
  expect(await overflow()).toBe(0);
  await setToolbarWidth(fullWidth - 2);
  await expect(sort).toHaveText("");
  await expect(density).toHaveText("");
  await expect(density).toHaveCSS("width", "28px");
  await expect(actions.getByRole("button", { name: "검색" })).toHaveCSS("width", "28px");
  await expect(actions.getByRole("button", { name: "필터" })).toHaveCSS("width", "28px");
  await expect(actions.getByRole("button", { name: "상세 오더" })).toHaveText("상세 오더");
  expect(await overflow()).toBe(0);

  await sort.hover();
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText("정렬: 기본순");
  await density.click();
  await page.getByRole("menuitemradio", { name: "좁은 간격" }).click();
  await page.keyboard.press("Escape");
  await expect(density).toHaveAccessibleName("테이블 보기 밀도: 좁은 간격");
  await expect(density).toHaveText("");

  await setToolbarWidth(null);
  await expect(density).toHaveText("좁은 간격");
  await expect(sort).toHaveText("정렬");
});
