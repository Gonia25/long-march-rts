import { expect, type Page } from "@playwright/test";

export interface ConsoleSink {
  errors: string[];
}

export function attachConsoleGuards(page: Page): ConsoleSink {
  const sink: ConsoleSink = { errors: [] };
  page.on("pageerror", (error) => {
    sink.errors.push(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") sink.errors.push(msg.text());
  });
  return sink;
}

export async function bootGame(page: Page): Promise<void> {
  await page.goto("./");
  await expect(page.getByTestId("boot-ready")).toHaveText("DataRegistry loaded with 0 errors.", { timeout: 30_000 });
  await expect(page.getByTestId("screen-main-menu")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("menu-skirmish").click();
  await expect(page.getByTestId("screen-skirmish-lobby")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("lobby-map-size").selectOption("tiny");
  await page.getByTestId("lobby-start").click();
  await expect(page.locator("html")).toHaveAttribute("data-boot-ready", "true", { timeout: 45_000 });
  await expect(page.getByTestId("game-canvas")).toBeVisible({ timeout: 10_000 });
  await page.waitForFunction(() => window.__LONG_MARCH__?.bootReady === true, undefined, { timeout: 20_000 });
  await page.waitForFunction(() => (window.__LONG_MARCH__?.snapshotTick ?? 0) > 0, undefined, { timeout: 20_000 });
  await page.waitForFunction(() => (window.__LONG_MARCH__?.buildingCount ?? 0) > 0, undefined, { timeout: 20_000 });
}

export async function canvasBox(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.getByTestId("game-canvas").boundingBox();
  if (box === null) throw new Error("game canvas has no bounding box");
  return box;
}

export async function dragSelectStartingUnits(page: Page): Promise<void> {
  await page.waitForFunction(() => (window.__LONG_MARCH__?.friendlyScreens.length ?? 0) > 1, undefined, { timeout: 15_000 });
  const screens = await page.evaluate(() => window.__LONG_MARCH__?.friendlyScreens ?? []);
  const xs = screens.map((unit) => unit.x);
  const ys = screens.map((unit) => unit.y);
  const box = await canvasBox(page);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const x0 = Math.max(box.x + 8, Math.min(...xs) - 36);
  const y0 = Math.max(box.y + 8, Math.min(...ys) - 36);
  const x1 = Math.min(box.x + box.width - 8, Math.max(...xs) + 36);
  const y1 = Math.min(box.y + box.height - 8, Math.max(...ys) + 36);
  if (touch) {
    // Touch empty ground now pans. Explicitly turn on Lasso and trace a full
    // polygon for this selection regression; desktop rectangle is below.
    const lasso=page.getByTestId("lasso-toggle");
    const already=(await lasso.getAttribute("aria-pressed"))==="true";
    if(!already)await lasso.tap();
    // Playwright's touchscreen API supports taps only. Send one complete drag
    // to the canvas where the input controller listens, including captured moves.
    await page.getByTestId("game-canvas").evaluate((canvas, { x0, y0, x1, y1 }) => {
      const fire = (type: string, x: number, y: number): void => {
        canvas.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: "touch",
          isPrimary: true,
          clientX: x,
          clientY: y,
          buttons: type === "pointerup" ? 0 : 1,
        }));
      };
      fire("pointerdown", x0, y0);
      for(const [x,y] of [[x1,y0],[x1,y1],[x0,y1],[x0,y0]])fire("pointermove",x!,y!);
      fire("pointerup", x0,y0);
    }, { x0, y0, x1, y1 });
    await expect.poll(() => page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0)).toBeGreaterThan(1);
    if(!already)await lasso.tap();
  } else {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x1, y1, { steps: 10 });
    await page.mouse.up();
  }
  await expect.poll(() => page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0)).toBeGreaterThan(1);
}

export async function clickHud(page: Page, testId: string): Promise<void> {
  const target = page.getByTestId(testId);
  await expect(target).toBeVisible();
  await target.click();
}

export function assertNoBrowserErrors(sink: ConsoleSink): void {
  const filtered = sink.errors.filter((text) => {
    const lower = text.toLowerCase();
    return !lower.includes("serviceworker") && !lower.includes("service worker");
  });
  expect(filtered, filtered.join("\n")).toEqual([]);
}
