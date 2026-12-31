import { createDawnRuntime } from "../../src/sim/simWorker";
import { scoreUnitAgainstScouted } from "../../src/sim/ai/counterCompDirector";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { completeBuildingNearHome, createHeadlessMatch, spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { staffHearth } from "../../src/sim/ai/hearthEconomy";
import { perceiveSeat, perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext, ScoutedEnemy } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt } from "../../src/sim/math/fixed";
import { OrderKind, SiteKind } from "../../src/sim/world/session";
import { setPlayerStock, spawnResourceSite } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function village(count: number) {
  const game = createHeadlessMatch(registry, 17);
  const { world, runtime } = game;
  const { buildings, match, resourceSites: sites } = world;
  const civilians = Array.from({length: count}, () => spawnFriendlyUnit(game,"civilian",16,16));
  const perception = perceiveWorld(world, 0);
  const home = perception.ownBuildings.find(i => registry.buildings[buildings.typeIndex[i]!]!.id === "home_base")!;
  buildings.tileX[home] = buildings.tileY[home] = 14;
  perception.ownBuildings = [home];
  perception.civilians = civilians;
  perception.scoutedEnemies = [];
  const fog = runtime.fogByPlayer[0]!;
  fog.cells.fill(2);
  sites.count = 0;
  sites.alive.fill(0);
  for (let r=0; r<6; r++) setPlayerStock(world,0,r,0);
  const site = (x:number,y:number,r:number, kind=SiteKind.Generic) => {
    const slot = spawnResourceSite(world,{tileX:x,tileY:y,resourceIndex:r,remaining:500});
    match.siteKind[slot] = kind;
    return slot;
  };
  const staff = () => {
    const ctx:DirectorContext = {world,runtime,perception,playerId:0,commands:[],difficulty:"normal"};
    staffHearth(ctx);
    return ctx.commands.map(c => c.type === "gather" ? [c.entityIds[0],c.siteId] : null);
  };
  return {site,staff,civilians,perception,fog,world,sites,home,game,runtime};
}

describe("Director staffing batches", () => {
  it("retains worker order, first-slot distance ties and exact per-site reservation limits", () => {
    const {site,staff,civilians,sites} = village(4);
    const a = site(14,16,0,SiteKind.Sheep), b = site(18,16,0,SiteKind.FlushedDeer);
    sites.gatherers[a] = sites.gatherers[b] = 2;
    civilians.reverse();
    const wanted = [[civilians[0],a],[civilians[1],b]];
    expect(staff()).toEqual(wanted);
    expect(staff()).toEqual(wanted);
    expect(sites.gatherers[a]).toBe(2);
  });

  it("updates the resource score after every command and leaves existing orders alone", () => {
    const {site,staff,civilians,world} = village(7);
    const wood = site(17,16,2), water = site(18,16,1), food = site(19,16,0,SiteKind.Deer);
    world.entities.orderType[civilians[1]!] = OrderKind.Build;
    world.entities.orderType[civilians[3]!] = OrderKind.Move;
    expect(staff()).toEqual([[civilians[0],food],[civilians[2],wood],[civilians[4],food],
      [civilians[5],water],[civilians[6],food]]);
  });

  it("only assigns water to a completed owned well, honoring actual Steam Pumps capacity", () => {
    const {site,staff,civilians,perception,fog,world,sites,game,runtime} = village(8);
    const well = completeBuildingNearHome(game, "water_well", 17, 16);
    perception.ownBuildings.push(well);
    fog.cells.fill(2);
    const water = site(17,16,1,SiteKind.Well);
    expect(staff()).toEqual(civilians.slice(0,4).map(id => [id,water]));
    runtime.researchedTechs[0]!.add("tech_a9_eco");
    expect(staff()).toEqual(civilians.slice(0,6).map(id => [id,water]));
    world.match.buildingComplete[well] = 0;
    expect(staff()).toEqual([]);
    world.match.buildingComplete[well] = 1;
    world.buildings.owner[well] = 1;
    perception.ownBuildings = perception.ownBuildings.filter(i => i !== well);
    expect(staff()).toEqual([]);
    expect(sites.gatherers[water]).toBe(0);
  });

  it("refreshes visibility, exact threat thresholds, farm eligibility and depletion every call", () => {
    const {site,staff,civilians,perception,world,home,sites,fog} = village(1);
    site(16,16,1,SiteKind.Aquifer);
    const food = site(17,16,0,SiteKind.Farm), wood = site(11,16,2);
    world.match.siteOwnerFarm[food] = -1;
    expect(staff()).toEqual([[civilians[0],wood]]);
    world.match.siteOwnerFarm[food] = home;
    const threat = {slot:5,kind:"unit" as const,typeId:"clubman",armorClass:"",damageClass:"",
      x:fxFromInt(22),y:fxFromInt(16),hp:50,cloaked:false};
    perception.scoutedEnemies.push(threat);
    expect(staff()).toEqual([[civilians[0],food]]);
    threat.x = fxFromInt(21);
    expect(staff()).toEqual([[civilians[0],wood]]);
    threat.typeId = "hearth_shaman";
    expect(staff()).toEqual([[civilians[0],food]]);
    fog.cells[16*fog.width+17] = 1;
    sites.remaining[wood] = 0;
    expect(staff()).toEqual([]);
  });
});

