import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";
import type { E2eFixtures } from "../playwright.config";

type EvidenceFixtures = { apiEvidence: void };
let recordEvidencePage: ((page: Page) => void) | null = null;

export function watchEvidencePage(page: Page) {
  recordEvidencePage?.(page);
}

export const test = base.extend<EvidenceFixtures>({
  apiEvidence: [async ({ page }, use, testInfo) => {
    const startedAt = Date.now();
    const events: Array<{ at: number; message: string }> = [];
    const requestEvents = new WeakMap<object, number>();
    const timestamp = () => `${Date.now() - startedAt}ms`;
    const apiUrl = (value: string) => {
      try {
        const url = new URL(value);
        return url.origin === "http://localhost:4000" ? url.pathname : null;
      } catch {
        return null;
      }
    };

    const watchPage = (observedPage: Page) => {
      observedPage.on("request", (request) => {
        const pathname = apiUrl(request.url());
        if (!pathname) return;
        requestEvents.set(request, events.push({ at: Date.now() - startedAt, message: `${timestamp()} ${request.method()} ${pathname} -> pending` }) - 1);
      });
      observedPage.on("response", (response) => {
        const index = requestEvents.get(response.request());
        if (index !== undefined) events[index].message = events[index].message.replace(" -> pending", ` -> ${response.status()}`);
      });
      observedPage.on("requestfailed", (request) => {
        const index = requestEvents.get(request);
        const pathname = apiUrl(request.url());
        const failure = request.failure()?.errorText ?? "unknown failure";
        if (index !== undefined) events[index].message = events[index].message.replace(" -> pending", ` -> -1 (${failure})`);
        else if (pathname) events.push({ at: Date.now() - startedAt, message: `${timestamp()} ${request.method()} ${pathname} -> -1 (${failure})` });
      });
      observedPage.on("framenavigated", (frame) => {
        if (frame === observedPage.mainFrame()) events.push({ at: Date.now() - startedAt, message: `${timestamp()} NAVIGATE ${frame.url()}` });
      });
    };
    recordEvidencePage = watchPage;
    watchPage(page);

    await use();
    recordEvidencePage = null;

    if (testInfo.status !== testInfo.expectedStatus) {
      events.sort((a, b) => a.at - b.at);
      const log = events.map(({ message }) => message).join("\n");
      console.log(`\nAPI and navigation evidence for ${testInfo.title}:\n${log}\n`);
      await testInfo.attach("api-calls.txt", { body: Buffer.from(log, "utf8"), contentType: "text/plain" });
    }
  }, { auto: true }],
});

const fixtures = JSON.parse(process.env.E2E_FIXTURES ?? "{}") as E2eFixtures;
export const org1 = fixtures.organizations[0];
export const org2 = fixtures.organizations[1];
export const password = process.env.SEED_PASSWORD ?? "";

export function alertWithText(page: Page, text: string) {
  return page.getByRole("alert").filter({ hasText: text });
}

export function conflictBanner(page: Page) {
  return alertWithText(page, "Someone else changed this task");
}

export async function login(page: Page, email: string, organizationId: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Organization ID").fill(organizationId);
  const loginResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/auth/login") && response.request().method() === "POST" && response.status() === 200,
  );
  const landingProjectsResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/v1/projects" && response.request().method() === "GET" && response.status() === 200;
  });
  await Promise.all([loginResponse, page.getByRole("button", { name: "Sign in" }).click()]);
  await landingProjectsResponse;
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
}

export async function apiLogin(request: APIRequestContext, email: string, organizationId: string) {
  const response = await request.post("http://localhost:4000/api/v1/auth/login", { data: { email, password, orgId: organizationId } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).accessToken as string;
}

export async function createTask(request: APIRequestContext, page: Page, email: string, organizationId: string, projectId: string, title: string) {
  const token = await apiLogin(request, email, organizationId);
  const response = await request.post("http://localhost:4000/api/v1/tasks", { headers: { Authorization: `Bearer ${token}` }, data: { projectId, title, description: null, status: "TODO", assigneeId: null, dueDate: null } });
  expect(response.ok()).toBeTruthy();
  const task = (await response.json()).data as { id: string; title: string; version: number };
  await page.goto(`/owner/projects/${projectId}`);
  await expect(page.getByRole("button", { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\(`) })).toBeVisible();
  return task.id;
}
