import { test, expect } from "@playwright/test";

const email = `user_${Date.now()}@example.com`;
const password = "Str0ngPass!2025";

test.describe("secure todo flow", () => {
  test("signup → create → toggle → edit → delete", async ({ page }) => {
    await page.goto("/auth/sign-up");
    await page.getByLabel(/name/i).fill("Test User");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign up/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

    const input = page.getByPlaceholder(/what needs to be done/i);
    await input.fill("buy milk");
    await page.getByRole("button", { name: /^add$/i }).click();

    const item = page.getByText("buy milk");
    await expect(item).toBeVisible();

    await page.getByRole("button", { name: /mark complete/i }).first().click();
    await expect(page.getByRole("button", { name: /mark incomplete/i }).first()).toBeVisible();

    await item.dblclick();
    await page.locator("input").nth(1).fill("buy oat milk");
    await page.locator("input").nth(1).press("Enter");
    await expect(page.getByText("buy oat milk")).toBeVisible();

    await page.getByRole("button", { name: /delete todo/i }).first().click();
    await expect(page.getByText("buy oat milk")).toHaveCount(0);
  });

  test("security headers are set", async ({ request }) => {
    const res = await request.get("/auth/sign-in");
    expect(res.headers()["content-security-policy"]).toBeTruthy();
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["referrer-policy"]).toBe("no-referrer");
  });
});
