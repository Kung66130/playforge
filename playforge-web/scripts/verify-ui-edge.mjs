/**
 * Zero-download UI Responsive (390px / 1440px) & Web Sandbox Cookie Isolation check
 * Uses system Microsoft Edge via globally installed Playwright.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const globalNpm = path.join(process.env.APPDATA || "", "npm", "node_modules");
const { chromium } = require(path.join(globalNpm, "playwright"));

const BASE = process.env.PLAYFORGE_E2E_URL || "http://127.0.0.1:3109";
const PUBLIC_ROUTES = [
  "/",
  "/games",
  "/games/ember-knight-genesis",
  "/fest",
  "/auth",
  "/legal",
  "/admin/calculator",
];

async function run() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    console.log(`\nRunning Edge UI Responsive & Sandbox Verification against ${BASE}\n`);

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of PUBLIC_ROUTES) {
        const res = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
        assert.ok(res && res.status() < 400, `Unexpected HTTP ${res?.status()} on ${route}`);
        const h1Visible = await page.locator("h1").first().isVisible();
        assert.ok(h1Visible, `Missing visible <h1> on ${route} at ${width}px`);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        assert.ok(
          overflow <= 1,
          `Horizontal overflow of ${overflow}px detected on ${route} at ${width}px`
        );
      }
      console.log(`  ✓ All ${PUBLIC_ROUTES.length} routes passed at ${width}px with zero horizontal overflow`);
    }

    // Verify sandboxed iframe cannot read store cookies or parent document
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/play/build-00001-web-demo`, { waitUntil: "networkidle" });
    const iframe = page.locator('iframe[sandbox="allow-scripts"]');
    await iframe.waitFor({ state: "visible", timeout: 10000 });
    const frame = page.frameLocator('iframe[sandbox="allow-scripts"]');
    const sbText = await frame.locator("#sandboxStatus").textContent({ timeout: 10000 });
    assert.ok(
      sbText && sbText.includes("อ่านคุกกี้ร้านไม่ได้"),
      `Unexpected sandbox status text: ${sbText}`
    );
    console.log(`  ✓ Web Demo sandbox isolation verified in real Edge browser: ${sbText.trim()}`);

    console.log("\nSummary: Edge UI Responsive (390px/1440px) + Sandbox Cookie Check PASSED.\n");
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
