import { expect, test } from "@playwright/test";
import { assertNoBrowserErrors, attachConsoleGuards, bootGame, canvasBox, clickHud, dragSelectStartingUnits } from "./helpers";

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
      await expect(page.getByTestId("btn_attack_move")).toHaveText("A");
      assertNoBrowserErrors(sink);
    });

    test("touch drag-select, [A] attack-move, and tap-to-place", async ({ page }) => {
      const sink = attachConsoleGuards(page);
      await bootGame(page);
      await dragSelectStartingUnits(page);

      await clickHud(page, "btn_attack_move");
      const box = await canvasBox(page);
      await page.touchscreen.tap(box.x + box.width * 0.58, box.y + box.height * 0.48);
      await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.lastCommandType ?? "")).toBe("attackMove");

      // The second drag must select moving units afresh.
      await page.getByTestId("cancel-deselect").tap();
      await expect.poll(() => page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length)).toBe(0);
      await dragSelectStartingUnits(page);
      const before = await page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0);
      await clickHud(page, "build-dwelling");
      const place = await page.evaluate(() => window.__LONG_MARCH__?.placeScreen);
      if (place === null || place === undefined) throw new Error("missing place screen point");
      await page.touchscreen.tap(place.x, place.y);
      await expect
        .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0), { timeout: 8_000 })
        .toBeGreaterThan(before);
      assertNoBrowserErrors(sink);
    });
  });
}
