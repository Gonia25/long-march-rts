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
  await expect(page.locator("html")).toHaveAttribute("data-boot-ready", "true", { timeout: 20_000 });
  await expect(page.getByTestId("game-canvas")).toBeVisible();
  await expect(page.getByTestId("boot-ready")).toHaveText("DataRegistry loaded with 0 errors.");
  await page.waitForFunction(() => window.__LONG_MARCH__?.bootReady === true);
  await page.waitForFunction(() => (window.__LONG_MARCH__?.snapshotTick ?? 0) > 0);
  await page.waitForFunction(() => (window.__LONG_MARCH__?.buildingCount ?? 0) > 0);
}

export async function canvasBox(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.getByTestId("game-canvas").boundingBox();
  if (box === null) throw new Error("game canvas has no bounding box");
  return box;
}

export async function dragSelectStartingUnits(page: Page): Promise<void> {
  const box = await canvasBox(page);
  const start = { x: box.x + box.width * 0.18, y: box.y + box.height * 0.22 };
  const end = { x: box.x + box.width * 0.82, y: box.y + box.height * 0.78 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => page.evaluate(() => window.__LONG_MARCH__?.selectedIds.length ?? 0)).toBeGreaterThan(0);
}

export async function clickHud(page: Page, testId: string): Promise<void> {
  await expect(page.getByTestId(testId)).toBeVisible();
  await page.evaluate((id) => {
    const node = document.querySelector<HTMLElement>(`[data-testid='${id}']`);
    if (node === null) throw new Error(`missing HUD control ${id}`);
    node.click();
  }, testId);
}

export function assertNoBrowserErrors(sink: ConsoleSink): void {
  const filtered = sink.errors.filter((text) => {
    const lower = text.toLowerCase();
    return !lower.includes("serviceworker") && !lower.includes("service worker");
  });
  expect(filtered, filtered.join("\n")).toEqual([]);
}
