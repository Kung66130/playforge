import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  use: {
    baseURL: process.env.PLAYFORGE_E2E_URL || "http://127.0.0.1:3109",
    // Uses Microsoft Edge pre-installed on Windows (0 MB Chromium download)
    channel: "msedge",
    headless: true,
  },
});