describe("AI command phase indexes", () => {
  it("shares unit descriptions only after each observer's fog and hostility checks", () => {
    const { world, ai } = createDawnRuntime(registry, 12345, 4, { mapSize: "small", mapType: "river_valley" });
    const contacts: ScoutedEnemy[] = [];
    ai.fogByPlayer[0]!.cells.fill(2);
    ai.fogByPlayer[1]!.cells.fill(1);
    const first = perceiveSeat(world, 0, contacts);
    const target = first.scoutedEnemies.find(enemy => world.entities.owner[enemy.slot] === 2)!;
    expect(target).toBeDefined();
    expect(perceiveSeat(world, 1, contacts).scoutedEnemies).toHaveLength(0);
    ai.fogByPlayer[1]!.cells.fill(2);
    const second = perceiveSeat(world, 1, contacts);
    expect(second).toEqual(perceiveWorld(world, 1));
    expect(second.scoutedEnemies.find(enemy => enemy.slot === target.slot)).toBe(target);
    expect(second.scoutedEnemies.some(enemy => world.entities.owner[enemy.slot] === 1)).toBe(false);
    // Starting another batch at the same tick must read the new state.
    world.entities.hp[target.slot] = 3;
    const current = perceiveSeat(world, 0, []).scoutedEnemies.find(enemy => enemy.slot === target.slot)!;
    expect(current).not.toBe(target);
    expect(current.hp).toBe(3);
    expect(perceiveWorld(world, 0).scoutedEnemies.find(enemy => enemy.slot === target.slot)).not.toBe(current);
  });

  it("counts repeated names, mercenaries and repeated counter bonuses in original fixed-point units", () => {
    const { world, runtime } = createHeadlessMatch(registry, 91);
    const perception = perceiveWorld(world, 0);
    const ctx: DirectorContext = { world, runtime, playerId: 0, perception, difficulty: "normal", commands: [] };
    const unit = registry.unitsById.get("clubman")!;
    const merc = registry.mercenariesById.values().next().value!;
    const subject = { ...unit, counters: [unit.name, merc.name, unit.name] };
    perception.scoutedEnemies = [unit.id, merc.id, unit.id, "unknown"].map((typeId, slot) => ({
      typeId, slot, kind: "unit", armorClass: "heavy_armor", damageClass: "", hp: 1, x: 0, y: 0, cloaked: false,
    }));
    expect(scoreUnitAgainstScouted(ctx, subject, new Map())).toBe(unit.attack + 5000);
    perception.scoutedEnemies.length = 1;
    expect(scoreUnitAgainstScouted(ctx, subject, new Map())).toBe(unit.attack + 2000);
  });
});
