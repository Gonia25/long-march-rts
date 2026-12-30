import { expect, test } from "@playwright/test";
import {
  assertNoBrowserErrors,
  attachConsoleGuards,
  bootGame,
  clickHud,
  dragSelectStartingUnits,
} from "./helpers";

test("starts a skirmish, selects civilians, places a building, and trains a unit", async ({ page }) => {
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

  const home = await page.evaluate(() => {
    const screens = window.__LONG_MARCH__?.friendlyScreens ?? [];
    return screens[0] ?? null;
  });
  const buildings = await page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0);
  expect(buildings).toBeGreaterThan(0);
  if (home !== null) {
    if (touch) await page.touchscreen.tap(home.x, home.y);
    else await page.mouse.click(home.x, home.y);
  }
  const homeBuilding = page.getByTestId("train-civilian");
  if (await homeBuilding.count()) {
    await clickHud(page, "train-civilian");
    await expect
      .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.trainedCount ?? 0), { timeout: 20_000 })
      .toBeGreaterThan(0);
  } else {
    await page.evaluate(() => {
      const api = window.__LONG_MARCH__;
      const canvas = document.querySelector<HTMLCanvasElement>("[data-testid='game-canvas']");
      if (api === undefined || canvas === null) return;
    });
    const box = await page.getByTestId("game-canvas").boundingBox();
    if (box !== null) {
      if (touch) await page.touchscreen.tap(box.x + box.width * 0.42, box.y + box.height * 0.48);
      else await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.48);
    }
    await expect(page.getByTestId("train-civilian")).toBeVisible({ timeout: 5_000 });
    const beforeUnits = await page.evaluate(() => window.__LONG_MARCH__?.trainedCount ?? 0);
    await clickHud(page, "train-civilian");
    await expect
      .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.trainedCount ?? 0), { timeout: 25_000 })
      .toBeGreaterThan(beforeUnits);
  }
  assertNoBrowserErrors(sink);
});
