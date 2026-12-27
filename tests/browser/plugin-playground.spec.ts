import { expect, test } from "@playwright/test";

test("plugin playground manages independent instances, dependencies, commands, state, and rollback", async ({ page }, testInfo) => {
  await page.goto("/examples/plugins/plugin-playground.html");
  await page.waitForFunction(() => {
    const state = (globalThis as typeof globalThis & { __openklinePluginPlayground?: { charts: unknown[] } }).__openklinePluginPlayground;
    return state?.charts.length === 2;
  });
  await expect(page.getByRole("heading", { name: "Plugin Playground" })).toBeVisible();
  await expect(page.locator(".chart-host canvas")).toHaveCount(2);

  const card = (id: string) => page.locator(`[data-plugin-id="${id}"]`);
  await card("example.palette-command").getByRole("button", { name: "Install on Chart A" }).click();
  await expect(page.getByRole("status").filter({ hasText: /could not be installed: Missing plugin dependency/ })).toBeVisible();
  await card("example.palette-base").getByRole("button", { name: "Install on Chart A" }).click();
  await card("example.palette-command").getByRole("button", { name: "Install on Chart A" }).click();
  await card("example.palette-base").getByRole("button", { name: "Remove from Chart A" }).click();
  await expect(page.getByRole("status").filter({ hasText: /active plugins depend on it/ })).toBeVisible();
  await card("example.palette-command").getByRole("button", { name: "Remove from Chart A" }).click();
  await card("example.palette-base").getByRole("button", { name: "Remove from Chart A" }).click();

  await card("example.preferences").getByRole("button", { name: "Install on Chart A" }).click();
  await card("example.preferences").getByRole("button", { name: "Install on Chart B" }).click();
  await page.getByRole("button", { name: "Run preference command" }).click();
  await page.getByRole("button", { name: "Copy saved state A → B" }).click();
  const states = await page.evaluate(() => {
    const charts = (globalThis as typeof globalThis & { __openklinePluginPlayground: { charts: Array<{ getPluginState(id: string): Record<string, unknown> }> } }).__openklinePluginPlayground.charts;
    return charts.map((chart) => chart.getPluginState("example.preferences"));
  });
  expect(states[0]).toMatchObject({ runCount: 1, accent: "#58a6a6" });
  expect(states[1]).toEqual(states[0]);

  await card("example.close-offset").getByRole("button", { name: "Install on Chart B" }).click();
  await card("example.marker-drawing").getByRole("button", { name: "Install on Chart A" }).click();
  await card("example.guide-overlay").getByRole("button", { name: "Install on Chart A" }).click();
  await expect(card("example.close-offset").locator(".plugin-state").nth(1)).toHaveText("Installed");
  await expect(card("example.marker-drawing").locator(".plugin-state").first()).toHaveText("Installed");
  await card("example.marker-drawing").getByRole("button", { name: "Use on Chart A" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Click a candle in Chart A to place the marker." })).toBeVisible();

  await card("example.activation-failure").getByRole("button", { name: "Install on Chart B" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Intentional activation failure/ })).toBeVisible();
  await expect(card("example.activation-failure").locator(".plugin-state").nth(1)).toHaveText("Not installed");
  await expect(page.getByRole("heading", { name: "Commands" })).toBeVisible();
  await page.getByLabel("Theme").selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.screenshot({ path: testInfo.outputPath("plugin-playground.png"), fullPage: true, animations: "disabled" });
});
