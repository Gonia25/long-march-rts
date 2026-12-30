import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { FX_ONE } from "../../src/sim/math/fixed";
import { stepPathing } from "../../src/sim/pathing";
import { openTile } from "../../src/sim/pathing/perimeter";
import { FOG_VISIBLE } from "../../src/sim/pathing/session";
import { applyLobbyMatchSetup, lobbyConfigFromSetup } from "../../src/sim/serialization/matchRules";
import { loadWorldBinary, saveWorldBinary } from "../../src/sim/serialization/saveLoad";
import { createDawnRuntime, stepDawnRuntime, type DawnRuntime } from "../../src/sim/simWorker";
import { killBuilding } from "../../src/sim/systems/casualties";
import { assignGather, stepGather } from "../../src/sim/systems/gather";
import { DEER_FOOD, SHEEP_FOOD } from "../../src/sim/world/herds";
import { markHutBlockers } from "../../src/sim/world/hutBlockers";
import { completeBuilding, placeBuildingFoundation } from "../../src/sim/world/placement";
import { generateMap, MAP_SCRIPT_IDS, type GeneratedMap } from "../../src/sim/world/maps";
import { openingWorkers } from "../../src/sim/world/maps/approaches";
import { OrderKind, SiteKind } from "../../src/sim/world/session";
import { HUT_BLOCKER, Terrain } from "../../src/sim/world/tileMap";
import { enqueueCommand, getPlayerStock } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file => [
  file.slice(0, -5), JSON.parse(readFileSync("data/" + file, "utf8")),
])) as unknown as DataBundleInput);

function opening(seed = 1): DawnRuntime {
  return createDawnRuntime(registry, seed, 2, { mapSize: "tiny", mapType: "river_valley" });
}

function near(runtime: DawnRuntime, kind?: SiteKind, resource?: number): number {
  const { resourceSites: sites, match: m, buildings: b } = runtime.world;
  let best = -1, cost = Infinity;
  for (let i = 0; i < sites.count; i++) {
    if (kind !== undefined && m.siteKind[i] !== kind) continue;
    if (resource !== undefined && sites.resourceIndex[i] !== resource) continue;
    const dx = sites.tileX[i]! - b.tileX[0]! - 1.5, dy = sites.tileY[i]! - b.tileY[0]! - 1.5;
    const d = dx * dx + dy * dy;
    if (d < cost) { cost = d; best = i; }
  }
  expect(best).toBeGreaterThanOrEqual(0);
  return best;
}

function walkable(g: GeneratedMap, source: number): Set<number> {
  const seen = new Set([source]);
  for (const i of seen) {
    for (const j of [i + 1, i - 1, i + g.width, i - g.width]) {
      if (j < 0 || j >= g.map.tiles.length || Math.abs(j % g.width - i % g.width) > 1) continue;
      if (!seen.has(j) && !g.map.occupied[j] && g.map.tiles[j] !== Terrain.Water) seen.add(j);
    }
  }
  return seen;
}

describe("Hearth Age starting geography", () => {
  it.each(MAP_SCRIPT_IDS)("has a reachable opening on both sides of %s", typeId => {
    // A one-cell coastal approach on this seed used to close behind a hut.
    const g = generateMap(typeId === "twin_continents" ? 23 : 73, registry, { sizeId: "tiny", typeId, playerCount: 2 });
    for (const base of g.starts) {
      for (let y = base.tileY; y < base.tileY + 4; y++) {
        const i = y * g.width + base.tileX;
        expect(g.map.occupied.subarray(i, i + 4).some(Boolean)).toBe(false);
        g.map.occupied.fill(1, i, i + 4);
      }
    }
    markHutBlockers(g.map, g.starts.map(s => ({ ...s, id: "home_base", footprintW: 4, footprintH: 4 })));
    const herds: number[][] = [];
    for (const base of g.starts) {
      const tiles = walkable(g, (base.tileY + 1) * g.width + base.tileX + 4);
      const workers = openingWorkers(g.map, { x: base.tileX + 2, y: base.tileY + 2 },
        6, typeId === "tournament" && base.playerId % 2 === 1);
      expect(workers.every(({ x, y }) => tiles.has(y * g.width + x))).toBe(true);
      for (const [i, a] of workers.entries()) {
        expect(workers.slice(i + 1).every(b => Math.hypot(a.x - b.x, a.y - b.y) >= 2)).toBe(true);
      }
      const distance = (s: GeneratedMap["sites"][number]) =>
        Math.hypot(s.tileX - base.tileX - 1.5, s.tileY - base.tileY - 1.5);
      const near = g.sites.filter(s => s.kind !== "aquifer" && distance(s) <= 14);
      const reached = near.filter(s => {
        const i = s.tileY * g.width + s.tileX;
        return [i - 1, i + 1, i + g.width, i - g.width].some(j => tiles.has(j));
      });
      expect(new Set(reached.map(s => s.resourceId))).toEqual(new Set(["food", "water", "wood", "stone", "gold", "copper"]));
      expect(reached.filter(s => s.kind === "forage" && distance(s) <= 8)).toHaveLength(2);
      expect(reached.some(s => s.resourceId === "water" && distance(s) <= 9)).toBe(true);
      expect(reached.some(s => s.kind === "wood" && distance(s) <= 10)).toBe(true);
      const sheep = reached.filter(s => s.kind === "sheep" && distance(s) <= 7 && s.remaining === SHEEP_FOOD);
      const deer = reached.filter(s => s.kind === "deer" && distance(s) >= 9 && s.remaining === DEER_FOOD);
      expect(sheep.length).toBeGreaterThanOrEqual(4);
      expect(deer.length).toBeGreaterThanOrEqual(3);
      herds.push([sheep.length, deer.length]);
    }
    expect(herds[0]).toEqual(herds[1]);
  });
});

