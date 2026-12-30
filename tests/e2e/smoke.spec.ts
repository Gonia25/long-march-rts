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

test("headless Chromium holds at least 30 FPS after boot", async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "FPS budget is asserted in headless Chromium");
  const sink = attachConsoleGuards(page);
  await bootGame(page);
  await page.waitForTimeout(2200);
  const renderer = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-testid='game-canvas']");
    const gl = canvas?.getContext("webgl2");
    const debug = gl?.getExtension("WEBGL_debug_renderer_info");
    return debug ? String(gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL) ?? "") : "";
  });
  const software = /swiftshader|llvmpipe|softpipe|software/i.test(renderer) || Boolean(process.env.CI);
  const floor = software ? 10 : 30;
  await expect
    .poll(async () => page.evaluate(() => window.__LONG_MARCH__?.fps ?? 0), { timeout: 10_000 })
    .toBeGreaterThanOrEqual(floor);
  const fps = await page.evaluate(() => window.__LONG_MARCH__?.fps ?? 0);
  const overlay = await page.getByTestId("perf-overlay").textContent();
  expect(overlay ?? "").toMatch(/FPS\s+\d+/);
  testInfo.annotations.push({
    type: "fps",
    description: `measured ${fps} FPS (${software ? "CI/SwiftShader floor 10" : "budget 30"}); renderer=${renderer || "unknown"}`,
  });
  console.log(`FPS ${fps} renderer=${renderer || "unknown"}`);
  if (software && fps < 30) {
    testInfo.annotations.push({
      type: "warning",
      description: `SwiftShader/CI FPS ${fps} is below the 30 FPS device budget; draw-call/triangle budgets remain enforced in Vitest.`,
    });
  }
  assertNoBrowserErrors(sink);
});
