import { expect, test } from "@playwright/test";
import {
  assertNoBrowserErrors,
  attachConsoleGuards,
  bootGame,
  clickHud,
  dragSelectStartingUnits,
} from "./helpers";

test("starts a skirmish, selects civilians, places a building, and trains a unit", async ({ page }) => {
  test.setTimeout(120_000);
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await dragSelectStartingUnits(page);
  const beforeBuildings = await page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0);
  await clickHud(page, "build-dwelling");
  const place = await page.evaluate(() => window.__LONG_MARCH__?.placeScreen);
  if (place === null || place === undefined) throw new Error("missing place screen point");
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  if (touch) await page.touchscreen.tap(place.x, place.y);
  else await page.mouse.click(place.x, place.y);
  await expect
    .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0), { timeout: 8_000 })
    .toBeGreaterThan(beforeBuildings);

  await clickHud(page, "cancel-deselect");
  await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? -1)).toBe(0);

  const home = await page.evaluate(() => window.__LONG_MARCH__?.homeScreen);
  if (home === null || home === undefined) throw new Error("missing home screen point");
  if (touch) await page.touchscreen.tap(home.x, home.y);
  else await page.mouse.click(home.x, home.y);
  await expect(page.getByTestId("train-civilian")).toBeVisible({ timeout: 5_000 });
  const beforeUnits = await page.evaluate(() => window.__LONG_MARCH__?.trainedCount ?? 0);
  await clickHud(page, "train-civilian");
  await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.lastCommandType ?? "")).toBe("train");
  await expect
    .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.trainedCount ?? 0), { timeout: 60_000 })
    .toBeGreaterThan(beforeUnits);
  assertNoBrowserErrors(sink);
});
