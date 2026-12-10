import { defineConfig } from "@playwright/test";

export type E2eFixtures = { organizations: Array<{ id: string; users: Record<string, string>; projectId: string }> };

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  globalSetup: "./e2e/global-setup.ts",
  webServer: [
    { command: "pnpm --filter api dev", url: "http://localhost:4000/health", reuseExistingServer: !process.env.CI, timeout: 120_000, env: { AUTH_LOGIN_RATE_LIMIT: "1000" } },
    { command: "pnpm --filter web dev", url: "http://localhost:3000/login", reuseExistingServer: !process.env.CI, timeout: 120_000 },
  ],
});
