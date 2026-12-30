import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = [
  "/",
  "/games",
  "/games/ember-knight-genesis",
  "/fest",
  "/auth",
  "/legal",
  "/admin/calculator",
];

test("All key storefront & utility pages render with zero horizontal overflow at 390px and 1440px", async ({
  page,
}) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of PUBLIC_ROUTES) {
      const res = await page.goto(route, { waitUntil: "networkidle" });
      expect(res?.status(), `Unexpected HTTP status on ${route}`).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasOverflow, `Horizontal overflow detected on ${route} at ${width}px`).toBe(false);
    }
  }
});

test("Web demo runs in opaque-origin sandbox iframe and cannot read store cookies", async ({
  page,
}) => {
  await page.goto("/play/build-00001-web-demo", { waitUntil: "networkidle" });
  const iframe = page.locator('iframe[sandbox="allow-scripts"]');
  await expect(iframe).toBeVisible();
  const frame = page.frameLocator('iframe[sandbox="allow-scripts"]');
  await expect(frame.locator("#sandboxStatus")).toContainText("อ่านคุกกี้ร้านไม่ได้");
});
