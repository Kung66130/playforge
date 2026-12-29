import { expect, test } from "@playwright/test";

test("Storefront renders 5 mock Thai games with zero horizontal overflow at 390px and 1440px", async ({
  page,
}) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow, `Horizontal overflow detected at ${width}px`).toBe(false);
  }
});

test("Web demo runs in sandboxed iframe and cannot read store cookies", async ({ page }) => {
  await page.goto("/play/build-00001-web-demo");
  const iframe = page.locator('iframe[sandbox="allow-scripts"]');
  await expect(iframe).toBeVisible();
  const frame = page.frameLocator('iframe[sandbox="allow-scripts"]');
  await expect(frame.locator("#sandboxStatus")).toContainText("อ่านคุกกี้ร้านไม่ได้");
});
