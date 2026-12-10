import { expect } from "@playwright/test";
import { createTask, login, org1, test } from "./helpers";

test("OWNER sees and edits a uniquely created task across reload", async ({ page, request }) => {
  const createdTitle = `E2E task ${Date.now()}`;
  const editedTitle = `${createdTitle} edited`;
  await login(page, org1.users.OWNER, org1.id);
  await createTask(request, page, org1.users.OWNER, org1.id, org1.projectId, createdTitle);
  await page.getByRole("button", { name: new RegExp(createdTitle) }).click();
  await expect(page.getByRole("heading", { name: "Edit task" })).toBeVisible();
  await page.getByLabel("Title").fill(editedTitle);
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByRole("button", { name: new RegExp(editedTitle) })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: new RegExp(editedTitle) })).toBeVisible();
});
