import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { assertNoBrowserErrors, attachConsoleGuards } from "./helpers";

const SCREENS = [
  "menu",
  "lobby",
  "campaign",
  "options",
  "pause",
  "stats",
  "hud",
  "loading",
  "victory",
  "defeat",
  "era",
] as const;

const SHOT_DIR = path.join("test-results", "ui-preview");

interface HistoricalFixture {
  campaigns: Array<{
    id: string;
    title: string;
    missions: Array<{ id: string; name: string }>;
  }>;
}

async function loadHistoricalFixture(page: import("@playwright/test").Page): Promise<HistoricalFixture> {
  const payload = await page.evaluate(async () => {
    const response = await fetch("./data/campaign_historical.json");
    if (!response.ok) throw new Error(`campaign_historical.json ${response.status}`);
    return response.json() as Promise<HistoricalFixture>;
  });
  const first = payload.campaigns[0];
  if (first === undefined || first.missions[0] === undefined) {
    throw new Error("campaign_historical.json is missing campaigns or missions");
  }
  return payload;
}

test.describe("UI preview kit", () => {
  test.beforeAll(() => {
    mkdirSync(SHOT_DIR, { recursive: true });
  });

  for (const screen of SCREENS) {
    test(`renders ${screen} and captures a screenshot`, async ({ page }, testInfo) => {
      const sink = attachConsoleGuards(page);
      await page.goto(`./ui-preview.html?screen=${screen}&era=medieval`);
      await expect(page.locator("html")).toHaveAttribute("data-ui-preview", "ready", { timeout: 20_000 });
      await expect(page.getByTestId("preview-stage")).toBeVisible();
      if (screen === "menu") await expect(page.getByTestId("screen-main-menu")).toBeVisible();
      if (screen === "lobby") await expect(page.getByTestId("screen-skirmish-lobby")).toBeVisible();
      if (screen === "campaign") {
        await expect(page.getByTestId("screen-campaign")).toBeVisible();
        await expect(page.getByTestId("campaign-tab-historical")).toBeVisible();
      }
      if (screen === "options") await expect(page.getByTestId("screen-options")).toBeVisible();
      if (screen === "pause") await expect(page.getByTestId("screen-pause")).toBeVisible();
      if (screen === "stats") await expect(page.getByTestId("screen-stats")).toBeVisible();
      if (screen === "hud") await expect(page.getByTestId("screen-hud-gallery")).toBeVisible();
      if (screen === "loading") await expect(page.getByTestId("theme-loading")).toBeVisible();
      if (screen === "victory") await expect(page.getByTestId("theme-victory")).toBeVisible();
      if (screen === "defeat") await expect(page.getByTestId("theme-defeat")).toBeVisible();
      if (screen === "era") await expect(page.getByTestId("theme-era-banner")).toBeVisible();
      if (screen === "menu") {
        await expect(page.getByTestId("menu-backdrop")).toHaveAttribute("data-painted", "true");
      }

      const project = testInfo.project.name;
      const file = path.join(SHOT_DIR, `${project}-${screen}.png`);
      await page.screenshot({ path: file, fullPage: true });
      if (screen === "campaign") {
        const historical = await loadHistoricalFixture(page);
        const firstCampaign = historical.campaigns[0];
        if (firstCampaign === undefined) throw new Error("missing historical campaign");
        await page.getByTestId("campaign-tab-historical").click();
        await expect(page.getByTestId(`campaign-group-${firstCampaign.id}`)).toBeVisible();
        await page.screenshot({
          path: path.join(SHOT_DIR, `${project}-campaign-historical.png`),
          fullPage: true,
        });
      }
      assertNoBrowserErrors(sink);
    });
  }

  test("lobby option lists come from data files", async ({ page }) => {
    const sink = attachConsoleGuards(page);
    await page.goto("./ui-preview.html?screen=lobby");
    await expect(page.locator("html")).toHaveAttribute("data-ui-preview", "ready", { timeout: 20_000 });
    await expect(page.getByTestId("lobby-pop")).toContainText("600");
    await expect(page.getByTestId("lobby-map-type")).toContainText("River Valley");
    await expect(page.getByTestId("lobby-civ-0")).toContainText("Valen Riverfolk");
    const start = page.getByTestId("lobby-start");
    await expect(start).toBeVisible();
    assertNoBrowserErrors(sink);
  });

  test("historical campaigns load from campaign_historical.json", async ({ page }) => {
    const sink = attachConsoleGuards(page);
    await page.goto("./ui-preview.html?screen=campaign");
    await expect(page.locator("html")).toHaveAttribute("data-ui-preview", "ready", { timeout: 20_000 });
    const historical = await loadHistoricalFixture(page);
    const firstCampaign = historical.campaigns[0];
    const firstMission = firstCampaign?.missions[0];
    if (firstCampaign === undefined || firstMission === undefined) {
      throw new Error("missing historical campaign mission");
    }
    await page.getByTestId("campaign-tab-historical").click();
    await expect(page.getByTestId(`campaign-group-${firstCampaign.id}`)).toContainText(firstCampaign.title);
    await page.getByTestId(`campaign-group-${firstCampaign.id}`).click();
    await expect(page.getByTestId(`campaign-mission-${firstMission.id}`)).toContainText(firstMission.name);
    await expect(page.getByTestId("campaign-start")).toBeEnabled();
    assertNoBrowserErrors(sink);
  });
});
