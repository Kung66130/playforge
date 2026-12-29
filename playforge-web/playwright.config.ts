import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:3000",
    // Uses existing Microsoft Edge on Windows so no 150MB Chromium download is required
    channel: "msedge",
    headless: true,
  },
});
