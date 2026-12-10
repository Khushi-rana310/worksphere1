import { expect } from "@playwright/test";
import { alertWithText, login, org1, password, test } from "./helpers";

test("OWNER login lands in owner layout and survives reload", async ({ page }) => {
  await login(page, org1.users.OWNER, org1.id);
  await expect(page).toHaveURL(/\/owner\/projects$/);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  const storage = await page.evaluate(() => ({ local: Object.values(localStorage), session: Object.values(sessionStorage) }));
  expect([...storage.local, ...storage.session].some((value) => /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./.test(value))).toBeFalsy();
});

test("wrong password is generic and logout protects routes", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(org1.users.OWNER);
  await page.getByLabel("Password").fill(`${password}-wrong`);
  await page.getByLabel("Organization ID").fill(org1.id);
  const signInButton = page.getByRole("button", { name: "Sign in" });
  await expect(signInButton).toBeEnabled();
  const [loginResponse] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/v1/auth/login") && response.request().method() === "POST"),
    signInButton.click(),
  ]);
  expect(loginResponse.status()).toBe(401);
  const loginAlert = alertWithText(page, "Invalid email, password, or organization");
  await expect(loginAlert).toContainText("Invalid email, password, or organization");
  const alertText = await loginAlert.innerText();
  expect(alertText).not.toContain(org1.users.OWNER);
  expect(alertText).not.toMatch(/not found|no such user|wrong password/i);
  await login(page, org1.users.OWNER, org1.id);
  await page.getByRole("button", { name: "Log out" }).click();
  await page.goto("/owner/projects");
  await expect(page).toHaveURL(/\/login$/);
});
