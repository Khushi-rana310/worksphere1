import { expect } from "@playwright/test";
import { login, org1, test } from "./helpers";

test("MEMBER and OWNER have distinct navigation and member cannot enter owner URL", async ({ page }) => {
  await login(page, org1.users.MEMBER, org1.id);
  await expect(page).toHaveURL(/\/member\/projects$/);
  await expect(page.getByRole("link", { name: "WorkSphere" })).toHaveAttribute("href", "/member/projects");
  await page.goto("/owner/projects");
  await expect(page).toHaveURL(/\/login$/);
  await login(page, org1.users.OWNER, org1.id);
  await expect(page).toHaveURL(/\/owner\/projects$/);
  await expect(page.getByRole("link", { name: "WorkSphere" })).toHaveAttribute("href", "/owner/projects");
});
