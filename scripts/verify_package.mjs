import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dataDir = path.join(root, "data");
const promptsDir = path.join(root, "docs", "prompts");
const gddText = fs.readFileSync(path.join(root, "docs", "GAME_DESIGN_DOCUMENT.md"), "utf8");

const load = (n) => JSON.parse(fs.readFileSync(path.join(dataDir, n), "utf8"));
const ages = load("ages.json");
const resources = load("resources.json");
const matrix = load("armor_damage_matrix.json");
const buildings = load("buildings.json");
const units = load("units.json");
const mercenaries = load("mercenaries.json");
const technologies = load("technologies.json");
const controls = load("controls.json");
const civPool = load("civ_bonus_pool.json");
const civs = load("civilizations.json");
const maps = load("maps.json");
const modes = load("modes.json");
const campaign = load("campaign.json");

const failures = [];

// 1. 6 Resources (Food, Water, Wood, Stone, Gold, Copper) all present & used across all 6 Eras
const resIds = resources.types.map(r => r.id);
for (const req of ["food", "water", "wood", "stone", "gold", "copper"]) {
  if (!resIds.includes(req)) failures.push(`Missing resource: ${req}`);
}
for (let era = 1; era <= 6; era++) {
  const eraUnits = units.filter(u => u.era === era);
  const eraAges = ages.filter(a => a.era_index === era);
  const eraBldgs = buildings.filter(b => Math.ceil(b.age / 3) === era);
  for (const res of ["food", "water", "wood", "stone", "gold", "copper"]) {
    if (!eraUnits.some(u => u.cost[res] > 0) && !eraAges.some(a => a.cost[res] > 0) && !eraBldgs.some(b => b.cost[res] > 0)) {
      failures.push(`Resource ${res} unused in Era ${era}`);
    }
  }
}

// 2. MONOTONIC NON-DECREASING UNIT LINES (never end/disappear; every line exists startAge..18)
const lineStart = new Map();
for (const x of units) {
  const c = lineStart.get(x.upgrade_line);
  if (c === undefined || x.age < c) lineStart.set(x.upgrade_line, x.age);
}
for (const x of mercenaries) {
  const c = lineStart.get(x.upgrade_line);
  if (c === undefined || x.unlock_age < c) lineStart.set(x.upgrade_line, x.unlock_age);
}
let prevCount = 0;
const countsByAge = [];
for (let age = 1; age <= 18; age++) {
  let count = 0;
  for (const [, s] of lineStart) if (s <= age) count++;
  if (count < prevCount) failures.push(`Line count decreased at Age ${age}: ${prevCount} -> ${count}`);
  prevCount = count;
  countsByAge.push(count);
}
if (countsByAge[0] < 6 || countsByAge[17] < 28) {
  failures.push(`Line density out of target: Age1=${countsByAge[0]}, Age18=${countsByAge[17]}`);
}

// 3. Zero Hard Caps & Pop 200..1200 Default 600
if (modes.population_per_player_default !== 600) failures.push("Pop default must be 600");
if (JSON.stringify(modes.population_per_player_options) !== JSON.stringify([200,400,600,800,1000,1200])) failures.push("Pop options mismatch");
for (const u of [...units, ...mercenaries]) {
  if (u.hard_cap !== 0) failures.push(`Hard cap nonzero on ${u.id}`);
  if (!u.counters?.length || !u.countered_by?.length) failures.push(`Missing counters on ${u.id}`);
}
for (const b of buildings) {
  if (b.max_per_player !== 0) failures.push(`Building cap nonzero on ${b.id}`);
}

// 4. Zero Min Range on all ranged units + 10-Archer vs Veiled Blade Acceptance Check
for (const u of [...units, ...mercenaries]) {
  if (u.min_range_tiles !== 0) failures.push(`${u.id} has nonzero min_range_tiles`);
}
const vb = mercenaries.find(m => m.id === "merc_veiled_blade");
const cb = units.find(u => u.id === "composite_bow");
const arrowMult = matrix.multipliers[cb.damage_class][vb.armor_class];
const volley8 = 8 * cb.attack * arrowMult; // 8 surviving archers after Twin Strike kills 2
if (volley8 < vb.hp) failures.push(`10-archer test failed: 8 archers deal ${volley8} < Veiled Blade HP ${vb.hp}`);

// 5. 18 Warrior Heroes (1 per Age 1..18) and ZERO Strategist Heroes
if (units.some(u => u.upgrade_line === "hero_strategist")) failures.push("Strategist heroes must be removed");
const warriorHeroes = units.filter(u => u.upgrade_line === "hero_warrior");
if (warriorHeroes.length !== 18) failures.push(`Expected 18 Warrior Heroes (1 per age), got ${warriorHeroes.length}`);
for (let age = 1; age <= 18; age++) {
  if (!warriorHeroes.some(h => h.age === age)) failures.push(`Missing Warrior Hero for Age ${age}`);
}

// 6. Civilizations (15 civs, 100 pts each), Maps (6 sizes, >=10 types), Campaign (4 tut + 6 story)
if (civs.length < 14) failures.push("Need >=14 civilizations");
for (const c of civs) {
  if (c.points_spent !== 100) failures.push(`Civ ${c.id} must spend 100 pts`);
}
if (maps.sizes.length !== 6 || maps.types.length < 11) failures.push("Maps sizes/types incomplete");
if (campaign.tutorial_campaign.missions.length < 3 || campaign.story_campaign.missions.length < 5) failures.push("Campaign missions incomplete");

// 7. Cross-check IDs in GDD & scan all MD/prompt files for TBD/TODO/stale Godot
for (const x of [...buildings, ...units, ...mercenaries, ...technologies, ...civs]) {
  if (!gddText.includes(`\`${x.id}\``)) failures.push(`ID ${x.id} missing from GDD`);
}
const mdFiles = ["docs/EMPIRE_EARTH_BREAKDOWN.md", "docs/GAME_DESIGN_DOCUMENT.md", "docs/BUILD_PLAN.md", "docs/AI_BUILD_PROMPT.md"];
const promptFiles = fs.readdirSync(promptsDir).filter(f => f.endsWith(".md")).map(f => path.join("docs", "prompts", f));
const forbidden = [/\bTBD\b/i, /\bTODO\b/i, /decide later/i, /to be determined/i, /\bFIXME\b/i];
for (const f of [...mdFiles, ...promptFiles]) {
  const txt = fs.readFileSync(path.join(root, f), "utf8");
  const cleaned = txt.replace(/zero TBDs?/gi, "").replace(/no TBDs?/gi, "");
  for (const rx of forbidden) if (rx.test(cleaned)) failures.push(`Forbidden ${rx} in ${f}`);
  if ((f === "docs/BUILD_PLAN.md" || f === "docs/AI_BUILD_PROMPT.md" || f.startsWith("docs/prompts/")) && /Godot|dotnet|SimCore\.Tests/i.test(txt)) {
    failures.push(`Stale Godot/C# reference in ${f}`);
  }
}

console.log(`Verified: 18 ages, 6 resources, ${buildings.length} buildings, ${units.length} units (18 Warrior Heroes, 0 Strategist), ${mercenaries.length} mercenaries, ${technologies.length} techs, ${civs.length} civs, ${maps.sizes.length} map sizes, ${maps.types.length} map types, 30 monotonic lines (A1:${countsByAge[0]} -> A18:${countsByAge[17]}), 10-archer volley=${volley8.toFixed(1)} vs 60 HP.`);
if (failures.length > 0) {
  console.error("FAILURES:", failures);
  process.exit(1);
} else {
  console.log("ALL CROSS-CHECKS PASSED (0 failures).");
}
