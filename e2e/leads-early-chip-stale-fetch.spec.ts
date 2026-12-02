import { expect, test } from "@playwright/test";
import { loginIfConfigured } from "./helpers/auth";

type LeadRequestLog = {
  url: string;
  stack: string;
  atMs: number;
};

test.describe("Leads early Today chip vs slow initial fetch", () => {
  test.beforeEach(async ({ page }) => {
    await loginIfConfigured(page);
    await page.addInitScript(() => {
      const logs: LeadRequestLog[] = [];
      (window as unknown as { __leadsFetchLogs: LeadRequestLog[] }).__leadsFetchLogs =
        logs;
      const orig = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof Request
              ? input.url
              : String(input);
        if (url.includes("/api/leads")) {
          logs.push({
            url,
            stack: new Error().stack || "",
            atMs: Date.now(),
          });
        }
        return orig(input, init);
      };
    });
  });

  test("Today chip stays selected when initial all-time list resolves late", async ({
    page,
  }) => {
    const t0 = Date.now();
    await page.goto("/leads");
    await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();

    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Today", exact: true }).click();

    const todayChip = page.locator('[data-date-preset="today"]');
    await expect(todayChip).toHaveAttribute("data-date-preset", "today");

    await page.waitForTimeout(4000);

    await expect(todayChip).toHaveClass(/bg-dark-secondary/);

    const logs = await page.evaluate(() => {
      const list =
        (window as unknown as { __leadsFetchLogs?: LeadRequestLog[] })
          .__leadsFetchLogs ?? [];
      return list;
    });

    const staleAll = logs.filter(
      (entry) =>
        entry.url.includes("/api/leads") &&
        !entry.url.includes("datePreset=today") &&
        !entry.url.includes("datePreset=last") &&
        !entry.url.includes("datePreset=custom") &&
        entry.atMs > t0 + 800
    );

    const completedStale = staleAll.length > 0;
    test.info().annotations.push({
      type: "leads-fetch-log",
      description: JSON.stringify(logs.slice(-12), null, 2),
    });

    if (completedStale) {
      const sample = staleAll[0]!;
      test.info().annotations.push({
        type: "stale-request-stack",
        description: sample.stack,
      });
    }

    await expect(page).toHaveURL(/datePreset=today/);
    await expect(todayChip).toHaveClass(/bg-dark-secondary/);
  });
});