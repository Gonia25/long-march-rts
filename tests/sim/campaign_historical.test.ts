import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCampaignHistoricalFromJson } from "../../src/sim/data/campaignHistorical";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadJson(fileName: string): unknown {
  return JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function civPoints(
  bonusIds: readonly string[],
  pool: { bonuses: Array<{ id: string; category: string; cost_pts: number }> },
): number {
  const byId = new Map(pool.bonuses.map((b) => [b.id, b]));
  const seen = new Map<string, number>();
  let total = 0;
  for (const id of bonusIds) {
    const bonus = byId.get(id);
    if (bonus === undefined) throw new Error(`unknown bonus ${id}`);
    const n = (seen.get(bonus.category) ?? 0) + 1;
    seen.set(bonus.category, n);
    let cost = bonus.cost_pts;
    if (n === 2) cost += 5;
    else if (n === 3) cost += 12;
    else if (n >= 4) cost += 20;
    total += cost;
  }
  return total;
}

describe("historical campaigns", () => {
  const historical = loadCampaignHistoricalFromJson(loadJson("campaign_historical.json"));
  const units = loadJson("units.json") as Array<{
    id: string;
    name: string;
    age: number;
    upgrade_line: string;
    hp: number;
    attack: number;
    cost: Record<string, number>;
    train_time_s: number;
    pop: number;
    attack_cooldown_s: number;
    range_tiles: number;
    speed_tiles_s: number;
  }>;
  const buildings = loadJson("buildings.json") as Array<{ id: string; age: number }>;
  const techs = loadJson("technologies.json") as Array<{ id: string }>;
  const mercs = loadJson("mercenaries.json") as Array<{ id: string }>;
  const civs = loadJson("civilizations.json") as Array<{ id: string }>;
  const maps = loadJson("maps.json") as {
    sizes: Array<{ id: string }>;
    types: Array<{ id: string }>;
  };
  const pool = loadJson("civ_bonus_pool.json") as {
    bonuses: Array<{ id: string; category: string; cost_pts: number }>;
  };
  const story = loadJson("campaign.json") as {
    story_campaign: { missions: Array<{ hero: string }> };
    story_campaign_heroes: Array<{ name: string; campaign_only: boolean }>;
  };

  const unitIds = new Set(units.map((u) => u.id));
  const buildingIds = new Set(buildings.map((b) => b.id));
  const techIds = new Set(techs.map((t) => t.id));
  const mercIds = new Set(mercs.map((m) => m.id));
  const civIds = new Set(civs.map((c) => c.id));
  const mapSizeIds = new Set(maps.sizes.map((s) => s.id));
  const mapTypeIds = new Set(maps.types.map((t) => t.id));
  const uniqueIds = new Set(historical.unique_units.map((u) => u.id));
  const campaignHeroIds = new Set(historical.campaign_heroes.map((h) => h.id));
  const presetIds = new Set(historical.historical_civ_presets.map((p) => p.id));
  const bonusIds = new Set(pool.bonuses.map((b) => b.id));

  it("loads the additive historical campaign file", () => {
    expect(historical.schema_version).toBe(1);
    expect(historical.campaigns.length).toBeGreaterThanOrEqual(6);
    expect(historical.campaigns.length).toBeLessThanOrEqual(8);
  });

  it("covers every age from 1 to 18 with no gaps", () => {
    const covered = new Set<number>();
    for (const campaign of historical.campaigns) {
      expect(campaign.missions.length).toBeGreaterThanOrEqual(4);
      expect(campaign.missions.length).toBeLessThanOrEqual(6);
      for (const mission of campaign.missions) {
        expect(mission.age_start).toBeGreaterThanOrEqual(1);
        expect(mission.age_end).toBeLessThanOrEqual(18);
        expect(mission.age_end).toBeGreaterThanOrEqual(mission.age_start);
        for (let age = mission.age_start; age <= mission.age_end; age++) covered.add(age);
      }
    }
    expect([...covered].sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
    ]);
  });

  it("has exactly one skirmish Warrior Hero per age 1-18", () => {
    const heroes = units.filter((u) => u.upgrade_line === "hero_warrior");
    expect(heroes).toHaveLength(18);
    for (let age = 1; age <= 18; age++) {
      const atAge = heroes.filter((h) => h.age === age);
      expect(atAge).toHaveLength(1);
      const listed = historical.skirmish_heroes.find((h) => h.age === age);
      expect(listed).toBeDefined();
      expect(listed?.unit_id).toBe(atAge[0]?.id);
      expect(listed?.name).toBe(atAge[0]?.name);
    }
  });

  it("maps each historical campaign hero to its age's skirmish hero", () => {
    expect(historical.campaign_heroes).toHaveLength(18);
    for (const hero of historical.campaign_heroes) {
      const skirmish = units.find((u) => u.id === hero.skirmish_hero_id);
      expect(skirmish).toBeDefined();
      expect(skirmish?.age).toBe(hero.age);
      expect(skirmish?.upgrade_line).toBe("hero_warrior");
      expect(skirmish?.name).toBe(hero.name);
      expect(hero.hp).toBeGreaterThan(skirmish?.hp ?? 0);
      expect(hero.must_survive).toBe(true);
      expect(hero.respawn.enabled).toBe(true);
      const listed = historical.skirmish_heroes.find((h) => h.age === hero.age);
      expect(listed?.campaign_hero_id).toBe(hero.id);
      expect(listed?.unit_id).toBe(hero.skirmish_hero_id);
      expect(listed?.name).toBe(hero.name);
    }

    for (const campaign of historical.campaigns) {
      for (const mission of campaign.missions) {
        const hero = historical.campaign_heroes.find((h) => h.id === mission.hero_campaign_id);
        expect(hero).toBeDefined();
        expect(mission.skirmish_hero_id).toBe(hero?.skirmish_hero_id);
        expect(hero?.age).toBeGreaterThanOrEqual(mission.age_start);
        expect(hero?.age).toBeLessThanOrEqual(mission.age_end);
        const fielded = [
          ...mission.starting_forces.player,
          ...mission.starting_forces.enemy,
        ].some((force) => force.unit_id === mission.hero_campaign_id);
        expect(fielded).toBe(true);
        const featured = (mission as { featured_commander?: string }).featured_commander;
        if (featured !== undefined) {
          expect(featured).toContain(hero?.name.split(",")[0] ?? "");
        }
      }
    }
  });

  it("references only ids that exist in the data registry or this file", () => {
    for (const unique of historical.unique_units) {
      expect(unitIds.has(unique.base_unit_id)).toBe(true);
      expect(unique.min_range_tiles).toBe(0);
    }
    for (const preset of historical.historical_civ_presets) {
      expect(civIds.has(preset.closest_civ_id)).toBe(true);
      expect(preset.points_spent).toBe(100);
      expect(civPoints(preset.bonuses, pool)).toBe(100);
      for (const bonus of preset.bonuses) expect(bonusIds.has(bonus)).toBe(true);
    }

    const allowedUnits = new Set([...unitIds, ...uniqueIds, ...campaignHeroIds]);
    for (const campaign of historical.campaigns) {
      for (const mission of campaign.missions) {
        expect(presetIds.has(mission.playable_civ_preset)).toBe(true);
        expect(civIds.has(mission.closest_civ_id)).toBe(true);
        expect(civIds.has(mission.enemy_closest_civ_id)).toBe(true);
        expect(campaignHeroIds.has(mission.hero_campaign_id)).toBe(true);
        expect(unitIds.has(mission.skirmish_hero_id)).toBe(true);
        expect(mapSizeIds.has(mission.map.size_id)).toBe(true);
        expect(mapTypeIds.has(mission.map.type_id)).toBe(true);
        for (const side of [mission.starting_forces.player, mission.starting_forces.enemy]) {
          for (const force of side) {
            expect(allowedUnits.has(force.unit_id)).toBe(true);
            expect(force.count).toBeGreaterThan(0);
          }
        }
        for (const side of [mission.starting_buildings.player, mission.starting_buildings.enemy]) {
          for (const buildingId of side) expect(buildingIds.has(buildingId)).toBe(true);
        }
        const words = wordCount(mission.briefing);
        expect(words).toBeGreaterThanOrEqual(120);
        expect(words).toBeLessThanOrEqual(250);
        expect(mission.historical_note.length).toBeGreaterThan(20);
        expect(mission.objectives.primary.length).toBeGreaterThan(0);
        expect(mission.triggers.length).toBeGreaterThan(0);
      }
    }

    expect(techIds.size).toBe(64);
    expect(mercIds.size).toBe(15);
  });

  it("keeps the original story campaign heroes as campaign-only entries", () => {
    const storyNames = story.story_campaign.missions.map((m) => m.hero);
    expect(storyNames).toEqual([
      "Korr the Flint-Breaker",
      "Thalassa the Phalanx-Cleaver",
      "Captain Vane of the Broadside",
      "Colonel Vance 'Iron Wedge'",
      "Valkyrie-09",
      "Aethel, the Singularity Blade",
    ]);
    expect(story.story_campaign_heroes.every((h) => h.campaign_only)).toBe(true);
    const skirmishNames = new Set(
      units.filter((u) => u.upgrade_line === "hero_warrior").map((u) => u.name),
    );
    for (const name of storyNames) expect(skirmishNames.has(name)).toBe(false);
  });
});