describe("Village circulation", () => {
  it("blocks hut interiors, lets a building replace a hut and clears every blocker with the Hearth", () => {
    const rt = opening();
    const { world: w, economy: s, session } = rt;
    const x = w.buildings.tileX[0]! + 2 - 7, y = w.buildings.tileY[0]! + 1;
    const i = y * w.match.mapWidth + x;
    expect(w.match.occupied[i]).toBe(HUT_BLOCKER);
    stepPathing(w);
    expect(session.grid.isWalkable(x, y, 0)).toBe(false);
    const build = placeBuildingFoundation(s, 0, "dwelling", x, y);
    expect(build.ok).toBe(true);
    expect(w.match.occupied[i]).toBe(1);
    killBuilding(session, build.slot!);
    expect(w.match.occupied[i]).toBe(HUT_BLOCKER);
    killBuilding(session, 0);
    expect(w.match.occupied[i]).toBe(0);
    expect(w.match.occupied.includes(HUT_BLOCKER)).toBe(true); // The rival's village remains.
    stepPathing(w);
    expect(session.grid.isWalkable(x, y, 0)).toBe(true);
  });

  it("leaves no invisible village or occupied footprint in a Nomad start", () => {
    const { economy: s, world: w } = opening();
    const x = w.buildings.tileX[0]!, y = w.buildings.tileY[0]!;
    const config = lobbyConfigFromSetup(registry, { startingUnits: "Nomad (6 Civilians only)" });
    config.slots[0]!.handicapPct = 50;
    applyLobbyMatchSetup(s, config);
    expect(w.match.occupied.includes(HUT_BLOCKER)).toBe(false);
    expect(openTile(w, x, y)).toBe(true);
    expect(w.players.popCap[0]).toBe(0);
    expect(getPlayerStock(w, 0, 3)).toBe(250); // Stone required for the first Hearth.
    expect(getPlayerStock(w, 0, 0)).toBe(200); // Unaffected food handicap.
    const building = placeBuildingFoundation(s, 0, "home_base", x, y);
    expect(building.ok).toBe(true);
    completeBuilding(s, building.slot!);
    expect(w.players.popCap[0]).toBe(25);
    expect(w.match.occupied.includes(HUT_BLOCKER)).toBe(true);
  });

  it("counts optional army and hero starts and places them clear of village activity", () => {
    const { economy: s, world: w } = opening();
    const config = lobbyConfigFromSetup(registry, {
      startingUnits: "Skirmish Army (Base + 6 Civs + 8 Soldiers)", gameModeId: "sovereign_hero",
    });
    config.slots[0]!.handicapPct = 50;
    applyLobbyMatchSetup(s, config);
    expect(getPlayerStock(w, 0, 3)).toBe(150);
    const places = new Set<number>();
    const e = w.entities;
    for (let i = 0; i < e.count; i++) {
      const x = e.posX[i]! >> 16, y = e.posY[i]! >> 16;
      expect(openTile(w, x, y)).toBe(true);
      places.add(y * w.match.mapWidth + x);
    }
    expect(places.size).toBe(30);
    const pop = registry.unitsById.get("hero_a1")!.pop + 6 + 8;
    expect(w.players.pop[0]).toBe(pop);
    expect(w.players.pop[1]).toBe(pop);
  });
});

function advance(rt: DawnRuntime, done: () => boolean, limit = 500): void {
  for (let t = 0; t < limit && !done(); t++) {
    stepGather(rt.economy);
    stepPathing(rt.world);
    rt.world.tick++;
  }
  expect(done()).toBe(true);
}

