import {expect,test} from "@playwright/test";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const names=[
 "Primal Age","Age of Agriculture","Copper Age","Bronze Age","Roman Age","Medieval Age",
 "Age of Discovery","Age of Revolutions","Industrial Age","World War I Age","World War II Age",
 "Modern Age","Digital Age","AI Age","Quantum Age","Space Age","Interstellar Age","Singularity Age",
];
const expected=names.map((name,i)=>({value:String(i+1),label:`${i+1}. ${name}`}));

test("18,000 branding and all approved age labels appear at the actual game entry point",async({page},testInfo)=>{
 const sink=attachConsoleGuards(page);
 await page.goto("./");
 await expect(page.getByTestId("menu-title")).toHaveText("18,000");
 await expect(page).toHaveTitle("18,000");
 await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content","18,000");
 const manifest=await page.evaluate(async()=>{const r=await fetch("./manifest.webmanifest");if(!r.ok)throw Error("Manifest fetch failed");return r.json();});
 expect(manifest.name).toBe("18,000");expect(manifest.short_name).toBe("18,000");
 expect(manifest.start_url).toBe("./");expect(manifest.scope).toBe("./");
 await expect(page.getByTestId("menu-hearth")).toHaveText("Play Primal Age");
 await expect(page.getByTestId("menu-era-chip")).toHaveText(/Primal Age/);
 await page.screenshot({path:testInfo.outputPath("18000-main-menu.png")});
 await page.getByTestId("menu-credits").click();
 await expect(page.getByRole("dialog",{name:"Credits"})).toContainText("18,000");
 await page.getByTestId("credits-back").click();
 await page.getByTestId("menu-council").click();
 await expect(page.getByTestId("council-play")).toHaveText("Play Primal Age");
 await page.getByTestId("council-back").click();
 await page.getByTestId("menu-skirmish").click();
 await expect(page.getByTestId("lobby-hearth-only")).toHaveText("Primal Age only");
 for(const id of ["wave4-lobby-start-age","wave4-lobby-end-age"]){
  const options=await page.getByTestId(id).locator("option").evaluateAll(rows=>rows.map(row=>({value:(row as HTMLOptionElement).value,label:row.textContent})));
  expect(options).toEqual(expected);
 }
 await page.getByTestId("lobby-map-size").selectOption("tiny");
 await page.getByTestId("wave4-lobby-end-age").selectOption("3");
 await page.getByTestId("wave4-lobby-start-age").selectOption("2");
 await page.screenshot({path:testInfo.outputPath("18000-age-picker.png")});
 await page.getByTestId("lobby-start").click();
 await expect(page.getByTestId("game-title")).toHaveText("18,000");
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect(page.getByTestId("hud-age").locator("span")).toHaveText("Age of Agriculture");
 await expect(page.getByTestId("hud-age-up")).toHaveAttribute("title",/^Copper Age/);
 await page.screenshot({path:testInfo.outputPath("18000-age-hud.png")});
 console.log("Exact age labels",JSON.stringify(expected));
 assertNoBrowserErrors(sink);
});

test("UI preview uses the same canonical display names and numeric age identifiers",async({page})=>{
 const sink=attachConsoleGuards(page);
 await page.goto("./ui-preview.html?screen=lobby");
 await expect(page.locator("html")).toHaveAttribute("data-ui-preview","ready");
 await expect(page).toHaveTitle("18,000 — UI Preview");
 for(const id of ["lobby-start-age","lobby-end-age"]){
  expect(await page.getByTestId(id).locator("option").evaluateAll(rows=>rows.map(row=>({value:(row as HTMLOptionElement).value,label:row.textContent})))).toEqual(expected);
 }
 assertNoBrowserErrors(sink);
});
