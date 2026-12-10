import { expect } from "@playwright/test";
import { alertWithText, login, org1, org2, test } from "./helpers";

test("org 1 cannot view an org 2 project", async ({ page }) => {
  await login(page, org1.users.OWNER, org1.id);
  const foreignProjectResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith(`/api/v1/projects/${org2.projectId}`) && response.request().method() === "GET",
  );
  await page.goto(`/owner/projects/${org2.projectId}`);
  const foreignProjectResponse = await foreignProjectResponsePromise;
  expect(foreignProjectResponse.status()).toBe(404);
  await expect(alertWithText(page, "Unable to load this project")).toContainText("Unable to load this project");
  await expect(page.locator("body")).not.toContainText("Synthetic Organization 2");
  await expect(page.locator("body")).not.toContainText("Synthetic Project 2");
  await expect(page.getByText("Synthetic Project 2", { exact: true })).toHaveCount(0);
});
