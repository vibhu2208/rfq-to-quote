import { expect, test } from "@playwright/test";
import { loginIfConfigured } from "./helpers/auth";

async function openEditableQuote(page: import("@playwright/test").Page) {
  await page.goto("/quotes");
  const firstRow = page.locator("table tbody tr").first();
  await expect(firstRow).toBeVisible({ timeout: 30_000 });
  const quoteLink = firstRow.getByRole("link").first();
  const href = await quoteLink.getAttribute("href");
  expect(href).toMatch(/\/quotes\//);
  await quoteLink.click();
  await expect(page.getByRole("button", { name: "Preview" })).toBeVisible({
    timeout: 30_000,
  });
  return href!;
}

test.describe("Quote autosave under API latency", () => {
  test.beforeEach(async ({ page }) => {
    await loginIfConfigured(page);
  });

  test("rapid term fields persist after save and reload", async ({ page }) => {
    await openEditableQuote(page);
    const commercial = page.locator("#quote-commercial");
    const payment = commercial.getByRole("textbox").nth(0);
    const validity = commercial.getByRole("textbox").nth(1);
    const delivery = commercial.getByRole("textbox").nth(2);

    await payment.fill("Net 45");
    await validity.fill("21 days");
    await delivery.fill("5 working days");

    await expect(page.getByText("Saved", { exact: true })).toBeVisible({
      timeout: 20_000,
    });

    await page.reload();
    await expect(page.getByRole("button", { name: "Preview" })).toBeVisible();
    const commercialAfter = page.locator("#quote-commercial");
    await expect(commercialAfter.getByRole("textbox").nth(0)).toHaveValue(
      "Net 45"
    );
    await expect(commercialAfter.getByRole("textbox").nth(1)).toHaveValue(
      "21 days"
    );
    await expect(commercialAfter.getByRole("textbox").nth(2)).toHaveValue(
      "5 working days"
    );
  });

  test("slow validity typing persists full text on blur and reload", async ({
    page,
  }) => {
    await openEditableQuote(page);
    const validity = page
      .locator("#quote-commercial")
      .getByRole("textbox")
      .nth(1);

    await validity.fill("31");
    await page.waitForTimeout(400);
    await validity.type(" working", { delay: 120 });
    await page.waitForTimeout(400);
    await validity.type(" days", { delay: 120 });
    await validity.blur();

    await expect(page.getByText("Saved", { exact: true })).toBeVisible({
      timeout: 20_000,
    });

    await page.reload();
    await expect(
      page.locator("#quote-commercial").getByRole("textbox").nth(1)
    ).toHaveValue("31 working days");
  });

  test("preview close after edits does not show another-tab conflict", async ({
    page,
  }) => {
    await openEditableQuote(page);
    const commercial = page.locator("#quote-commercial");
    await commercial.getByRole("textbox").nth(0).fill("Against delivery");
    await commercial.getByRole("textbox").nth(1).fill("14 days");

    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Close preview" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await commercial.getByRole("textbox").nth(2).fill("3 days");
    await commercial.getByRole("textbox").nth(0).fill("Net 7");

    await expect(page.getByText("Saved", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByText(/saved in another tab/i)
    ).not.toBeVisible();
  });
});