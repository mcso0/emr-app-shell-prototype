import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

// A short, stable group that protects the main screens and shared popups in mock auth mode.
// It only opens and closes surfaces, so it never changes the mock stores. CI runs it as a
// non-required job. Keep it small: module behavior belongs in the module specs.

test.use({ viewport: { width: 1920, height: 1080 } });

const pageErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-05-01T10:30:00+09:00"));
});

test.afterEach(async ({ page }) => {
  expect(pageErrors.get(page), "uncaught page errors").toEqual([]);
});

// The first key press can arrive before hydration, so repeat it until the popup is open.
async function openWithKeyboard(trigger: Locator, popup: Locator) {
  await expect(async () => {
    if (!(await popup.isVisible())) await trigger.press("Enter");
    await expect(popup).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

async function openReceptionForm(page: Page) {
  await page.goto("/w/clair-demo/reception?modulePanel=open&date=2026-05-01");
  await openWithKeyboard(
    page.getByRole("button", { name: "접수/예약 생성", exact: true }),
    page.getByRole("menu"),
  );
  await page.getByRole("menuitem", { name: "접수하기" }).click();
  await expect(page.getByRole("button", { name: "생성", exact: true })).toBeVisible();
}

const chartPath =
  "/w/clair-demo/treatment?scenario=kong-vomit&patientId=patient-kong&encounterId=encounter-kong-260501&modulePanel=open&aside=history";

const screens: Array<[name: string, path: string, text: string | RegExp]> = [
  ["home", "/w/clair-demo/home?date=2026-05-01", "26년 5월 1일"],
  ["reception", "/w/clair-demo/reception?modulePanel=open&date=2026-05-01", "접수/예약 생성"],
  ["chart", chartPath, "차트 작성 완료"],
  ["dispensing", "/w/clair-demo/dispensing?modulePanel=open&aside=closed&date=2026-05-01", "Maropitant 16mg T"],
  ["lab", "/w/clair-demo/lab?modulePanel=open&date=2026-05-01", "임상병리검사 결과지"],
  ["imaging", "/w/clair-demo/imaging?modulePanel=open&date=2026-05-01", "영상검사 Order 상세"],
  ["billing", "/w/clair-demo/billing?modulePanel=open&aside=open", "수납 요약"],
  ["customer", "/w/clair-demo/customer?modulePanel=open", "동물 검색"],
  ["hospital settings", "/w/clair-demo/orders?modulePanel=open&section=settings", "병원 기본 설정"],
];

for (const [name, path, text] of screens) {
  test(`${name} screen renders`, async ({ page }) => {
    await page.goto(path);
    const target = page.getByText(text).or(page.getByPlaceholder(text)).or(page.getByLabel(text));
    await expect(target.filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  });
}

test("login form keeps its labels and its disabled submit", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("이메일")).toBeEditable();
  await expect(page.getByRole("button", { name: "로그인", exact: true })).toBeDisabled();
});

test("a menu opens, moves with the keyboard, closes and returns focus", async ({ page }) => {
  await page.goto("/w/clair-demo/customer?modulePanel=open");
  const trigger = page.getByRole("button", { name: "환자/보호자 등록", exact: true });
  await openWithKeyboard(trigger, page.getByRole("menu"));
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem").nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("a dialog traps focus, closes with Escape and returns focus", async ({ page }) => {
  await page.goto("/w/clair-demo/customer?modulePanel=open");
  const trigger = page.getByRole("button", { name: "전역 통합 검색 열기" }).first();
  const dialog = page.getByRole("dialog");
  await openWithKeyboard(trigger, dialog);
  await expect(dialog.getByRole("textbox").or(dialog.getByRole("combobox")).first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("a select opens, chooses with the keyboard and shows the choice", async ({ page }) => {
  await openReceptionForm(page);
  const select = page.getByRole("combobox", { name: "예상소요시간" });
  await expect(select).toHaveText("30분");
  await openWithKeyboard(select, page.getByRole("listbox"));
  await expect(page.getByRole("option", { name: "30분", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(select).not.toHaveText("30분");
  await expect(select).toBeFocused();
});

test("the reception form shows its required fields", async ({ page }) => {
  await openReceptionForm(page);
  await expect(page.getByText("방문목적").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "진료과" })).toBeVisible();
});