describe("From the map to the stockpile", () => {
  it("banks every channel through real orders without standing in timber, water or buildings", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const { entities: e, resourceSites: sites } = w;
    const targets = registry.resources.types.map((_, i) => near(rt, undefined, i));
    const remaining = targets.map(site => sites.remaining[site]!);
    const before = targets.map((_, r) => getPlayerStock(w, 0, r));
    const income = targets.map(() => 0);
    s.onDeposit = (p, r, amount, building) => {
      if (p === 0) {
        expect(building).toBe(0);
        income[r] = income[r]! + amount;
      }
    };
    targets.forEach((siteId, id) => enqueueCommand(w, { type: "gather", siteId, playerId: 0, entityIds: [id], tick: 0 }));
    let illegal = false;
    for (let t = 0; t < 950 && income.some(value => !value); t++) {
      stepDawnRuntime(rt, "none");
      if (t === 0) {
        for (const site of targets) {
          const index = sites.tileY[site]! * w.match.mapWidth + sites.tileX[site]!;
          expect(rt.session.fog[0]![index]).toBe(FOG_VISIBLE);
        }
      }
      for (let i = 0; i < 6; i++) illegal ||= !openTile(w, e.posX[i]! >> 16, e.posY[i]! >> 16);
    }
    expect(illegal).toBe(false);
    expect(income).toEqual([15, 15, 15, 15, 15, 15]);
    for (const [r, site] of targets.entries()) {
      expect(getPlayerStock(w, 0, r)).toBe(before[r]! + income[r]!);
      if (r === 0 || r === 2) expect(sites.remaining[site]!).toBeLessThan(remaining[r]!);
      else expect(sites.remaining[site]!).toBe(remaining[r]!);
    }
  });

  it("pursues the same deer once and preserves the carcass through a save", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const site = near(rt, SiteKind.Deer);
    const index = () => w.resourceSites.tileX[site]! + w.resourceSites.tileY[site]! * w.match.mapWidth;
    const old = index();
    expect(assignGather(s, 0, site).ok).toBe(true);
    advance(rt, () => s.siteKind[site] === SiteKind.FlushedDeer);
    const landing = index();
    expect(landing).not.toBe(old);
    expect(w.match.occupied[old]).toBe(0);
    expect(w.match.occupied[landing]).toBe(1);
    advance(rt, () => s.carryAmount[0] === 1);
    expect(index()).toBe(landing);
    expect(w.resourceSites.remaining[site]).toBe(DEER_FOOD - 1);
    const saved = saveWorldBinary(w);
    const copy = opening().world;
    loadWorldBinary(saved, copy);
    expect(copy.match.siteKind[site]).toBe(SiteKind.FlushedDeer);
    expect(copy.resourceSites.remaining[site]).toBe(DEER_FOOD - 1);
    expect(copy.match.assignedSite[0]).toBe(site);
    expect(copy.match.occupied[landing]).toBe(1);
  });

  it("returns even the final single food and continues on a neighboring animal", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const site = near(rt, SiteKind.Sheep);
    const index = w.resourceSites.tileY[site]! * w.match.mapWidth + w.resourceSites.tileX[site]!;
    w.resourceSites.remaining[site] = 1;
    const stock = getPlayerStock(w, 0, 0);
    expect(assignGather(s, 0, site).ok).toBe(true);
    advance(rt, () => getPlayerStock(w, 0, 0) > stock);
    expect(getPlayerStock(w, 0, 0)).toBe(stock + 1);
    expect(w.resourceSites.alive[site]).toBe(0);
    expect(w.resourceSites.gatherers[site]).toBe(0);
    expect(w.match.occupied[index]).toBe(0);
    advance(rt, () => s.assignedSite[0]! >= 0);
    expect(s.siteKind[s.assignedSite[0]!]).toBe(SiteKind.Sheep);
  });

  it("finishes an interrupted trip to a depleted source before searching or idling", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const site = near(rt, SiteKind.Forage);
    const { resourceSites: sites, match: m, entities: e } = w;
    const x = sites.tileX[site]!, y = sites.tileY[site]!;
    expect(assignGather(s, 2, site).ok).toBe(true);
    for (let i = 0; i < sites.count; i++) {
      if (sites.resourceIndex[i] === 0) sites.alive[i] = 0;
    }
    m.occupied[y * m.mapWidth + x] = 0;
    stepGather(s);
    expect(e.orderType[2]).toBe(OrderKind.SeekLast);
    advance(rt, () => e.orderType[2] === OrderKind.None);
    expect([e.posX[2]! >> 16, e.posY[2]! >> 16]).toEqual([x, y]);
    expect(s.assignedSite[2]).toBe(-1);
  });

  it("chooses another open side when a building blocks an assigned approach", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const site = near(rt, SiteKind.Stone);
    const { entities: e, match: m } = w;
    expect(assignGather(s, 0, site).ok).toBe(true);
    const closed = (e.orderY[0]! >> 16) * m.mapWidth + (e.orderX[0]! >> 16);
    m.occupied[closed] = 1;
    advance(rt, () => s.carryAmount[0] === 1);
    expect((e.posY[0]! >> 16) * m.mapWidth + (e.posX[0]! >> 16)).not.toBe(closed);
    expect(s.assignedSite[0]).toBe(site);
  });

  it("fells the visible tree, frees the cell and advances the cluster", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const { resourceSites: sites, match: m } = w;
    const site = near(rt, SiteKind.Wood);
    const idx = () => sites.tileX[site]! + sites.tileY[site]! * m.mapWidth;
    const tree = idx();
    const remaining = sites.remaining[site]! - m.woodRemaining[tree]!;
    expect(remaining).toBeGreaterThan(0);
    sites.remaining[site] = remaining + 1;
    m.woodRemaining[tree] = 1;
    expect(assignGather(s, 0, site).ok).toBe(true);
    advance(rt, () => s.carryAmount[0] === 1);
    expect([m.tiles[tree], m.occupied[tree], m.woodRemaining[tree]]).toEqual([Terrain.Grass, 0, 0]);
    expect(sites.remaining[site]).toBe(remaining);
    expect(idx()).not.toBe(tree);
    expect(m.tiles[idx()]).toBe(Terrain.Forest);
    advance(rt, () => s.carryAmount[0] === 2);
    expect(s.assignedSite[0]).toBe(site);
  });

  it("spreads a hunting party, rejects enemy orders and releases stopped workers", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const site = near(rt, SiteKind.Sheep);
    enqueueCommand(w, { type: "gather", siteId: site, playerId: 0, entityIds: [0, 1, 2, 3, 4, 5, 6], tick: 0 });
    stepDawnRuntime(rt, "none");
    expect(w.resourceSites.gatherers[site]).toBe(3);
    expect(new Set(s.assignedSite.slice(0, 6)).size).toBeGreaterThan(1);
    expect(s.assignedSite[6]).toBe(-1);
    enqueueCommand(w, { type: "stop", playerId: 0, entityIds: [0], tick: 1 });
    stepDawnRuntime(rt, "none");
    stepDawnRuntime(rt, "none");
    expect(s.assignedSite[0]).toBe(-1);
    expect(w.resourceSites.gatherers[site]).toBe(2);
  });

  it("delivers existing cargo without converting it when orders change", () => {
    const rt = opening();
    const { world: w, economy: s } = rt;
    const before = getPlayerStock(w, 0, 0), wood = getPlayerStock(w, 0, 2);
    expect(assignGather(s, 0, near(rt, SiteKind.Forage)).ok).toBe(true);
    advance(rt, () => s.carryAmount[0] === 3);
    expect(assignGather(s, 0, near(rt, SiteKind.Wood)).ok).toBe(true);
    expect(w.entities.orderType[0]).toBe(OrderKind.Dropoff);
    advance(rt, () => s.carryAmount[0] === 0);
    expect(getPlayerStock(w, 0, 0)).toBe(before + 3);
    expect(getPlayerStock(w, 0, 2)).toBe(wood);
    advance(rt, () => s.carryAmount[0] === 1);
    expect(s.carryResource[0]).toBe(2);
  });

  it.each([
    [0, SiteKind.Forage, 1.15, 15],
    [1, SiteKind.RiverbankWater, 1.15, 18],
    [2, SiteKind.Wood, 1.2, 18],
    [3, SiteKind.Stone, 1, 15],
  ] as const)("applies only the researched rate and carry bonuses for resource %i", (resource, kind, rate, cap) => {
    const rt = opening();
    const { economy: s, world: w } = rt;
    for (const id of ["tech_a1_eco", "tech_a1_util", "tech_timber_axes"]) s.researched[0]!.add(id);
    expect(assignGather(s, 0, near(rt, kind)).ok).toBe(true);
    w.entities.posX[0] = w.entities.orderX[0]!;
    w.entities.posY[0] = w.entities.orderY[0]!;
    stepGather(s);
    const expected = registry.resources.types[resource]!.baseGatherRatePerSecFx * rate / 20;
    expect(Math.abs(s.gatherProgressFx[0]! - expected)).toBeLessThan(2);
    expect(s.gatherProgressFx[0]!).toBeLessThan(FX_ONE);
    for (let t = 0; t < 800 && w.entities.orderType[0] === OrderKind.Gather; t++) stepGather(s);
    expect(s.carryAmount[0]).toBe(cap);
  });
});
