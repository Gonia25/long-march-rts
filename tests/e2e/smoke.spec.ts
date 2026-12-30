import { expect, test } from "@playwright/test";
import { assertNoBrowserErrors, attachConsoleGuards, bootGame, canvasBox, clickHud, dragSelectStartingUnits } from "./helpers";

test("boots, shows the game title, and reports a live WebGL canvas", async ({ page }) => {
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await expect(page.getByTestId("game-title")).toHaveText("LONG MARCH");
  await expect(page.locator("html")).toHaveAttribute("data-webgl", "true");
  const webgl = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-testid='game-canvas']");
    return canvas?.getContext("webgl2") !== null;
  });
  expect(webgl).toBe(true);
  assertNoBrowserErrors(sink);
});

test("touch or mouse drag-select updates the selection count", async ({ page }) => {
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await dragSelectStartingUnits(page);
  await expect(page.getByTestId("selection-count")).toContainText("Selected");
  const selected = await page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0);
  expect(selected).toBeGreaterThan(0);
  assertNoBrowserErrors(sink);
});

test("minimap [A] arms attack-move and a canvas tap issues the order", async ({ page }) => {
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await dragSelectStartingUnits(page);
  await clickHud(page, "btn_attack_move");
  await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.attackMoveArmed === true)).toBe(true);
  const box = await canvasBox(page);
  await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.45);
  await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.lastCommandType ?? "")).toBe("attackMove");
  assertNoBrowserErrors(sink);
});

test("tap-to-place building increases the live building count", async ({ page }) => {
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await dragSelectStartingUnits(page);
  const before = await page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0);
  expect(before).toBeGreaterThan(0);
  await clickHud(page, "build-dwelling");
  const place = await page.evaluate(() => window.__LONG_MARCH__?.placeScreen);
  if (place === null || place === undefined) throw new Error("missing place screen point");
  await page.mouse.click(place.x, place.y);
  await expect
    .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.buildingCount ?? 0), { timeout: 8_000 })
    .toBeGreaterThan(before);
  assertNoBrowserErrors(sink);
});

test("headless Chromium holds at least 30 FPS after boot", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "FPS budget is asserted in headless Chromium");
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await page.waitForTimeout(2200);
  await expect
    .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.fps ?? 0), { timeout: 10_000 })
    .toBeGreaterThanOrEqual(30);
  const overlay = await page.getByTestId("perf-overlay").textContent();
  expect(overlay ?? "").toMatch(/FPS\s+\d+/);
  assertNoBrowserErrors(sink);
});
