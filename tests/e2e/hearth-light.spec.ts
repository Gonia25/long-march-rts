import { expect, test } from "@playwright/test";
import { assertNoBrowserErrors, attachConsoleGuards } from "./helpers";

// The regular automated entry point starts on Low. Exercise the shadow,
// firelight, canopy and water programs that only compile in a graded view.
// In particular a broken cart shader can leave the rest of a match playable.
test.use({viewport: {width: 1024, height: 740}, hasTouch: true, isMobile: true});

test("the River Valley raid draws the High scene without shader or GL errors", async ({page}) => {
  const sink = attachConsoleGuards(page);
  page.on("console", message => {
    if (/INVALID_(OPERATION|ENUM|VALUE)|program not valid|shader error/i.test(message.text())) {
      sink.errors.push(message.text());
    }
  });
  await page.addInitScript(() => {
    localStorage.setItem("lm-player-settings-1", JSON.stringify({quality: "high"}));
  });
  const tap = (id: string) => page.getByTestId(id).tap();
  await page.goto("./");
  await tap("menu-example");
  await tap("replay-join");
  await expect(page.getByTestId("raid-briefing")).toBeVisible({timeout: 45000});
  await tap("raid-plan");
  await expect(page.getByTestId("plan")).toBeVisible();
  await page.waitForFunction(() => {
    const api = window.__LONG_MARCH__;
    const stats = api?.inspect?.().stats;
    return api?.selectedIds.length === 9 && stats && stats.drawCalls > 0 && stats.visibleTriangles > 0;
  });
  const frame = await page.getByTestId("game-canvas").evaluate(async node => {
    // Include the first complete presentation after the worker hand-off.
    for (let i = 0; i < 4; i++) await new Promise<number>(resolve => requestAnimationFrame(resolve));
    const gl = (node as HTMLCanvasElement).getContext("webgl2");
    const stats = window.__LONG_MARCH__!.inspect!().stats;
    return {shadow: stats.shadowMapSize, lost: gl?.isContextLost(), error: gl?.getError()};
  });
  expect(frame).toEqual({shadow: 2048, lost: false, error: 0});
  assertNoBrowserErrors(sink);
});
