import { expect, test } from "@playwright/test";
import { loginIfConfigured } from "./helpers/auth";

test.describe("Clients detail dialog", () => {
  test.beforeEach(async ({ page }) => {
    await loginIfConfigured(page);
    await page.goto("/clients");
    await expect(page.getByRole("heading", { name: "Clients" })).toBeVisible();
  });

  test("Escape during loading closes quickly and restores pointer events", async ({
    page,
  }) => {
    const row = page.getByRole("row", { name: /C-0003/i }).first();
    if ((await row.count()) === 0) {
      test.skip(true, "C-0003 not in this database — seed or pick another client for local runs.");
    }

    await row.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Loading quotes and leads/i)).toBeVisible();

    const closedAt = performance.now();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 300 });
    expect(performance.now() - closedAt).toBeLessThan(300);

    const bodyPe = await page.evaluate(() => document.body.style.pointerEvents);
    expect(bodyPe === "" || bodyPe === "auto").toBeTruthy();

    await page.waitForTimeout(2500);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const bodyPeAfter = await page.evaluate(() => document.body.style.pointerEvents);
    expect(bodyPeAfter === "" || bodyPeAfter === "auto").toBeTruthy();
  });
});