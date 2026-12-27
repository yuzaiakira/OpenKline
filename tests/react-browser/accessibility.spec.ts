import { expect, placeVisibleChartPoint, studioChartCanvas, tapStudioControl, test } from "./studio-test.js";

// Serialize accessibility dialog cases: shared Studio state + focus timing are
// sensitive under default multi-worker contention on the Next.js app.
test.describe.configure({ mode: "serial" });

test("Studio interactive controls expose names, keyboard focus, status, and dialog semantics", async ({ page }) => {
  await page.goto("/");
  const unnamed = await page.evaluate(() => {
    const visible = (element: Element) => {
      const node = element as HTMLElement;
      return node.getClientRects().length > 0 && getComputedStyle(node).visibility !== "hidden";
    };
    const labelFor = (element: Element) => {
      const node = element as HTMLElement;
      const labelledBy = node.getAttribute("aria-labelledby");
      const labelledText = labelledBy === null ? "" : labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
      const labelText = node.closest("label")?.textContent ?? "";
      const ariaText = node.getAttribute("aria-label") ?? "";
      return (ariaText || labelledText || labelText || node.textContent || "").replace(/\s+/g, " ").trim();
    };
    return Array.from(document.querySelectorAll("button,input,select,textarea,[role=button]"))
      .filter(visible)
      .filter((element) => (element as HTMLInputElement).type !== "hidden")
      .filter((element) => labelFor(element).length === 0)
      .map((element) => element.outerHTML.slice(0, 200));
  });
  expect(unnamed).toEqual([]);

  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  await expect(page.locator('[aria-live="polite"]').first()).toBeAttached();

  await page.getByRole("button", { name: "Rename watchlist", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Rename watchlist" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Dialog value")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
});

test("Studio publishes active chart readiness before enabling drawing actions", async ({ page }) => {
  await page.goto("/");
  const workspace = page.getByRole("region", { name: "OpenKline multi-chart workspace" });
  await expect(workspace).toHaveAttribute("data-studio-active-chart-ready", "true");
  const trend = page.getByRole("button", { name: "Trend", exact: true });
  await expect(trend).toBeEnabled();
  await tapStudioControl(page, trend);
  await expect(trend).toHaveAttribute("aria-pressed", "true");
});

test("Canvas charts expose a text summary and dialogs restore focus on Escape", async ({ page }) => {
  await page.goto("/");
  const canvas = studioChartCanvas(page).first();
  await expect(canvas).toHaveRole("img");
  await expect(canvas).toHaveAttribute("tabindex", "0");
  await expect(canvas).toHaveAttribute("aria-label", /Financial price chart; .*visible bars/);
  await canvas.focus();
  await expect(canvas).toBeFocused();

  const trigger = page.getByRole("button", { name: "Rename watchlist", exact: true });
  await trigger.focus();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Rename watchlist" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-describedby", "studio-dialog-message");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("Studio dialogs keep keyboard focus inside the modal", async ({ page }) => {
  await page.goto("/");
  // Wait until a watchlist is selected so the Rename control is actually mounted.
  const trigger = page.getByRole("button", { name: "Rename watchlist", exact: true });
  await expect(trigger).toBeVisible();
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Rename watchlist" });
  await expect(dialog).toBeVisible();
  await expect(page.locator('[data-studio-dialog-open="true"][data-studio-dialog-kind="prompt"]')).toBeVisible();
  const value = dialog.getByLabel("Dialog value");
  const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
  const apply = dialog.getByRole("button", { name: "Apply", exact: true });

  await expect(value).toBeVisible();
  await expect(value).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(apply).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(value).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(apply).toBeFocused();
});

test("Reduced-motion mode has no decorative Studio animation path", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByLabel("Search watchlist")).toBeVisible();
  const motion = await page.evaluate(() => ({
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    animations: document.getAnimations().length,
    transitions: Array.from(document.querySelectorAll<HTMLElement>("*"))
      .some((element) => getComputedStyle(element).transitionDuration !== "0s"),
  }));
  expect(motion.reducedMotion).toBe(true);
  expect(motion.animations).toBe(0);
  expect(motion.transitions).toBe(false);
});

test("Object Tree drawing controls expose names and toggle state for keyboard users", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 0));
  const trend = page.getByRole("button", { name: "Trend", exact: true });
  await tapStudioControl(page, trend);
  await expect(trend).toHaveAttribute("aria-pressed", "true");
  await placeVisibleChartPoint(page, 0.4, 0.3);
  await placeVisibleChartPoint(page, 0.7, 0.4);
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  await expect(objectTree).toHaveAttribute("data-object-tree-ready", "true");
  const hide = objectTree.getByRole("button", { name: "Hide drawing-1", exact: true });
  await hide.focus();
  await expect(hide).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "false");
  const show = objectTree.getByRole("button", { name: "Show drawing-1", exact: true });
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "true");

  const lock = objectTree.getByRole("button", { name: "Lock drawing-1", exact: true });
  await lock.focus();
  await page.keyboard.press("Enter");
  await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-locked", "true");
  const unlock = objectTree.getByRole("button", { name: "Unlock drawing-1", exact: true });
  await unlock.focus();
  await page.keyboard.press("Enter");
  await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-locked", "false");
});

test("Object Tree interactive controls meet WCAG 2.2 AA 24px minimum target size", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 0));
  const trend = page.getByRole("button", { name: "Trend", exact: true });
  await tapStudioControl(page, trend);
  await expect(trend).toHaveAttribute("aria-pressed", "true");
  await placeVisibleChartPoint(page, 0.35, 0.28);
  await placeVisibleChartPoint(page, 0.65, 0.42);
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  await expect(objectTree).toHaveAttribute("data-object-tree-ready", "true");

  const undersized = await objectTree.evaluate((root) => {
    const tooSmall: string[] = [];
    Array.from(root.querySelectorAll<HTMLElement>("button, summary, input, select")).forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (rect.width < 24 || rect.height < 24) {
        tooSmall.push(`${element.tagName.toLowerCase()}[${element.getAttribute("aria-label") ?? element.textContent?.trim() ?? "?"}] ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    });
    return tooSmall;
  });
  expect(undersized, undersized.join("\n")).toEqual([]);
});

test("Keyboard focus indicators remain visible on Studio chrome controls", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Rename watchlist", exact: true });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  const outline = await trigger.evaluate((node) => {
    const styles = getComputedStyle(node);
    return {
      outlineStyle: styles.outlineStyle,
      outlineWidth: styles.outlineWidth,
      outlineColor: styles.outlineColor,
      outlineOffset: styles.outlineOffset,
    };
  });
  // Studio uses :focus-visible with a 2px solid amber outline; programmatic
  // focus still applies the same rule in Chromium Playwright.
  expect(outline.outlineStyle).not.toBe("none");
  expect(Number.parseFloat(outline.outlineWidth)).toBeGreaterThanOrEqual(2);
});

test("Studio primary chrome reflows without horizontal clipping at 320px width", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Objects" })).toBeVisible();
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
    };
  });
  // Allow a small layout epsilon for scrollbar/chrome rounding.
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 8);
  expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 8);
});
