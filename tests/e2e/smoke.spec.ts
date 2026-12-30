import { expect, test } from "@playwright/test";

test("boots, shows the game title, and reports DataRegistry counts", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => {
    consoleErrors.push(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto("./");
  await expect(page.getByTestId("game-title")).toHaveText("LONG MARCH");
  await expect(page.getByTestId("boot-ready")).toHaveText("DataRegistry loaded with 0 errors.");
  await expect(page.locator('[data-count="Ages"]')).toHaveText("18");
  await expect(page.locator('[data-count="Resources"]')).toHaveText("6");
  await expect(page.locator('[data-count="Buildings"]')).toHaveText("34");
  await expect(page.locator('[data-count="Units"]')).toHaveText("151");
  await expect(page.locator('[data-count="Warrior Heroes"]')).toHaveText("18");
  await expect(page.locator("html")).toHaveAttribute("data-boot-ready", "true");
  expect(consoleErrors).toEqual([]);
});
