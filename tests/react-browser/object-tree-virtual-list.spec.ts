import { expect, test } from "@playwright/test";

test("React Object Tree synchronizes row capabilities, disabled state, identity, search, focus, and Strict Mode cleanup", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/lifecycle-verification");
  const fixture = page.getByRole("region", { name: "Object Tree synchronization fixture" });
  const viewport = fixture.locator('[data-object-virtual-list="true"]');
  const content = viewport.locator("[data-virtual-list-content]");
  const row = (key: string) => viewport.locator(`[data-virtual-list-key="${key}"]`);

  await expect(viewport).toHaveAttribute("data-virtual-list", "true");
  await expect(viewport.locator("[data-virtual-list-key]")).toHaveCount(11);
  const firstRow = row("row-0");
  const firstPrimary = firstRow.getByRole("button", { name: "Select row-0" });
  await expect(firstPrimary).toBeEnabled();
  await page.evaluate(() => {
    (window as Window & { __objectTreeStableRow?: Element | null }).__objectTreeStableRow = document.querySelector('[data-virtual-list-key="row-0"]');
  });

  await fixture.getByRole("button", { name: "Toggle list disabled" }).click();
  await expect(firstPrimary).toBeDisabled();
  await expect(firstRow.getByRole("button", { name: "Hide Object item 0" })).toBeDisabled();
  await fixture.getByRole("button", { name: "Toggle list disabled" }).click();
  await expect(firstPrimary).toBeEnabled();

  await fixture.getByRole("button", { name: "Toggle first row disabled" }).click();
  await expect(firstPrimary).toBeDisabled();
  await fixture.getByRole("button", { name: "Toggle first row disabled" }).click();
  await expect(firstPrimary).toBeEnabled();

  const seriesRow = row("row-1");
  const seriesRemove = seriesRow.getByRole("button", { name: "Remove series Object item 1" });
  const seriesColor = seriesRow.getByLabel("Object item 1 color");
  await expect(seriesRemove).toBeHidden();
  await expect(seriesColor).toBeHidden();
  await fixture.getByRole("button", { name: "Toggle series actions" }).click();
  await expect(seriesRemove).toBeVisible();
  await expect(seriesColor).toBeVisible();
  await seriesRemove.click();
  await expect(fixture.getByTestId("object-list-last-action")).toHaveText("remove:row-1");
  await seriesColor.fill("#12ab34");
  await expect(fixture.getByTestId("object-list-last-action")).toHaveText("set-color:row-1");
  await fixture.getByRole("button", { name: "Toggle series actions" }).click();
  await expect(seriesRemove).toBeHidden();
  await expect(seriesColor).toBeHidden();

  await fixture.getByRole("button", { name: "Replace item labels" }).click();
  await expect(firstRow).toContainText("Updated Object item 0");
  expect(await page.evaluate(() => {
    const state = window as Window & { __objectTreeStableRow?: Element | null };
    return state.__objectTreeStableRow === document.querySelector('[data-virtual-list-key="row-0"]');
  })).toBe(true);

  await fixture.getByRole("button", { name: "Toggle offscreen row disabled" }).click();
  await viewport.evaluate((element) => { element.scrollTop = 50 * 40; });
  const offscreenRow = row("row-50");
  await expect(offscreenRow).toBeVisible();
  await expect(offscreenRow.getByRole("button", { name: "Hide Object item 50" })).toBeDisabled();

  await fixture.getByRole("button", { name: "Select distant item" }).click();
  await expect(row("row-90")).toHaveAttribute("data-object-selected", "true");
  const distantPrimary = row("row-90").getByRole("button", { name: "Select row-90" });
  await distantPrimary.focus();
  await distantPrimary.press("Home");
  await expect(firstPrimary).toBeFocused();
  await firstPrimary.press("ArrowDown");
  await expect(row("row-1").getByRole("button", { name: "Object item 1, Fixture 1" })).toBeFocused();

  const search = fixture.getByRole("searchbox", { name: "Search Virtual list fixture" });
  await search.fill("Object item 50");
  await expect(content).toHaveAttribute("data-virtual-list-total", "1");
  await expect(row("row-50")).toBeVisible();
  await search.fill("");
  await expect(content).toHaveAttribute("data-virtual-list-total", "120");

  await fixture.getByRole("button", { name: "Unmount object list" }).click();
  await expect(fixture.locator('[data-object-virtual-list="true"]')).toHaveCount(0);
  await fixture.getByRole("button", { name: "Mount object list" }).click();
  await expect(fixture.locator('[data-object-virtual-list="true"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
