import { defineConfig, devices } from "@playwright/test";

const previewUrl = "http://127.0.0.1:4173/long-march-rts/";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  timeout: 90_000,
  // The growing full smoke matrix must finish; individual test limits stay unchanged.
  globalTimeout: 36 * 60_000,
  expect: { timeout: 15_000 },
  ...(process.env.CI ? { workers: 1 } : {}),
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: previewUrl,
    trace: "on-first-retry",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  webServer: {
    command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4173",
    url: previewUrl,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium-desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit-ipad-pro",
      use: {
        ...devices["iPad Pro 11 landscape"],
        browserName: "webkit",
      },
    },
  ],
});
