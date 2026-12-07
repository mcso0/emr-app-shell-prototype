import { expect, type Page } from "@playwright/test";

/** The page loading indicator: a module's skeleton frame, or the centered spinner when it has none. */
export function pageLoading(page: Page) {
  return page.locator('[data-testid="page-loading-skeleton"], [data-testid="page-loading-state"]').first();
}

/** The indicator is announced as loading and sits centered in (or fills) its loading surface. */
export async function expectPageLoadingIndicator(page: Page) {
  const loading = pageLoading(page);
  await expect(loading).toBeVisible();
  await expect(loading).toHaveAttribute("role", "status");
  await expect(page.getByRole("status").filter({ hasText: "화면을 불러오는 중입니다" }).or(page.getByRole("status", { name: "화면을 불러오는 중입니다" })).first()).toBeVisible();
  const offset = await loading.evaluate((state) => {
    const surface = state.closest('[data-testid="page-loading-surface"]')!;
    const a = state.getBoundingClientRect();
    const b = surface.getBoundingClientRect();
    return { x: Math.abs(a.x + a.width / 2 - b.x - b.width / 2), y: Math.abs(a.y + a.height / 2 - b.y - b.height / 2) };
  });
  expect(offset.x).toBeLessThanOrEqual(1);
  expect(offset.y).toBeLessThanOrEqual(1);
}
