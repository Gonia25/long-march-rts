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
  await page.waitForFunction(() => (window.__LONG_MARCH__?.friendlyScreens.length ?? 0) > 0, undefined, { timeout: 15_000 });
  const screens = await page.evaluate(() => window.__LONG_MARCH__?.friendlyScreens ?? []);
  const xs = screens.map((unit) => unit.x);
  const ys = screens.map((unit) => unit.y);
  const box = await canvasBox(page);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const pads = [36, 56, 80, 110];
  for (const pad of pads) {
    const start = {
      x: Math.max(box.x + 8, Math.min(...xs) - pad),
      y: Math.max(box.y + 8, Math.min(...ys) - pad),
    };
    const end = {
      x: Math.min(box.x + box.width - 8, Math.max(...xs) + pad),
      y: Math.min(box.y + box.height - 8, Math.max(...ys) + pad),
    };
    if (touch) {
      await page.evaluate(
        ({ x0, y0, x1, y1 }) => {
          const fire = (type: string, x: number, y: number): void => {
            window.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                cancelable: true,
                pointerId: 1,
                pointerType: "touch",
                clientX: x,
                clientY: y,
                buttons: type === "pointerup" ? 0 : 1,
              }),
            );
          };
          fire("pointerdown", x0, y0);
          for (let i = 1; i <= 8; i++) {
            fire("pointermove", x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8);
          }
          fire("pointerup", x1, y1);
        },
        { x0: start.x, y0: start.y, x1: end.x, y1: end.y },
      );
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 10 });
      await page.mouse.up();
    }
    const selected = await page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0);
    if (selected > 0) break;
  }
  const selected = await page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0);
  if (selected === 0) {
    const unit = screens[0];
    if (unit !== undefined) {
      if (touch) await page.touchscreen.tap(unit.x, unit.y);
      else await page.mouse.click(unit.x, unit.y);
    }
  }
  await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0)).toBeGreaterThan(0);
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
