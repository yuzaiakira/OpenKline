import { expect, test } from "@playwright/test";

test("Studio and Terminal expose the shared searchable drawing catalog", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const studioPicker = page.getByRole("button", { name: /All drawing tools/ });
  await expect(studioPicker).toBeVisible();
  await studioPicker.click();
  const studioCatalog = page.getByRole("region", { name: "Drawing tool catalog" });
  await expect(studioCatalog).toBeVisible();
  const studioSearch = studioCatalog.getByRole("searchbox", { name: "Search drawing tools" });
  await expect(studioSearch).toBeFocused();
  await expect(studioCatalog.getByText("96 of 96 tools")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("task162-studio-drawing-catalog.png"), animations: "disabled" });
  await studioSearch.fill("fibonacci");
  await expect(studioCatalog.locator("[data-drawing-tool]").first()).toHaveAttribute("data-drawing-tool", /fibonacci/);
  await page.keyboard.press("Escape");
  await expect(studioCatalog).toBeHidden();

  await page.goto("/terminal");
  const terminalPicker = page.getByRole("button", { name: "Find drawing tools" });
  await expect(terminalPicker).toBeVisible();
  await terminalPicker.click();
  const terminalCatalog = page.getByRole("region", { name: "Drawing tool catalog" });
  await expect(terminalCatalog).toBeVisible();
  const terminalSearch = terminalCatalog.getByRole("searchbox", { name: "Search drawing tools" });
  await expect(terminalCatalog.locator("[data-drawing-tool]")).toHaveCount(97);
  await page.screenshot({ path: testInfo.outputPath("task162-terminal-drawing-catalog.png"), animations: "disabled" });
  await terminalSearch.fill("fibonacci");
  await expect(terminalCatalog.locator("[data-drawing-tool]").first()).toHaveAttribute("data-drawing-tool", /fibonacci/);
  await page.keyboard.press("Escape");
  await expect(terminalCatalog).toBeHidden();
});
