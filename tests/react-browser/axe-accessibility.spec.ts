import AxeBuilder from "@axe-core/playwright";
import { expect, placeVisibleChartPoint, studioChartCanvas, tapStudioControl, test } from "./studio-test.js";

// Keep axe audits serial: Studio DOM mutations from parallel workers can race
// with accessibility tree snapshots on the shared production server.
test.describe.configure({ mode: "serial" });

test("Studio home has no serious axe-core WCAG 2.2 AA violations in the initial shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Objects" })).toBeVisible();
  await expect(studioChartCanvas(page)).toHaveCount(1);

  const results = await new AxeBuilder({ page })
    .include("header")
    .include('[aria-label="Object tree"]')
    .include('[aria-label="Watchlists"]')
    .include('[aria-label="Watchlist actions"]')
    .include('[aria-label="Active chart settings"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
});

test("Studio dialog and Object Tree state changes remain free of serious axe violations", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 0));
  const trend = page.getByRole("button", { name: "Trend", exact: true });
  await tapStudioControl(page, trend);
  await expect(trend).toHaveAttribute("aria-pressed", "true");
  await placeVisibleChartPoint(page, 0.35, 0.3);
  await placeVisibleChartPoint(page, 0.7, 0.45);
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  await expect(objectTree).toHaveAttribute("data-object-tree-ready", "true");
  await tapStudioControl(page, objectTree.getByRole("button", { name: "Hide drawing-1", exact: true }));
  await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "false");

  const rename = page.getByRole("button", { name: "Rename watchlist", exact: true });
  await expect(rename).toBeVisible();
  await tapStudioControl(page, rename);
  const dialog = page.getByRole("dialog", { name: "Rename watchlist" });
  await expect(dialog).toBeVisible();

  const results = await new AxeBuilder({ page })
    .include('[aria-label="Object tree"]')
    .include('[role="dialog"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  await tapStudioControl(page, dialog.getByRole("button", { name: "Cancel", exact: true }));
  await expect(dialog).toBeHidden();
});

test("Studio Object Tree lock/unlock cycle stays free of serious axe WCAG 2.2 AA violations", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 0));
  const trend = page.getByRole("button", { name: "Trend", exact: true });
  await tapStudioControl(page, trend);
  await expect(trend).toHaveAttribute("aria-pressed", "true");
  await placeVisibleChartPoint(page, 0.32, 0.28);
  await placeVisibleChartPoint(page, 0.68, 0.48);
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  await expect(objectTree).toHaveAttribute("data-object-tree-ready", "true");
  await tapStudioControl(page, objectTree.getByRole("button", { name: "Lock drawing-1", exact: true }));
  await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-locked", "true");

  const results = await new AxeBuilder({ page })
    .include('[aria-label="Object tree"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
});
