import { expect, test } from "@playwright/test";
import { loginIfConfigured } from "./helpers/auth";

test.describe("Leads date chips under API latency", () => {
  test.beforeEach(async ({ page }) => {
    await loginIfConfigured(page);
    await page.goto("/leads");
    await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  });

  test("clicked chip and header total show … on the next paint", async ({ page }) => {
    const today = page.getByRole("button", { name: "Today", exact: true });
    await today.click();

    const ellipsisChip = page.locator('[data-date-preset="today"]');
    await expect(ellipsisChip).toHaveText("…", { timeout: 500 });

    const headerTotal = page.locator("h1", { hasText: "Leads" }).locator("xpath=following-sibling::span[1]");
    await expect(headerTotal).toHaveText("…", { timeout: 500 });
  });

  test("All time chip shows … while scope reloads", async ({ page }) => {
    await page.getByRole("button", { name: "Today", exact: true }).click();
    await page.getByRole("button", { name: "All time", exact: true }).click();

    const allChip = page.locator('[data-date-preset="all"]');
    await expect(allChip).toHaveText("…", { timeout: 500 });
    await expect(
      page.locator("h1", { hasText: "Leads" }).locator("xpath=following-sibling::span[1]")
    ).toHaveText("…", { timeout: 500 });
  });
});