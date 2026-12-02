import { expect, test } from "@playwright/test";

test("button gallery exposes Figma-aligned text button sizing and states", async ({ page }) => {
  await page.goto("/button-gallery");

  const defaultButton = page.getByTestId("text-default-default-enable");
  await expect(defaultButton).toBeVisible();
  await expect(defaultButton).toHaveCSS("height", "32px");
  await expect(defaultButton).toHaveCSS("border-radius", "8px");

  await defaultButton.hover();
  await page.waitForTimeout(250);
  const hoverBackground = await defaultButton.evaluate((button) => {
    const normalizeColor = (color: string) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        throw new Error("Canvas 2D context is unavailable.");
      }
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data).join(",");
    };

    const rootStyle = getComputedStyle(document.documentElement);
    const result = {
      actual: normalizeColor(getComputedStyle(button).backgroundColor),
      expected: normalizeColor(rootStyle.getPropertyValue("--command-hover")),
    };
    return result;
  });
  expect(hoverBackground.actual).toBe(hoverBackground.expected);

  const disabledButton = page.getByTestId("text-xs-default-disable");
  await expect(disabledButton).toBeDisabled();
  await expect(disabledButton).toHaveCSS("height", "24px");
  await expect(disabledButton).toHaveCSS("opacity", "0.5");

  const destructiveButton = page.getByTestId("text-default-destructive-enable");
  const destructiveColors = await destructiveButton.evaluate((button) => {
    const normalizeColor = (color: string) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        throw new Error("Canvas 2D context is unavailable.");
      }
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data).join(",");
    };

    const rootStyle = getComputedStyle(document.documentElement);
    const buttonStyle = getComputedStyle(button);

    return {
      background: normalizeColor(buttonStyle.backgroundColor),
      backgroundToken: normalizeColor(rootStyle.getPropertyValue("--status-danger")),
      border: normalizeColor(buttonStyle.borderColor),
      borderToken: normalizeColor(rootStyle.getPropertyValue("--status-danger-border")),
      text: normalizeColor(buttonStyle.color),
      textToken: normalizeColor(rootStyle.getPropertyValue("--status-danger-fg")),
    };
  });
  expect(destructiveColors.background).toBe(destructiveColors.backgroundToken);
  expect(destructiveColors.border).toBe(destructiveColors.borderToken);
  expect(destructiveColors.text).toBe(destructiveColors.textToken);

  const destructiveHoverButton = page.getByTestId("text-default-destructive-hover");
  const destructiveHoverColors = await destructiveHoverButton.evaluate((button) => {
    const normalizeColor = (color: string) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        throw new Error("Canvas 2D context is unavailable.");
      }
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data).join(",");
    };

    const rootStyle = getComputedStyle(document.documentElement);
    const buttonStyle = getComputedStyle(button);

    return {
      background: normalizeColor(buttonStyle.backgroundColor),
      backgroundToken: normalizeColor(rootStyle.getPropertyValue("--status-danger-hover")),
      text: normalizeColor(buttonStyle.color),
      textToken: normalizeColor(rootStyle.getPropertyValue("--status-danger-fg")),
    };
  });
  expect(destructiveHoverColors.background).toBe(destructiveHoverColors.backgroundToken);
  expect(destructiveHoverColors.text).toBe(destructiveHoverColors.textToken);
});

test("button gallery exposes icon button sizes", async ({ page }) => {
  await page.goto("/button-gallery");

  const xsGhostIconButton = page.getByTestId("icon-icon-xs-ghost-enable");
  await expect(xsGhostIconButton).toBeVisible();
  await expect(xsGhostIconButton).toHaveCSS("width", "24px");
  await expect(xsGhostIconButton).toHaveCSS("height", "24px");
  await expect(xsGhostIconButton.locator("svg")).toHaveCSS("width", "12px");

  const defaultIconButton = page.getByTestId("icon-icon-default-enable");
  await expect(defaultIconButton).toBeVisible();
  await expect(defaultIconButton).toHaveCSS("width", "32px");
  await expect(defaultIconButton).toHaveCSS("height", "32px");
  await expect(defaultIconButton).toHaveCSS("border-radius", "8px");
});
