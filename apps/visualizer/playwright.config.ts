import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry on CI: a test that passes on retry is reported as flaky, not hidden.
  retries: process.env.CI ? 1 : 0,
  // GitHub's runners have 4 vCPUs; Playwright's CI default of 1 worker took 5.7 min for the suite.
  ...(process.env.CI ? { workers: 3 } : {}),
  reporter: "list",
  use: { baseURL: "http://localhost:4175" },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...(process.env.CI ? {} : { channel: "chrome" }) },
    },
  ],
  webServer: {
    command: "pnpm exec next start -p 4175",
    url: "http://localhost:4175",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
