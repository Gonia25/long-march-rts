import { expect, test } from "@playwright/test";
import { assertNoBrowserErrors, attachConsoleGuards, bootGame, canvasBox } from "./helpers";

const IPAD_VIEWPORTS = [
  { name: "iPad Pro portrait", width: 1024, height: 1366 },
  { name: "iPad Pro landscape", width: 1366, height: 1024 },
] as const;

for (const viewport of IPAD_VIEWPORTS) {
  test.describe(viewport.name, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: true,
      isMobile: true,
    });

    test("boots cleanly with touch emulation", async ({ page }) => {
      const sink = attachConsoleGuards(page);
      await bootGame(page);
      await expect(page.getByTestId("minimap")).toBeVisible();
      await expect(page.getByTestId("btn-attack-move")).toHaveText("A");
      assertNoBrowserErrors(sink);
    });

    test("touch drag-select, [A] attack-move, and tap-to-place", async ({ page }) => {
      const sink = attachConsoleGuards(page);
      await bootGame(page);
      const box = await canvasBox(page);

      await page.mouse.move(box.x + box.width * 0.12, box.y + box.height * 0.18);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.68, { steps: 10 });
      await page.mouse.up();
      const selected = await page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0);
      expect(selected).toBeGreaterThan(0);

      await page.getByTestId("btn-attack-move").tap();
      await page.touchscreen.tap(box.x + box.width * 0.58, box.y + box.height * 0.48);
      await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.lastCommandType ?? "")).toBe("attackMove");

      const before = await page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0);
      await page.getByTestId("btn-build-dwelling").tap();
      await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.52);
      await expect
        .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0), { timeout: 8_000 })
        .toBeGreaterThan(before);
      assertNoBrowserErrors(sink);
    });
  });
}
